import { startsWithVerb } from './actions'
import { replaceDays } from './dates'
import {
	ABUSE,
	AROUND_A_TIME,
	COULD_BE_DANGER,
	HEAVY,
	LEAD,
	ONLY_A_WAY_OF_TALKING,
	PADDING,
	SAID_PLAINLY,
	TIMES,
	TIMES_AFTER_A_LEAD,
} from './distressWords'
import { cleanIdea, splitIdeas, thoughtsIn } from './ideas'
import { isBecauseOfSomeone, isOutOfReach } from './outOfReach'
import { anyPhrase } from './phrases'
import { inPlainLetters } from './plainLetters'
import { remembering } from './remember'
import { shortName } from './shortName'
import type { Goal, NudgeState } from './types'

/**
 * Some things people write are not for a list. This finds them before anything is saved, sent or
 * made into a goal (ADR 11). It looks for plain phrases, so it will sometimes be wrong both ways.
 * When it can't tell whether someone is in danger, it says so rather than staying quiet.
 */
export type Distress = 'danger' | 'abuse' | 'heavy'

const any = (phrases: string[]) => anyPhrase(phrases, ['\\b', ''])

const PLAINLY = any(SAID_PLAINLY)
const DANGER_WORDS = any([...SAID_PLAINLY, ...COULD_BE_DANGER])
const ABUSE_WORDS = any(ABUSE)
const HEAVY_WORDS = any(HEAVY)
const TALKING = any(ONLY_A_WAY_OF_TALKING)
const PADDED = new RegExp(`\\b${PADDING}\\b`, 'g')

/** Each of these takes the place of a day or a time. The first is for a day that "on" goes with. */
const A_DAY = 'qday'
const A_TIME = 'qtime'
const MARK = `(?:${A_DAY}|${A_TIME})`
const CLOCK = /\b\d{1,2}:\d\d\b/g
const AFTER_A_LEAD = `(?<=\\b${LEAD} (?:about |the )?)`
const A_TIME_SAID = anyPhrase(
	[...TIMES, ...TIMES_AFTER_A_LEAD.map((time) => AFTER_A_LEAD + time)],
	['\\b', '\\b'],
)
/** "either tonight or tomorrow", "Friday 15/01 at 9" */
const SEVERAL = new RegExp(
	`(?:\\b${AROUND_A_TIME} )*(${MARK})(?: (?:(?:and|or|to|then|the|${LEAD}) )*(?:${AROUND_A_TIME} )*${MARK})*(?: at the latest| time| ago| week)?`,
	'g',
)

const STARTS_WITH_A_LEAD = new RegExp(`^(?:(${LEAD})\\s+)?(?:the\\s+)?(.*)$`, 'is')
const GO_ON_A_DAY = new RegExp(`\\bgo on (?:the )?${A_DAY}$`)
const ANY_MARK = new RegExp(MARK, 'g')
const MARK_AND_ITS_LEAD = new RegExp(`(?:\\b${LEAD} )?(?:the )?${MARK}`, 'g')

/** Something to do about it, such as "book grief counselling" or "ring the bank, mum died", is a task. */
const SOMETHING_TO_DO =
	/^(?:ring|call|phone|book|email|text|ask|tell|message|talk to|speak to|see|order|buy|send|write|plan|sort|arrange|pay|visit|look up|read|register|cancel|return|collect|pick up)\b/i

const inOneLine = (plain: string) => plain.replace(/ +/g, ' ').trim()
const without = (what: RegExp, plain: string) => inOneLine(plain.replace(what, ' '))

/**
 * Some words in plain letters, and the same again without the padding, the days and the times. Days
 * are found by the rules that the app reads them with, so there's none that only one of them knows.
 */
function withAndWithoutWhen(words: string): string[] {
	const marked = replaceDays(words.replace(CLOCK, ` ${A_TIME} `), (said) => {
		const [, lead = '', rest = ''] = STARTS_WITH_A_LEAD.exec(said) ?? []
		return ` ${lead} ${/^(?:to|tm|this|next|end|week)/i.test(rest) ? A_TIME : A_DAY} `
	})
	const unpadded = without(PADDED, inPlainLetters(marked))
	const when = A_TIME_SAID.replaceIn(unpadded, A_TIME)
	const plain = inPlainLetters(words)
	if (!when.includes(A_DAY) && !when.includes(A_TIME)) return [plain, unpadded]
	const together = when.replace(SEVERAL, '$1')
	return [
		plain,
		without(PADDED, plain),
		// The "on" of "I can't carry on Friday" isn't about the day, but in "I can't go on Friday" it is.
		...[when, together].map((each) => without(ANY_MARK, each.replace(GO_ON_A_DAY, 'go'))),
		...[when, together].map((each) => without(MARK_AND_ITS_LEAD, each)),
	]
}

/** "15/01", from "…on Friday, 15/01" */
const isOnlyWhen = (words: string) => withAndWithoutWhen(words).includes('')

/** Every way of reading some words: as typed, and as the names they'd get on the list. */
const readings = (words: string): string[] => {
	const all = [...new Set([words, ...splitIdeas(words)])].flatMap(withAndWithoutWhen)
	return [...new Set(all.map((each) => inOneLine(TALKING.replaceIn(each, ' '))))]
}

/**
 * Every kind of thing some words sound like, if they don't belong on a list. Someone can be in danger
 * from themselves and from somebody else, and then they need both sorts of help.
 */
function everyDistressIn(words: string): Distress[] {
	const all = readings(words)
	const outOfReach = all.filter(isOutOfReach)
	const isDanger = outOfReach.length > 0 || DANGER_WORDS.isIn(...all)
	const isAbuse = ABUSE_WORDS.isIn(...all) || outOfReach.some(isBecauseOfSomeone)
	if (isDanger || isAbuse)
		return [...(isDanger ? ['danger' as const] : []), ...(isAbuse ? ['abuse' as const] : [])]
	if (!HEAVY_WORDS.isIn(...all)) return []
	const isToDo = withAndWithoutWhen(words).some((each) => SOMETHING_TO_DO.test(cleanIdea(each)))
	return isToDo ? [] : ['heavy']
}

/** Whether some words are ones that don't belong on a list, and the most pressing kind. */
export const distressIn = (words: string): Distress | null => everyDistressIn(words)[0] ?? null

/** Whether it says, in so many words, that they want to die or to hurt themselves or someone. */
export const saysPlainly = (words: string) => PLAINLY.isIn(...readings(words))

/** What people most often stop short of typing. */
const HOW_IT_COULD_END = [
	'myself',
	'me',
	'die',
	'dead',
	'to live',
	'it all',
	'him',
	'her',
	'wake up',
]

/** Whether words someone is in the middle of typing could be about to become ones like that. */
export function couldBecomeDistress(words: string): boolean {
	const withoutLast = words.trim().replace(/\S+$/, '').trim()
	return [words, withoutLast].some(
		(start) => start && HOW_IT_COULD_END.some((end) => distressIn(`${start} ${end}`) !== null),
	)
}

/** What was found, and where everything they wrote has gone. */
export interface SetAside {
	found: Distress[]
	/** The words it was found in. */
	words: string[]
	/** Left off as well, to be safe, though there may be nothing in them. */
	others: string[]
	/** Both of those the way they were typed, for giving back. */
	typed: string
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

/** Whether any of these words are ones the person has said that about. */
export const isNotMeant = (words: string, notMeant: NotMeant) =>
	[...notMeant].some((said) => asNotMeant(words).includes(said) || said.includes(asNotMeant(words)))

/**
 * Takes those thoughts out of what someone wrote. Anything else, such as "ring the dentist", stays
 * in `rest`. With nothing to take out, `rest` is exactly what they wrote. What they've said they
 * didn't mean is an ordinary thing, unless it couldn't be plainer.
 */
export function setAside(text: string, notMeant: NotMeant = new Set()): SetAside {
	const found = new Set<Distress>()
	const heard = new Map<string, Distress[]>()
	const isOrdinary = (words: string) => notMeant.has(asNotMeant(words)) && !saysPlainly(words)
	/** Looks past any piece they've said is ordinary. Null when there's nothing. */
	const distress = (words: string): Distress[] | null => {
		const left = words.split(PIECES).filter((piece) => !isOrdinary(piece))
		const asked = left.join(' and ')
		const kinds = heard.get(asked) ?? everyDistressIn(asked)
		heard.set(asked, kinds)
		return kinds.length ? kinds : null
	}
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
	/** `from` is the whole thought it was part of. */
	const inOrder: { words: string; place: Place; from: string }[] = []
	/** Takes some words out if they're ones to set aside, and says whether they were. */
	const takeOut = (words: string) => {
		const kinds = distressInAnyOf(words)
		if (!kinds) return false
		for (const kind of kinds) found.add(kind)
		const pieces = words.split(PIECES)
		if (!pieces.some(distress)) inOrder.push({ words, place: 'aside', from: words })
		else
			for (const piece of pieces) {
				const isToDo = startsWithVerb(cleanIdea(piece)) && !isHowTheyAre(piece)
				const isPartOfIt = distress(piece) || isOnlyWhen(piece)
				const place = isPartOfIt ? 'aside' : isToDo ? 'rest' : 'others'
				inOrder.push({ words: piece, place, from: words })
			}
		return true
	}
	for (const { sentence, thoughts } of thoughtsIn(text)) {
		// Some are only clear when the sentence is read as a whole.
		if (!thoughts.some(distressInAnyOf) && takeOut(sentence)) continue
		const isNextToIt = thoughts.some(distressInAnyOf)
		// "He's got a knife, I'm not safe" needs both sorts of help, and no one part of it says so.
		if (isNextToIt) for (const kind of distress(sentence) ?? []) found.add(kind)
		for (const thought of thoughts) {
			if (takeOut(thought)) continue
			const isMoreOfIt = isNextToIt && (isHowTheyAre(thought) || isOnlyWhen(thought))
			inOrder.push({ words: thought, place: isMoreOfIt ? 'others' : 'rest', from: thought })
		}
	}
	if (!found.size) return { found: [], words: [], others: [], typed: '', rest: text }

	const isRisky = (words: string) =>
		found.has('danger') && COULD_BE_PART_OF_IT.test(inPlainLetters(words))
	const placed = inOrder.map((each) =>
		each.place === 'rest' && isRisky(each.words) ? { ...each, place: 'others' as const } : each,
	)
	const pile = (where: Place) =>
		placed.filter(({ place }) => place === where).map(({ words }) => words)
	const kept = new Set(placed.filter(({ place }) => place === 'rest').map(({ from }) => from))
	const typed = placed
		.filter(({ place }) => place !== 'rest')
		.map(({ words, from }) => (kept.has(from) ? words : from))
	return {
		found: [...found],
		words: pile('aside'),
		others: pile('others'),
		typed: [...new Set(typed)].join('\n'),
		rest: pile('rest').join('\n'),
	}
}

/**
 * A goal saved before Nudge knew better, or a step with such a name or of such a goal. It stays on the list for the person to
 * rename or remove, but Nudge never offers it, asks about it or says it failed.
 */
export function isNotForAList(goal: Goal, { goals }: NudgeState): boolean {
	const parent = goal.parentId ? goals[goal.parentId] : undefined
	return (parent !== undefined && isWorrying(parent)) || isWorrying(goal, parent?.isOrdinary)
}

const isWorrying = ({ title, isOrdinary }: Goal, isOfAnOrdinaryOne = false) =>
	isForNoList(title, isOrdinary || isOfAnOrdinaryOne)

/** Its name in a sentence, unless that's a worrying one. Nudge never says those back. */
export const callIt = (goal: Goal, state: NudgeState) =>
	isNotForAList(goal, state) ? 'That' : `“${shortName(goal.title)}”`

const remember = remembering<boolean>()

/** Whether a goal can't be called this. `isOrdinary` is when the person says it's nothing like that. */
const isForNoList = (title: string, isOrdinary: boolean) =>
	remember(`${isOrdinary} ${title}`, () =>
		isOrdinary ? saysPlainly(title) : distressIn(title) !== null,
	)
