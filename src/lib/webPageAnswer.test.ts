import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { listGoals } from '@/core/journal'
import type { NudgeEvent } from '@/core/types'
import { untangle } from '@/core/untangle'
import { appendEvents, loadJournal } from '@/server/journal'
import { leaveSpace, readCopy, readMark } from './browserCopy'
import { useJournal } from './useJournal'

vi.mock('@/server/journal', () => ({ appendEvents: vi.fn(), loadJournal: vi.fn() }))

let list: NudgeEvent[]
/** What comes back instead of Nudge's own answer, if anything. */
let instead: (() => unknown) | null
let calls: number

beforeEach(() => {
	localStorage.clear()
	vi.useFakeTimers({ shouldAdvanceTime: true })
	list = []
	instead = null
	calls = 0
	// A save sent again for ever ends the test instead of hanging it.
	const answer = async (own: () => unknown) => {
		calls++
		if (calls > 50) throw new Error('Sent again and again')
		return instead ? instead() : own()
	}
	vi.mocked(loadJournal).mockImplementation((() =>
		answer(() => ({ events: [...list], seq: list.length, ai: false }))) as never)
	vi.mocked(appendEvents).mockImplementation(((call: {
		data: { afterSeq: number; events: NudgeEvent[] }
	}) =>
		answer(() => {
			if (!Number.isInteger(call.data.afterSeq)) throw new Error('Expected a number')
			if (call.data.afterSeq !== list.length) return { ok: false, conflict: true, seq: list.length }
			list = [...list, ...call.data.events]
			return { ok: true, seq: list.length }
		})) as never)
})

afterEach(() => {
	cleanup()
	vi.useRealTimers()
	vi.resetAllMocks()
})

const page = () =>
	new Response('<p>Sign in to the Wi-Fi</p>', { headers: { 'content-type': 'text/html' } })

const addGoal = (tab: { current: ReturnType<typeof useJournal> }) =>
	act(async () => {
		const drafts = untangle('call the bank', { now: new Date() })
		tab.current.dispatch({ type: 'import', drafts })
	})

it.each([
	['a web page', () => page()],
	['data from something else', () => ({ error: 'Sign in first' })],
	['data that only says ok', () => ({ ok: true })],
	['nothing', () => null],
	['a save with no position', () => ({ ok: true, seq: null })],
	['a save with text for its position', () => ({ ok: true, seq: '9' })],
	['a save that got no further', () => ({ ok: true, seq: 0 })],
])('waits before sending a save again if %s answers it, and loses nothing', async (_, other) => {
	const { result: tab } = renderHook(() => useJournal())
	await waitFor(() => expect(tab.current.status).toBe('saved'))
	calls = 0
	instead = other
	await addGoal(tab)
	await waitFor(() => expect(tab.current.status).toBe('offline'))
	expect(calls).toBe(1)
	await act(() => vi.advanceTimersByTimeAsync(9000))
	expect(calls).toBe(1)
	await act(() => vi.advanceTimersByTimeAsync(1500))
	expect(calls).toBe(2)
	expect(list).toEqual([])

	// It leaves longer each time.
	instead = null
	await act(() => vi.advanceTimersByTimeAsync(20_000))
	await waitFor(() => expect(tab.current.status).toBe('saved'))
	expect(listGoals(tab.current.state).map((g) => g.title)).toEqual(['Call the bank'])
	expect(new Set(list.map((e) => e.id)).size).toBe(list.length)
})

it('counts a web page as a failure when opening the list, and keeps what is on screen', async () => {
	const first = renderHook(() => useJournal())
	await waitFor(() => expect(first.result.current.status).toBe('saved'))
	await addGoal(first.result)
	await waitFor(() => expect(first.result.current.status).toBe('saved'))
	first.unmount()

	instead = () => page()
	const { result: tab } = renderHook(() => useJournal())
	await waitFor(() => expect(tab.current.status).toBe('offline'))
	expect(listGoals(tab.current.state).map((g) => g.title)).toEqual(['Call the bank'])
})

it('counts a list with no position as a failure, and saves once real answers come back', async () => {
	instead = () => ({ events: [], ai: false })
	const { result: tab } = renderHook(() => useJournal())
	await waitFor(() => expect(tab.current.status).toBe('offline'))
	instead = null
	await addGoal(tab)
	await waitFor(() => expect(tab.current.status).toBe('saved'))
	expect(listGoals(tab.current.state).map((g) => g.title)).toEqual(['Call the bank'])
	expect(list).toHaveLength(1)
})

it.each([
	['a web page', () => page()],
	['data from something else', () => ({ error: 'Sign in first' })],
	['nothing', () => null],
])('keeps the copy here when %s answers a call to delete it', async (_, other) => {
	const { result: tab } = renderHook(() => useJournal())
	await waitFor(() => expect(tab.current.status).toBe('saved'))
	await addGoal(tab)
	await waitFor(() => expect(tab.current.status).toBe('saved'))
	const before = { mark: readMark(), copy: readCopy() }
	expect(before.copy.confirmed).toHaveLength(1)

	const answer = other()
	await expect(leaveSpace(async () => answer as { ok: boolean })).rejects.toBe(answer)
	expect({ mark: readMark(), copy: readCopy() }).toEqual(before)

	await leaveSpace(async () => ({ ok: true }))
	expect(readCopy().confirmed).toEqual([])
})
