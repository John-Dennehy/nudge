import { callIt } from '@/core/distress'
import type { useJournal } from './useJournal'

/** Moving notes about, and telling screen readers where each one went. */
export function useArranging(
	{ dispatch, stateNow }: ReturnType<typeof useJournal>,
	notes: readonly { id: string }[],
	announce: (words: string) => void,
) {
	const nameOf = (goalId: string) => {
		const state = stateNow()
		const goal = state.goals[goalId]
		return goal ? callIt(goal, state) : 'That'
	}
	return {
		/** `to` is its new place, counting from 0. */
		move: (goalId: string, to: number) => {
			const shown = notes.map(({ id }) => id)
			const result = dispatch({ type: 'arrange', goalId, shown, to })
			if (result.ok && result.events.length)
				announce(`${nameOf(goalId)} is now ${to + 1} of ${shown.length}.`)
		},
		sayItIsAtTheEnd: (goalId: string, end: 'first' | 'last') =>
			announce(`${nameOf(goalId)} is already ${end}.`),
	}
}
