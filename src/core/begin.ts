import { type Contact, contactsIn } from './contacts'
import { isGuess, parentOf } from './kinds'
import { wordsFor } from './noteWords'
import { withoutStart } from './otherWays'
import { doneWhenFor } from './playbooks'
import { isHard, type Opener, openerFor } from './reaching'
import { ANY_TASK } from './smallTasks'
import { ANY_STEP_DONE } from './steps'
import { helpFor, isHelpText, type TaskHelp } from './taskHelp'
import type { Goal, NudgeState } from './types'

/**
 * What helps someone begin, once they've picked something. Starting is the hard part, so it's the
 * smallest first movement or something to say, and only from what Nudge really knows.
 */
export interface Beginning {
	heading: string
	/** The first thing to do. Null when a tap on a contact is, or when Nudge can't be sure. */
	firstStep: string | null
	/** Something they could say or write. */
	opener: Opener | null
	contacts: Contact[]
	/** How they'll know they can stop. */
	doneWhen: string | null
	/** The bigger thing it's for, unless that's the heading. */
	towards: string | null
}

const A_SMALL_PART = 'Just this bit. Nothing else.'

/** Words that lose their capital in the middle of a sentence. A name never does. */
const ORDINARY_START =
	/^(?:the|it|it['’]s|its|they|they['’]ve|they['’]re|every|what|there|there['’]s|there['’]re|everything|things|nothing|all|a|an|one|my|clean)\b(?!['’])/i

/** True of anything, so there's no point in saying it here. */
const SAYS_NOTHING: readonly string[] = [ANY_TASK.doneWhen, ANY_STEP_DONE]

/**
 * Whether a guess is still one Nudge would make. What was saved before Nudge knew better stays as
 * it was saved, and isn't shown here.
 */
const isStillRight = (guess: string, now: (string | null | undefined)[]) =>
	now.includes(guess) || !isHelpText(guess)

function signOf({ title, smart, guesses }: Goal, help: TaskHelp | null): string | null {
	const { measurable } = smart
	if (!measurable || !guesses?.measurable) return measurable
	if (SAYS_NOTHING.includes(measurable)) return help?.doneWhen ?? null
	return isStillRight(measurable, [help?.doneWhen, doneWhenFor(title)])
		? measurable
		: (help?.doneWhen ?? null)
}

/** "Done when it's sent", or after a colon if it may not read as one sentence. */
function doneWhen(goal: Goal, help: TaskHelp | null): string | null {
	const sign = signOf(goal, help)
	if (!sign) return null
	const isOurs = isGuess(goal, 'measurable')
	if (isOurs && /^I\b/.test(sign)) return `Done when ${withFullStop(sign)}`
	if (!isOurs || !ORDINARY_START.test(sign)) return `Done when: ${sign}`
	return `Done when ${withFullStop(sign.charAt(0).toLowerCase() + sign.slice(1))}`
}

const withFullStop = (words: string) => (/[.!?…]$/.test(words) ? words : `${words}.`)

export function beginningFor(goal: Goal, state: NudgeState): Beginning {
	const parent = parentOf(goal, state)
	const { heading, wayIn } = wordsFor(goal, state)
	const { title, smart } = goal
	const contacts = contactsIn(title, smart.specific, smart.relevant, parent?.title ?? null)
	const help = helpFor(withoutStart(title))
	const isWrong =
		isGuess(goal, 'specific') &&
		(isHard(title) || !isStillRight(smart.specific ?? '', [help?.startWith]))
	const isOwn = smart.specific !== title && !isWrong
	const own = wayIn ?? (isOwn ? smart.specific : null)
	const isOneTap = contacts.some(({ kind }) => kind !== 'map')
	// A step Nudge came up with is small. One of theirs may not be.
	const isSmallPart = parent && isGuess(goal, 'specific') && !isHard(title)
	return {
		heading,
		// With their number right there, looking for it isn't the way in.
		firstStep:
			own ??
			(isOneTap
				? null
				: (help?.movement ?? help?.startWith ?? (isSmallPart ? A_SMALL_PART : null))),
		opener: openerFor(title),
		contacts,
		doneWhen: doneWhen(goal, help),
		towards: parent && parent.title !== heading ? parent.title : null,
	}
}

/** Every line here that Nudge can show, for checking that it's all plain English. */
export const allBeginningText = (): string[] => [A_SMALL_PART]
