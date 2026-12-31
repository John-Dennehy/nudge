import { shortName } from './shortName'
import type { NudgeEvent, NudgeState } from './types'

export interface NotSavedYet {
	/** The goals it's about. */
	goalIds: string[]
	/** Starts a sentence, such as “Paint the fence” or Your change to “Paint the fence”. */
	what: string
	/** True if the goals themselves aren't saved, rather than changes to them. */
	isNew: boolean
}

/**
 * Puts changes the server wouldn't take into words. Null if they no longer matter: a goal that was
 * never saved and has been removed since isn't missing from anywhere.
 */
export function whatIsNotSaved(
	changes: readonly NudgeEvent[],
	state: NudgeState,
): NotSavedYet | null {
	const made = new Set(
		changes.flatMap((change) => ('goals' in change ? change.goals.map((goal) => goal.id) : [])),
	)
	/** A step made along with its bigger goal goes under that goal's name. */
	const mainGoal = (id: string): string => {
		const parentId = made.has(id) ? state.goals[id]?.parentId : null
		return parentId ? mainGoal(parentId) : id
	}
	const about = new Set(
		changes
			.flatMap((change) =>
				'goals' in change ? change.goals.map((goal) => goal.id) : [change.goalId],
			)
			.filter((id) => state.goals[id] && !(made.has(id) && state.goals[id].status === 'removed'))
			.map(mainGoal),
	)
	const goalIds = [...about]
	const [first] = goalIds
	if (!first) return null

	const isNew = goalIds.every((id) => made.has(id))
	const name = shortName(state.goals[first]?.title ?? '')
	const others = goalIds.length > 1 ? ` and ${goalIds.length - 1} more` : ''
	if (isNew)
		return { goalIds, isNew, what: `${name ? `“${name}”` : 'Something you added'}${others}` }
	return { goalIds, isNew, what: `Your change to ${name ? `“${name}”` : 'a goal'}${others}` }
}
