import { startsWithVerb } from './actions'
import {
	ABUSE,
	COULD_BE_DANGER,
	HEAVY,
	ONLY_A_WAY_OF_TALKING,
	PADDING,
	SAID_PLAINLY,
	WHEN_ALONE,
	WHEN_AND_ITS_LEAD,
} from './distressWords'
import { cleanIdea, hearWhen, splitIdeas, thoughtsIn } from './ideas'
import type { Goal, NudgeState } from './types'

/**
 * Some things people write are not for a list. This finds them before anything is saved, sent or
 * made into a goal (ADR 11). It looks for plain phrases, so it will sometimes be wrong both ways.
 * When it can't tell whether someone is in danger, it says so rather than staying quiet.
 */
export type Distress = 'danger' | 'abuse' | 'heavy'

const any = (phrases: string[]) => new RegExp(`\\b(?:${phrases.join('|')})`)
const everywhere = (phrases: string[]) => new RegExp(any(phrases).source, 'g')

const PLAINLY = any(SAID_PLAINLY)
const DANGER_WORDS = any([...SAID_PLAINLY, ...COULD_BE_DANGER])
const ABUSE_WORDS = any(ABUSE)
const HEAVY_WORDS = any(HEAVY)
const TALKING = everywhere(ONLY_A_WAY_OF_TALKING)
/** What can be looked past: only the padding, then the day and time too, with or without "by" or "on". */
const LOOKED_PAST = [[], WHEN_ALONE, WHEN_AND_ITS_LEAD].map((when) =>
	[[PADDING], when]
		.filter((phrases) => phrases.length)
		.map((phrases) => new RegExp(`${any(phrases).source}(?= |$)`, 'g')),
)

/** Something to do about it, such as "book grief counselling" or "ring the bank, mum died", is a task. */
const SOMETHING_TO_DO =
	/^(?:ring|call|phone|book|email|text|ask|tell|message|talk to|speak to|see|order|buy|send|write|plan|sort|arrange|pay|visit|look up|read|register|cancel|return|collect|pick up)\b/i

const inPlainLetters = (words: string) =>
	words
		.toLowerCase()
		.replace(/['’`]/g, '')
		.replace(/[^a-z0-9]+/g, ' ')
		// "dieee" and "pleaseee"
		.replace(/([a-z])\1{2,}/g, '$1')
		.replace(/\b(?:wnat|watn|wnt)\b/g, 'want')
		.trim()

const without = (what: RegExp, plain: string) => plain.replace(what, ' ').replace(/ +/g, ' ').trim()

/** Some plain words, and the same again without the day, the time and the padding. */
const withAndWithoutWhen = (plain: string) => [
	plain,
	...LOOKED_PAST.map((all) => all.reduce((left, what) => without(what, left), plain)),
]

/**
 * Every way of reading some words: as typed, as the name they'd get on the list, and both without
 * the day, the time and the padding. All checks go through here, so nothing that one of them would
 * turn away can get past another.
 */
function readings(words: string): string[] {
	const names = splitIdeas(words).map((idea) => hearWhen(idea, new Date()).title)
	const all = [words, ...names].map(inPlainLetters).flatMap(withAndWithoutWhen)
	return [...new Set(all.map((each) => without(TALKING, each)))]
}

/** Whether some words are ones that don't belong on a list, and which kind. */
export function distressIn(words: string): Distress | null {
	const all = readings(words)
	if (all.some((each) => DANGER_WORDS.test(each))) return 'danger'
	if (all.some((each) => ABUSE_WORDS.test(each))) return 'abuse'
	const isHeavy = all.some((each) => HEAVY_WORDS.test(each))
	const isToDo = withAndWithoutWhen(inPlainLetters(words)).some((each) =>
		SOMETHING_TO_DO.test(cleanIdea(each)),
	)
	return isHeavy && !isToDo ? 'heavy' : null
}

/** Whether it says, in so many words, that they want to die or to hurt themselves or someone. */
export const saysPlainly = (words: string) => readings(words).some((each) => PLAINLY.test(each))

/** What was found, and where everything they wrote has gone. */
export interface SetAside {
	found: Distress[]
	/** The words it was found in. */
	words: string[]
	/** Left off as well, to be safe, though there may be nothing in them. */
	others: string[]
	rest: string
}

/** Ordinary by themselves, but not worth the risk next to a danger to someone's life. */
const COULD_BE_PART_OF_IT =
	/\b(?:pills?|tablets?|meds|medication|paracetamol|rope|kni(?:fe|ves)|blades?|razors?|gun|bridge|notes?|letters?|will|funeral|goodbyes?)\b/

/** "buy milk, I don't want to be here" has something to keep in it. */
const PIECES = /\s*,\s*|\s+(?:and|but)\s+/

/** "I've been drinking to forget" has an action in it, but nothing to do. */
const isHowTheyAre = (words: string) =>
	/^(?:ive|im|i am|i have been|i was|i feel)\b/.test(inPlainLetters(words))

/** Words the person has said aren't what Nudge took them for. */
export type NotMeant = ReadonlySet<string>
export const asNotMeant = (words: string) => inPlainLetters(words)

/**
 * Takes those thoughts out of what someone wrote. Anything else, such as "ring the dentist", stays
 * in `rest`. With nothing to take out, `rest` is exactly what they wrote. What they've said they
 * didn't mean is an ordinary thing, unless it couldn't be plainer.
 */
export function setAside(text: string, notMeant: NotMeant = new Set()): SetAside {
	const found = new Set<Distress>()
	const isOrdinary = (words: string) => notMeant.has(asNotMeant(words)) && !saysPlainly(words)
	/** Looks past any piece they've said is ordinary. */
	const distress = (words: string) =>
		distressIn(
			words
				.split(PIECES)
				.filter((piece) => !isOrdinary(piece))
				.join(' and '),
		)
	/** "Sort the funeral and I can't stop crying" has both something to do and something not to. */
	const distressInAnyOf = (words: string) =>
		isOrdinary(words)
			? null
			: (distress(words) ??
				words
					.split(/\s+(?:and|but)\s+/)
					.map(distress)
					.find(Boolean))

	type Place = 'aside' | 'others' | 'rest'
	const inOrder: { words: string; place: Place }[] = []
	/** Takes some words out if they're ones to set aside, and says whether they were. */
	const takeOut = (words: string) => {
		const kind = distressInAnyOf(words)
		if (!kind) return false
		found.add(kind)
		const pieces = words.split(PIECES)
		if (!pieces.some(distress)) inOrder.push({ words, place: 'aside' })
		else
			for (const piece of pieces) {
				const isToDo = startsWithVerb(cleanIdea(piece)) && !isHowTheyAre(piece)
				const place = distress(piece) ? 'aside' : isToDo ? 'rest' : 'others'
				inOrder.push({ words: piece, place })
			}
		return true
	}
	for (const { sentence, thoughts } of thoughtsIn(text)) {
		// Some are only clear when the sentence is read as a whole.
		if (!thoughts.some(distressInAnyOf) && takeOut(sentence)) continue
		const isNextToIt = thoughts.some(distressInAnyOf)
		for (const thought of thoughts) {
			if (takeOut(thought)) continue
			const isMoreOfIt = isNextToIt && isHowTheyAre(thought)
			inOrder.push({ words: thought, place: isMoreOfIt ? 'others' : 'rest' })
		}
	}
	if (!found.size) return { found: [], words: [], others: [], rest: text }

	const isRisky = (words: string) =>
		found.has('danger') && COULD_BE_PART_OF_IT.test(inPlainLetters(words))
	const pile = (where: Place) =>
		inOrder
			.filter(
				({ words, place }) => (place === 'rest' && isRisky(words) ? 'others' : place) === where,
			)
			.map(({ words }) => words)
	return {
		found: [...found],
		words: pile('aside'),
		others: pile('others'),
		rest: pile('rest').join('\n'),
	}
}

const known = new WeakMap<Goal, boolean>()

/**
 * A goal saved before Nudge knew better, or a step of one. It stays on the list for the person to
 * rename or remove, but Nudge never offers it, asks about it or says it failed.
 */
export function isNotForAList(goal: Goal, { goals }: NudgeState): boolean {
	const named = (goal.parentId && goals[goal.parentId]) || goal
	const before = known.get(named)
	if (before !== undefined) return before
	const is = isForNoList(named.title, named.isOrdinary)
	known.set(named, is)
	return is
}

/** Whether a goal can't be called this. `isOrdinary` is when the person says it's nothing like that. */
export const isForNoList = (title: string, isOrdinary = false) =>
	isOrdinary ? saysPlainly(title) : distressIn(title) !== null
