import { act, renderHook, waitFor } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { session } from '@/core/__tests__/helpers'
import type { NudgeEvent } from '@/core/types'
import { appendEvents, loadJournal } from '@/server/journal'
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
