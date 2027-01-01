import { callIt } from './distress'
import type { NudgeState } from './types'

const ELSEWHERE = 'on another device or tab'

/**
 * Why what they were looking at isn't there any more, when it wasn't them: another device or tab
 * moved it on. Null if it's not known here at all, as then there's nothing true to say.
 */
export function whatHappened(goalId: string, state: NudgeState): string | null {
	const goal = state.goals[goalId]
	if (!goal) return null
	const name = callIt(goal, state)
	const other = state.agreedId && state.agreedId !== goalId ? state.goals[state.agreedId] : null
	if (goal.isUndone) return `${name} is back on your list. It was undone ${ELSEWHERE}.`
	if (goal.replacedBy) return `${name} was changed ${ELSEWHERE}.`
	switch (goal.status) {
		case 'succeeded':
			return `${name} was marked done ${ELSEWHERE}.`
		case 'failed':
			return `${name} was marked as failed ${ELSEWHERE}.`
		case 'removed':
			return `${name} came off your list ${ELSEWHERE}.`
		case 'ready':
			return other
				? `${callIt(other, state)} was started ${ELSEWHERE}, so ${name === 'That' ? 'that' : name} is back with the rest.`
				: `${name} was put back ${ELSEWHERE}.`
		default:
			return `${name} was changed ${ELSEWHERE}.`
	}
}
