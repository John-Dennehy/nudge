import { callIt } from './distress'
import type { NudgeState } from './types'

const ELSEWHERE = 'on another device or tab'

/** What's said on the screen until they do something else. */
export type News =
	| string
	/** What became of this, somewhere else. It can change again while it's still on the screen. */
	| { about: string }
	/** Only kind, so it's small and quiet. */
	| { kindly: string }

/** The words for it, as things are now. */
export function newsNow(news: News, state: NudgeState): string {
	if (typeof news === 'string') return news
	if ('kindly' in news) return news.kindly
	const goal = state.goals[news.about]
	const isDoing = state.agreedId && [news.about, goal?.replacedBy].includes(state.agreedId)
	// Home says what they're in the middle of.
	return isDoing ? '' : (whatHappened(news.about, state) ?? '')
}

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
			return goal.reflection?.next === 'let-go'
				? `${name} was let go ${ELSEWHERE}.`
				: `${name} was marked as failed ${ELSEWHERE}.`
		case 'removed':
			return `${name} came off your list ${ELSEWHERE}.`
		case 'ready':
			return other
				? `${callIt(other, state)} was started ${ELSEWHERE}, so ${name === 'That' ? 'that' : name} is back with the rest.`
				: `${name} was put back ${ELSEWHERE}.`
		case 'agreed':
			return `${name} was started ${ELSEWHERE}.`
		default:
			return `${name} was changed ${ELSEWHERE}.`
	}
}
