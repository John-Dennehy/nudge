import { isNotForAList } from './distress'
import { listGoals } from './journal'
import type { Goal, NudgeState } from './types'

/**
 * What's finished and hasn't been looked back on, newest first. When several days went by on their
 * own, only the latest is brought up: coming back to Nudge should never mean a pile of failures.
 * The others are in `wentBy`, to be put back all at once or left alone.
 */
export function missesToShow(state: NudgeState): { toLookAt: Goal[]; wentBy: Goal[] } {
	const parents = new Set(Object.values(state.goals).map(({ parentId }) => parentId))
	const finished = listGoals(
		state,
		(goal) =>
			(goal.status === 'succeeded' || goal.status === 'failed') &&
			!parents.has(goal.id) &&
			!goal.isClosed &&
			!isNotForAList(goal, state),
	).reverse()
	const byThemselves = finished.filter(({ auto }) => auto)
	const latest = byThemselves.reduce<Goal | undefined>(
		(best, goal) => (!best || (goal.finishedAt ?? '') > (best.finishedAt ?? '') ? goal : best),
		undefined,
	)
	const isLeft = ({ reflection }: Goal) => !reflection
	return {
		toLookAt: finished.filter((goal) => isLeft(goal) && (!goal.auto || goal === latest)),
		// A step of something bigger comes round again by itself.
		wentBy: byThemselves.filter(
			(goal) =>
				isLeft(goal) && goal !== latest && !goal.parentId && goal.finishedAt === latest?.finishedAt,
		),
	}
}
