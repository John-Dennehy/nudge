import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { newForm } from '@/core/goalForm'
import { emptyState, replay } from '@/core/journal'
import type { Goal, NudgeEvent, NudgeState } from '@/core/types'
import { keep, keptNow, NOTHING_KEPT } from './keptHere'
import { useChangingGoals } from './useChangingGoals'

const smart = { specific: 'Ring', measurable: 'Rung', minutes: 5, relevant: 'Leak' }
const withGoal = replay([
	{
		id: 'e1',
		at: '2026-01-07T10:00:00.000Z',
		type: 'dumped',
		text: '',
		goals: [
			{
				id: 'g1',
				title: 'Call the plumber',
				parentId: null,
				smart: { ...smart, dueAt: '2026-01-09T10:00:00.000Z' },
				card: null,
			},
		],
	} as NudgeEvent,
])

beforeEach(() => {
	vi.useFakeTimers()
	keep(() => NOTHING_KEPT)
})
afterEach(() => {
	cleanup()
	vi.useRealTimers()
})

function open() {
	const goal = withGoal.goals.g1 as Goal
	const typed = { relevant: 'The ceiling is wet' }
	keep(() => ({ forms: { g1: { ...newForm(goal), typed } } }))
	const options = (state: NudgeState) =>
		({
			journal: { state, status: 'saved', leftOut: [], putAway: vi.fn() },
			aside: {},
			announce: vi.fn(),
		}) as unknown as Parameters<typeof useChangingGoals>[0]
	const { rerender } = renderHook((state: NudgeState) => useChangingGoals(options(state)), {
		initialProps: withGoal,
	})
	return rerender
}

it('keeps an open form while the list is catching up', () => {
	const show = open()
	show(emptyState())
	act(() => vi.advanceTimersByTime(5000))
	show(withGoal)
	act(() => vi.advanceTimersByTime(120_000))
	expect(keptNow().forms.g1?.typed.relevant).toBe('The ceiling is wet')
})

it('lets go of one for a list this browser has left', () => {
	const show = open()
	show(emptyState())
	act(() => vi.advanceTimersByTime(120_000))
	expect(keptNow().forms.g1).toBeUndefined()
})
