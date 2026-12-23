import { act, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { session } from '@/core/__tests__/helpers'
import { listGoals } from '@/core/journal'
import type { NudgeEvent } from '@/core/types'
import { untangle } from '@/core/untangle'
import { appendEvents, loadJournal } from '@/server/journal'
import { useJournal } from './useJournal'

vi.mock('@/server/journal', () => ({ appendEvents: vi.fn(), loadJournal: vi.fn() }))

const saved = (events: NudgeEvent[]) => ({ events, seq: events.length, ai: false })
type Tab = { current: ReturnType<typeof useJournal> }

beforeEach(() => {
	localStorage.clear()
	vi.resetAllMocks()
})

afterEach(() => vi.restoreAllMocks())

/** Each open hook stands in for a tab: they share this browser's storage and nothing else. */
async function openTab() {
	const { result, unmount } = renderHook(() => useJournal())
	await waitFor(() => expect(result.current.status).not.toBe('loading'))
	return { tab: result, close: unmount }
}

const add = (tab: Tab, text: string) =>
	act(
		async () =>
			void tab.current.dispatch({
				type: 'dump',
				text,
				drafts: untangle(text, { now: new Date() }),
			}),
	)

const titles = (tab: Tab) => listGoals(tab.current.state).map((g) => g.title)

it('keeps unsaved goals stored by the version before this one', async () => {
	const s = session(new Date())
	s.dump('call mum')
	localStorage.setItem(
		'nudge_journal_v2',
		JSON.stringify({ seq: 0, confirmed: [], pending: s.events }),
	)
	vi.mocked(loadJournal).mockResolvedValue(saved([]))
	vi.mocked(appendEvents).mockRejectedValue(new Error('offline'))
	const first = await openTab()
	await add(first.tab, 'water the plants')
	first.close()
	const again = await openTab()
	expect(titles(again.tab)).toEqual(['Call mum', 'Water the plants'])
})

it('does not bring back a change the server refused, from this tab or another', async () => {
	vi.mocked(loadJournal).mockResolvedValue(saved([]))
	vi.mocked(appendEvents).mockRejectedValue(new Error('offline'))
	const one = await openTab()
	await add(one.tab, 'call mum')
	const two = await openTab()
	expect(titles(two.tab)).toEqual(['Call mum'])

	vi.mocked(appendEvents).mockResolvedValue({ ok: false, conflict: false, reason: 'No' })
	vi.spyOn(console, 'warn').mockImplementation(() => {})
	await act(async () => void window.dispatchEvent(new StorageEvent('storage', { key: null })))
	for (const { tab } of [one, two]) {
		await waitFor(() => expect(tab.current.status).toBe('problem'))
		expect(titles(tab)).toEqual([])
	}
	expect(Object.keys(localStorage).filter((k) => k.startsWith('nudge_unsaved'))).toEqual([])
	vi.mocked(appendEvents).mockRejectedValue(new Error('offline'))
	await add(one.tab, 'water the plants')
	expect(titles(one.tab)).toEqual(['Water the plants'])
})

it('keeps unsaved goals on screen if storage is blocked part-way, even after an earlier delete', async () => {
	localStorage.setItem('nudge_cleared_v1', 'an earlier delete')
	vi.mocked(loadJournal).mockResolvedValue(saved([]))
	vi.mocked(appendEvents).mockRejectedValue(new Error('offline'))
	const { tab } = await openTab()
	await add(tab, 'call mum')
	vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
		throw new DOMException('No', 'SecurityError')
	})
	await add(tab, 'water the plants')
	expect(titles(tab)).toEqual(['Call mum', 'Water the plants'])
})
