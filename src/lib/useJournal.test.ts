import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { session } from '@/core/__tests__/helpers'
import type { NudgeEvent } from '@/core/types'
import { appendEvents, loadJournal } from '@/server/journal'
import { keepUnsaved, leaveSpace } from './browserCopy'
import { goToLogin } from './needsLogin'
import { useJournal } from './useJournal'

vi.mock('@/server/journal', () => ({ appendEvents: vi.fn(), loadJournal: vi.fn() }))
vi.mock('./needsLogin', async (original) => ({
	...(await original<typeof import('./needsLogin')>()),
	goToLogin: vi.fn(),
}))

const saved = (events: NudgeEvent[]) => ({ events, seq: events.length, ai: false })

beforeEach(() => {
	localStorage.clear()
	vi.resetAllMocks()
})

afterEach(cleanup)

async function open(events: NudgeEvent[]) {
	vi.mocked(loadJournal).mockResolvedValueOnce(saved(events))
	const { result } = renderHook(() => useJournal())
	await waitFor(() => expect(result.current.status).not.toBe('loading'))
	return result
}

it('gathers changes that have not been saved yet, each one once', async () => {
	// Every save fails, so the change stays in the browser.
	vi.mocked(appendEvents).mockRejectedValue(new Error('offline'))
	const s = session(new Date())
	s.dump('call mum')
	const result = await open(s.events)
	act(
		() =>
			void result.current.dispatch({
				type: 'remove',
				goalId: Object.keys(result.current.state.goals)[0] ?? '',
			}),
	)
	const all = result.current.events
	expect(all.length).toBeGreaterThan(s.events.length)

	vi.mocked(loadJournal).mockResolvedValueOnce(saved(s.events))
	expect(await result.current.gatherAll()).toEqual({ events: all, complete: true })
	// It reached the server after all, and only the answer got lost.
	vi.mocked(loadJournal).mockResolvedValueOnce(saved(all))
	expect(await result.current.gatherAll()).toEqual({ events: all, complete: true })
})

it('says so when the server cannot be reached, and goes to the login when that has lapsed', async () => {
	const s = session(new Date())
	s.dump('call mum')
	const result = await open(s.events)
	vi.mocked(loadJournal).mockRejectedValueOnce(new Error('offline'))
	expect(await result.current.gatherAll()).toEqual({ events: s.events, complete: false })
	expect(goToLogin).not.toHaveBeenCalled()

	vi.mocked(loadJournal).mockRejectedValueOnce(new Response(null, { status: 401 }))
	expect(await result.current.gatherAll()).toBeNull()
	expect(goToLogin).toHaveBeenCalledOnce()
})

it('goes to the login if the list is refused after its page was left', async () => {
	let refuse = (_: Response) => {}
	vi.mocked(loadJournal).mockReturnValueOnce(
		new Promise<never>((_, reject) => {
			refuse = reject
		}) as never,
	)
	const { unmount } = renderHook(() => useJournal())
	await waitFor(() => expect(loadJournal).toHaveBeenCalled())
	unmount()
	refuse(new Response(null, { status: 401 }))
	await waitFor(() => expect(goToLogin).toHaveBeenCalledOnce())
})

/** Goals with ids of their own, so lists made apart don't clash. */
function dumped(text: string): NudgeEvent[] {
	const s = session(new Date())
	s.dump(text)
	return JSON.parse(JSON.stringify(s.events).replace(/"e(\d+)"/g, `"${text}-$1"`))
}

it('gathers what other tabs have not saved, though this one has not heard of it', async () => {
	vi.mocked(appendEvents).mockRejectedValue(new Error('offline'))
	const mine = dumped('call mum')
	const other = dumped('water the plants')
	const older = dumped('post the letter')
	const result = await open(mine)
	// No storage event reaches this tab: one tab on this version, and one on the version before it.
	keepUnsaved(other)
	localStorage.setItem(
		'nudge_journal_v2',
		JSON.stringify({ seq: 0, confirmed: [], pending: older }),
	)
	const ids = [...mine, ...older, ...other].map((e) => e.id).sort()
	const gathered = async () => {
		const all = await result.current.gatherAll()
		return { ids: all?.events.map((e) => e.id).sort(), complete: all?.complete }
	}
	vi.mocked(loadJournal).mockRejectedValueOnce(new Error('offline'))
	expect(await gathered()).toEqual({ ids, complete: false })
	vi.mocked(loadJournal).mockResolvedValueOnce(saved(mine))
	expect(await gathered()).toEqual({ ids, complete: true })
})

it('gathers the new list if another tab swaps it part-way', async () => {
	const before = dumped('call mum')
	const after = dumped('water the plants')
	const result = await open(before)
	vi.mocked(loadJournal).mockImplementationOnce((async () => {
		await leaveSpace(async () => ({ ok: true }))
		return saved(before)
	}) as unknown as typeof loadJournal)
	vi.mocked(loadJournal).mockResolvedValue(saved(after))
	expect(await result.current.gatherAll()).toEqual({ events: after, complete: true })
})
