import { apply, everyGoalIn } from './journal'
import { canStillUndo } from './slip'
import type { NudgeEvent, NudgeState } from './types'

/**
 * Lets go of goals the server would never take that are off the list again. Nobody is waiting for
 * them, and they'd otherwise be sent, and refused, at every visit for good.
 */

const on = (saved: NudgeState, events: readonly NudgeEvent[]) =>
	events.reduce((state, event) => {
		const result = apply(state, event)
		return result.ok ? result.state : state
	}, saved)

/** What's there apart from some goals, to tell whether anything else would look any different. */
const apartFrom = (gone: ReadonlySet<string>, { goals, order, agreedId }: NudgeState) =>
	JSON.stringify([order.filter((id) => !gone.has(id)).map((id) => goals[id]), agreedId])

/**
 * `waiting` without them. Only once it's too late to undo taking them off, and only if nothing else
 * goes or changes with them. Something that was done stays, as that's a result.
 */
export function withoutNeverSaved(
	saved: NudgeState,
	waiting: NudgeEvent[],
	now: number,
): NudgeEvent[] {
	const all = on(saved, waiting)
	const gone = new Set(
		Object.values(all.goals)
			.filter(
				({ id, status, finishedAt, updatedAt }) =>
					!saved.goals[id] &&
					status === 'removed' &&
					finishedAt === null &&
					!canStillUndo(Date.parse(updatedAt), now),
			)
			.map(({ id }) => id),
	)
	// The order of the notes names whatever else was on the screen, and nothing depends on it.
	const changes = waiting
		.filter(({ type }) => type !== 'arranged')
		.map((event) => everyGoalIn(event))
	// A change that's about something else too has to stay, and then so does the rest of what it's about.
	for (let before = -1; before !== gone.size; ) {
		before = gone.size
		for (const goals of changes)
			if (!goals.every((id) => gone.has(id))) for (const id of goals) gone.delete(id)
	}
	if (!gone.size) return waiting
	const left = waiting.filter((event) => !gone.has(everyGoalIn(event)[0] ?? ''))
	return apartFrom(gone, on(saved, left)) === apartFrom(gone, all) ? left : waiting
}
