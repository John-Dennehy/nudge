import { isNotForAList } from './distress'
import { isGuess, parentOf } from './kinds'
import { isAllOrdinary } from './ordinary'
import { PART_OF } from './steps'
import { typedWords } from './typedWords'
import type { Goal, NudgeState } from './types'

/**
 * What's been read already, by everything it goes by. Reading is slow on a phone, and each change
 * makes the goals afresh, so remembering it by goal would read all the words again after every tap.
 */
const known = new Map<string, boolean>()

const wordsIn = ({ title, isOrdinary, guesses, smart, parentId, dumpedAs }: Goal) => {
	const { specific, relevant } = smart
	return { title, isOrdinary, guesses, specific, relevant, isStep: parentId !== null, dumpedAs }
}

/**
 * Whether Nudge knows every word about it, and none is about loss, illness or anything else that
 * matters more than it says. Anything else is never learned from, and learning never moves it. So a
 * medicine or a name that Nudge has never heard of is safe without being on any list (ADR 14).
 */
export function isEveryday(goal: Goal, state: NudgeState): boolean {
	const parent = parentOf(goal, state)
	const words = JSON.stringify([wordsIn(goal), parent && wordsIn(parent)])
	const before = known.get(words)
	if (before !== undefined) return before
	const isIt = readsAsEveryday(goal, state)
	known.set(words, isIt)
	return isIt
}

function readsAsEveryday(goal: Goal, state: NudgeState): boolean {
	if (isNotForAList(goal, state)) return false
	const parent = parentOf(goal, state)
	const words = [goal, ...(parent ? [parent] : [])].flatMap((each) => {
		const theirs = (['specific', 'relevant'] as const).flatMap((part) => {
			const said = each.smart[part]
			const isOurs = !each.guesses || isGuess(each, part) || said?.startsWith(PART_OF)
			return said && !isOurs ? [said] : []
		})
		const typed = typedWords(each)
		// A step Nudge thought of says nothing that what it's for doesn't.
		const isOurStep = each.parentId !== null && isGuess(each, 'specific')
		return [
			...(isOurStep ? [] : [each.title]),
			...theirs,
			...(typed ? [typed.here, typed.around] : []),
		]
	})
	return words.filter(Boolean).every(isAllOrdinary)
}
