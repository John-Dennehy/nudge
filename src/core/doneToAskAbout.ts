import { isNotForAList } from './distress'
import { listGoals } from './journal'
import type { Goal, NudgeState } from './types'

/** What's done and hasn't been looked back on, the latest first. It only comes up if they ask. */
export function doneToAskAbout(state: NudgeState): Goal[] {
	const parents = new Set(Object.values(state.goals).map(({ parentId }) => parentId))
	return listGoals(
		state,
		(goal) =>
			goal.status === 'succeeded' &&
			!goal.reflection &&
			!parents.has(goal.id) &&
			!goal.isClosed &&
			!isNotForAList(goal, state),
	).sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''))
}
