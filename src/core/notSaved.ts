import { isNotForAList } from './distress'
import { shortName } from './shortName'
import type { NudgeEvent, NudgeState } from './types'

export interface NotSavedYet {
	/** What someone needs telling about once: their own changes, if any are among them. */
	changeIds: string[]
	/** Starts a sentence, such as “Paint the fence” or Your change to “Paint the fence”. */
	what: string
	/** Whether the goals themselves aren't saved, or a change to them, or only that their time ran out. */
	kind: 'new' | 'change' | 'ranOut'
}

/** Rather than something Nudge recorded by itself. */
const isSomeonesDoing = (change: NudgeEvent) =>
	change.type !== 'asked' &&
	!(change.type === 'finished' && change.auto) &&
	!(change.type === 'answered' && change.auto && change.effect.kind === 'step')

const about = (change: NudgeEvent): string[] =>
	'goals' in change ? change.goals.map((goal) => goal.id) : [change.goalId]

/**
 * Puts changes the server wouldn't take into words. Null if they no longer matter: a goal that was
 * never saved and has been removed since isn't missing from anywhere.
 */
export function whatIsNotSaved(all: readonly NudgeEvent[], state: NudgeState): NotSavedYet | null {
	// The order of the notes isn't worth a word: nothing they typed or did is missing.
	const changes = all.filter(({ type }) => type !== 'arranged')
	const made = new Set(
		changes.flatMap((change) => ('goals' in change ? change.goals.map((goal) => goal.id) : [])),
	)
	/** A step made along with its bigger goal goes under that goal's name. */
	const mainGoal = (id: string): string => {
		const parentId = made.has(id) ? state.goals[id]?.parentId : null
		return parentId ? mainGoal(parentId) : id
	}
	const goalsIn = (change: NudgeEvent) =>
		about(change).filter(
			(id) => state.goals[id] && !(made.has(id) && state.goals[id].status === 'removed'),
		)
	const mattering = changes.filter((change) => goalsIn(change).length > 0)
	const theirs = mattering.filter(isSomeonesDoing)
	const toTell = theirs.length ? theirs : mattering
	const goalIds = [...new Set(toTell.flatMap(goalsIn).map(mainGoal))]
	const [first] = goalIds
	if (!first) return null

	const changeIds = toTell.map((change) => change.id)
	const goal = state.goals[first]
	const isNew = goalIds.every((id) => made.has(id))
	// Nudge never says a worrying name back.
	const isSayable = goal && !isNotForAList(goal, state)
	const unnamed = theirs.length && isNew ? 'Something you added' : 'something on your list'
	const name = isSayable ? `“${shortName(goal.title)}”` : unnamed
	const others = goalIds.length > 1 ? ` and ${goalIds.length - 1} more` : ''
	if (!theirs.length)
		return { changeIds, kind: 'ranOut', what: `The news that ${name}${others} ran out of time` }
	if (isNew) return { changeIds, kind: 'new', what: `${name}${others}` }
	return { changeIds, kind: 'change', what: `Your change to ${name}${others}` }
}
