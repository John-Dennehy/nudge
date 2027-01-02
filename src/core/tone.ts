import { clearTone } from './clearWords'
import { couldBeHeavy } from './couldBeHeavy'
import { isGuess, parentOf } from './kinds'
import { couldBeMedicine, isStoppingMedicine } from './medicine'
import { isAllOrdinary } from './ordinary'
import { canBeInPart, isOrdinaryThing, otherWays, withoutStart } from './otherWays'
import { soundsHard } from './reaching'
import { remembering } from './remember'
import { PART_OF } from './steps'
import { typedWords } from './typedWords'
import type { Goal, NudgeState } from './types'

/**
 * How to speak about something that failed (ADR 14). Not knowing is the usual case, and lands in the
 * middle, so what Nudge says then has to be right for anything at all.
 *
 * - `usual`: an everyday thing, and Nudge knows every word of it. It's also the only kind that Nudge
 *   learns from, or moves for what it's learned (ADR 15).
 * - `unsure`: anything else. Plain and friendly, with nothing jokey.
 * - `urgent`: danger, health or money trouble, in so many words. What helps is another go now.
 * - `gentle`: loss and illness, in so many words. It can wait.
 */
export type Tone = 'usual' | 'unsure' | 'urgent' | 'gentle'

/** Loss, illness, danger, health or money trouble, in so many words. */
export const isSerious = (tone: Tone) => tone === 'gentle' || tone === 'urgent'

/** This one and every try before it, the latest first. */
export function triesAt(goal: Goal, { goals }: NudgeState): Goal[] {
	const tries: Goal[] = []
	let each: Goal | undefined = goal
	while (each && !tries.includes(each)) {
		tries.push(each)
		each = each.retryOf ? goals[each.retryOf] : undefined
	}
	return tries
}

/**
 * What they called it, before Nudge suggested any other way: "Call Mum" for "Message Mum". If
 * they've given it a new name of their own since, it's that.
 */
export function firstCalled(goal: Goal, state: NudgeState): string {
	const now = withoutStart(goal.title)
	const isThat = (title: string) =>
		title === now || otherWays(title).some((way) => withoutStart(way.title) === now)
	const names = triesAt(goal, state).map(({ title }) => withoutStart(title))
	return names.reverse().find(isThat) ?? now
}

/** What they said about it themselves, beyond its name. */
const ownWords = (goal: Goal) =>
	(['specific', 'relevant'] as const).flatMap((part) => {
		const words = goal.smart[part]
		const isOurs = !goal.guesses || isGuess(goal, part) || words?.startsWith(PART_OF)
		return words && words !== goal.title && !isOurs ? [words] : []
	})

const remember = remembering<Tone>()

/** Everything the tone of a goal goes by. */
const wordsIn = ({ title, guesses, smart, parentId, dumpedAs }: Goal) => {
	const { specific, relevant } = smart
	return [title, guesses, specific, relevant, parentId !== null, dumpedAs]
}

export function toneOf(goal: Goal, state: NudgeState): Tone {
	const parent = parentOf(goal, state)
	const before = triesAt(goal, state).map(({ title }) => title)
	const key = JSON.stringify([wordsIn(goal), parent ? wordsIn(parent) : null, before])
	return remember(key, () => readTone(goal, state))
}

/** Everything there is to go by: as it was typed, its name, what it's a step of, and why. */
function readTone(goal: Goal, state: NudgeState): Tone {
	const parent = parentOf(goal, state)
	const all = parent ? [goal, parent] : [goal]
	const first = firstCalled(goal, state)
	// With a new name of their own, what they typed at first is out of date.
	const typed = [
		...(goal.dumpedAs?.title === first ? [goal] : []),
		...(parent && parent.dumpedAs?.title === parent.title ? [parent] : []),
	].flatMap((each) => typedWords(each) ?? [])
	const names = [...all.map(({ title }) => title), first, ...typed.map(({ here }) => here)]
	const clear = clearTone(
		...names,
		...all.flatMap(({ smart }) => [smart.specific ?? '', smart.relevant ?? '']),
	)
	const theirWords = [...names, ...all.flatMap(ownWords)]
	// "Try again now" is right for taking a medicine, and never for stopping one.
	if (clear === 'urgent' && theirWords.some(isStoppingMedicine)) return 'unsure'
	if (clear) return clear
	if (theirWords.some((words) => couldBeMedicine(words) || couldBeHeavy(words))) return 'unsure'

	// A step that Nudge thought of is as ordinary as what it's for. One of theirs speaks for itself.
	const isTheirs = !parent || !isGuess(goal, 'specific')
	const isOrdinary =
		(!parent || isOrdinaryThing(parent.title) || canBeInPart(parent.title) === true) &&
		(!isTheirs || isOrdinaryThing(first)) &&
		all.flatMap(ownWords).every(isAllOrdinary) &&
		!typed.some(({ around }) => clearTone(around) || soundsHard(around))
	return isOrdinary ? 'usual' : 'unsure'
}
