import { isSomethingToDo, startsWithVerb } from './actions'
import {
	type Distress,
	distressIn,
	isNotMeant,
	type NotMeant,
	type SetAside,
	saysPlainly,
	setAside,
} from './distress'
import { type Heard, hearMinutes, hearWhen, hearWhy, ideasIn } from './ideas'
import { MAX_PIECE } from './limits'
import { isChangingMedicine } from './medicine'
import { knownAs } from './playbooks'
import { knownTask } from './smallTasks'
import type { GoalKind, Smart } from './types'

/**
 * Turns a raw brain dump into drafts: one per idea, with what the person said about it kept apart
 * from what's only a guess. This is the offline engine. The AI engine (server/untangleAi.ts) fills
 * in the same Draft shape, so everything after this point is shared. guess.ts fills the gaps.
 */

export interface Draft {
	title: string
	kind: GoalKind
	/** Where the kind came from: the person, or a guess Nudge trusts or doesn't. */
	kindIs: 'theirs' | 'fair' | 'unsure'
	/** The parts the person gave in their own words. */
	said: Partial<Smart>
	/** The AI's guesses at the rest. */
	hunches: Partial<Smart>
	/** What the person said about the first step, when it's something bigger. */
	theirStep?: { title?: string; minutes?: number }
	/** The AI's first steps, when it's something bigger. */
	steps: { title: string; minutes: number }[]
	/** The person says it's nothing worrying, though its name sounds like it could be (ADR 11). */
	isOrdinary?: true
	/**
	 * What its name sounds like, if it isn't one for a list. It's found once, when the words are read,
	 * and nothing later looks again. A draft with anything here is never added.
	 */
	distress: Distress | null
}

/** What someone said about a quick task, as the first step of something bigger. */
export const stepFrom = (title: string, specific?: string | null, minutes?: number | null) => ({
	// The first thing to do is often only the name again.
	...(specific && specific !== title ? { title: specific } : {}),
	...(minutes ? { minutes } : {}),
})

/** How a wish with no end or edges begins: "be happier", "drink more water", "find a hobby". */
const A_WISH =
	/^(?:be(?:come)?|feel|stop|quit|give up|get (?:better|over|used|back into|out of|married|pregnant)|improve|have (?:more|a better|less|a baby|kids)|more|less|live|worry|enjoy|build up|cut down|keep up|work on my(?:self| \w+$)|fall in love|look after my|start \w+ing$|find (?:love|a (?:hobby|partner|girlfriend|boyfriend)|myself)|learn to|\w+ (?:more|less|better)\b)/i
/** A thing to do once, however it begins: "buy more milk", "feel under the sofa", "beat the eggs". */
const ONE_THING =
	/^(?:feel under|beat (?:(?:the|some|an?|my|our|\d+|two|three|four) )?(?:egg|cream|butter|batter|mixture|rug|carpet|mat|cushion|traffic|rush|queue|crowd)s?\b|enjoy the|(?:buy|order|get|find|bring|ask for|print|make) (?:more|less)\b)/i
/** "Get", "sort" and the like don't say what to do, so there's more to it than one thing. */
const SAYS_LITTLE =
	/^(?:get|sort|do|finish|start|stop|prep|prepare|organi[sz]e|host|make|deal with|set up|study|save|review|see|give)\b/i
/** These hardly ever come to one sitting, whatever they're about. */
const TAKES_A_WHILE =
	/^(?:write|draft|plan|learn|revise|research|paint|decorate|redecorate|redo|do up|apply|claim|appeal|move|declutter|build)\b(?! (?:down|back|to)\b)/i
/** "Ten minutes a day" is something to keep up, not one thing to do. */
const A_HABIT = /\b(?:daily|(?:a|each|every|per) (?:day|week|morning|evening|night))\b/i

/** Which kind of thing it is, and whether that's more than a shot in the dark. */
export function guessKind(title: string, comfortMinutes = 20): { kind: GoalKind; isSure: boolean } {
	const minutesSaid = hearMinutes(title)
	if (minutesSaid && !A_HABIT.test(title)) return { kind: 'task', isSure: true }
	// Never something to work towards, or to take a step at a time.
	if (isChangingMedicine(title)) return { kind: 'task', isSure: false }
	const book = knownAs(title)
	if (book === 'goal') return { kind: 'goal', isSure: isMoreThanAWord(title) }
	if (book === 'bigger') return { kind: 'job', isSure: startsWithVerb(title) }
	const known = knownTask(title)
	if (known?.isSized) {
		const isTooBig = !known.isOneGo && known.minutes > comfortMinutes
		return { kind: isTooBig && book ? 'job' : 'task', isSure: true }
	}
	if (book) return { kind: 'job', isSure: startsWithVerb(title) }
	if (known) return { kind: 'task', isSure: true }
	if (minutesSaid || (A_WISH.test(title) && !ONE_THING.test(title)))
		return { kind: 'goal', isSure: false }
	// With an action, it's something to do. Without one, the first step is to say what.
	const isAnAction =
		isSomethingToDo(title) && !SAYS_LITTLE.test(title) && !TAKES_A_WHILE.test(title)
	return { kind: isAnAction ? 'task' : 'job', isSure: false }
}

/** One word, such as "depression", could mean anything. */
const isMoreThanAWord = (title: string) => /\s/.test(title.trim())

export interface UntangleOptions {
	now: Date
	/** Anything expected to take longer than this is split into smaller steps. */
	comfortMinutes?: number
}

/** The offline engine: brain dump in, drafts out. */
export const untangle = (text: string, options: UntangleOptions): Draft[] =>
	ideasIn(text).map(({ idea }) => readIdea(idea, options))

/** One idea's name, day, size and whether it's for a list. */
function readIdea(idea: string, { now, comfortMinutes }: UntangleOptions): Draft {
	const { title, dueAt } = hearWhen(idea, now)
	const { kind, isSure } = guessKind(title, comfortMinutes)
	return {
		title,
		kind,
		kindIs: isSure ? 'fair' : 'unsure',
		said: whatTheySaid(title, dueAt, kind),
		hunches: {},
		steps: [],
		distress: distressIn(title),
	}
}

/** What someone wrote, read once: what goes on the list, and what the panel has to account for. */
export interface Read extends SetAside {
	drafts: Draft[]
	/** The same drafts, in lots that can each be saved, with the words they came from. */
	pieces: Piece[]
	/** Single thoughts that no change can hold. They're in none of the above. */
	tooLong: string[]
}

export interface Piece {
	text: string
	drafts: Draft[]
}

/** As many thoughts to a piece as fit. What's short enough stays exactly as it was typed. */
function inPieces(rest: string, all: { from: string; draft: Draft }[]): Piece[] {
	if (!all.length) return []
	if (rest.length <= MAX_PIECE) return [{ text: rest, drafts: all.map(({ draft }) => draft) }]
	const pieces: (Piece & { last: string })[] = []
	for (const { from, draft } of all) {
		const piece = pieces.at(-1)
		// Two things can come from one thought.
		const text = piece?.last === from ? piece.text : `${piece?.text}\n${from}`
		if (!piece || text.length > MAX_PIECE) pieces.push({ text: from, drafts: [draft], last: from })
		else Object.assign(piece, { text, last: from }).drafts.push(draft)
	}
	return pieces.map(({ text, drafts }) => ({ text, drafts }))
}

/** Reads a brain dump. Every thought in it ends up in `drafts`, `words`, `others` or `tooLong`. */
export function readDump(text: string, options: UntangleOptions, notMeant: NotMeant = new Set()) {
	const aside = setAside(text, notMeant)
	const all = ideasIn(aside.rest).map(({ idea, from }) => {
		const draft = readIdea(idea, options)
		const isOrdinary = draft.distress && isNotMeant(from, notMeant) && !saysPlainly(draft.title)
		return { from, draft: isOrdinary ? { ...draft, isOrdinary, distress: null } : draft }
	})
	// Only its new name gave it away, once the day was out.
	const more = all.filter(({ draft }) => draft.distress)
	const ordinary = all.filter(({ draft }) => !draft.distress)
	const kept = ordinary.filter(({ from }) => from.length <= MAX_PIECE)
	const wordsFrom = (some: typeof all) => [...new Set(some.map(({ from }) => from))]
	const rest = more.length ? wordsFrom(kept).join('\n') : aside.rest
	const read: Read = {
		...aside,
		drafts: kept.map(({ draft }) => draft),
		pieces: inPieces(rest, kept),
		tooLong: wordsFrom(ordinary.filter((each) => !kept.includes(each))),
	}
	if (!more.length) return read
	return {
		...read,
		found: [...new Set([...aside.found, ...more.flatMap(({ draft }) => draft.distress ?? [])])],
		words: [...aside.words, ...wordsFrom(more)],
		typed: [aside.typed, ...wordsFrom(more)].filter(Boolean).join('\n'),
		rest,
	}
}

function whatTheySaid(title: string, dueAt: Heard['dueAt'], kind: GoalKind): Partial<Smart> {
	const why = hearWhy(title)
	const minutes = kind === 'task' ? hearMinutes(title) : null
	return {
		...(why ? { relevant: why } : {}),
		...(minutes ? { minutes } : {}),
		...(dueAt ? { dueAt: dueAt.toISOString() } : {}),
	}
}

/** What the AI engine returns for each idea. Dates come back as words and are read locally. */
export interface Suggestion {
	title: string
	big: boolean
	minutes: number
	specific: string | null
	measurable: string | null
	relevant: string | null
	when: string | null
	starters: { title: string; minutes: number }[]
}

/** Words that fill a part without saying anything. */
const SAYS_NOTHING =
	/^(?:(?:it|this|that|task|the task|everything|all)(?:['’]s| is| are)? ?)?(?:all )?(?:done|finished|complete|completed|sorted|over)$|^(?:n\/?a|none|unknown|unclear|not sure|tbd|start|begin|do it|get started|just start)$/i

/** The words, if they say anything. "It's done" doesn't. */
export const meaningful = (words: string | null): string | null =>
	words && !SAYS_NOTHING.test(words.trim().replace(/[.!]+$/, '')) ? words : null

const plain = (words: string) => words.toLowerCase().replace(/’/g, "'").replace(/\s+/g, ' ')

/** How many of a reason's longer words have to be theirs for it to be what they said. */
const MOSTLY = 0.6
const LONG_WORD = 4

/** The AI is asked never to make up a reason. This checks, as a made-up one isn't the person's. */
function isInTheirWords(reason: string, dump: string): boolean {
	const said = new Set(plain(dump).match(/[\w']+/g) ?? [])
	const words = (plain(reason).match(/[\w']+/g) ?? []).filter((word) => word.length >= LONG_WORD)
	return words.length > 0 && words.filter((word) => said.has(word)).length / words.length >= MOSTLY
}

/** Something to put in front of "by Friday", so that it reads like any other idea. */
const DO_IT = 'Do it'

/** One of the AI's suggestions as a draft. `dump` is what the person wrote, to check it against. */
export function draftFromSuggestion(
	suggestion: Suggestion,
	dump: string,
	{ now, comfortMinutes = 20 }: UntangleOptions,
): Draft {
	const { when, steps, relevant, minutes } = { ...suggestion, steps: suggestion.starters }
	const whenIsTheirs = when !== null && plain(dump).includes(plain(when))
	const heard = when ? hearWhen(`${DO_IT} ${when}`, now) : null
	// Words such as "by summer", or ones Nudge can't read, stay in the name or they'd be lost.
	const lasting = whenIsTheirs ? heard?.title.slice(DO_IT.length).trim() : null
	const isMissing = lasting && !plain(suggestion.title).includes(plain(lasting))
	const title = isMissing ? `${suggestion.title} ${lasting}` : suggestion.title

	const guess = guessKind(title, comfortMinutes)
	// Built-in rules know a life goal when they see one. Otherwise the AI has understood more.
	// Nudge has nothing to say about changing a medicine, and nor does the AI through it.
	const isNotOurs = isChangingMedicine(title)
	const isGoal = guess.kind === 'goal' && (guess.isSure || suggestion.big)
	const isBig =
		!isNotOurs && (suggestion.big || (minutes > comfortMinutes && !knownTask(title)?.isOneGo))
	const kind = isGoal ? 'goal' : isBig ? 'job' : 'task'

	const dueAt = heard?.dueAt?.toISOString()
	const why = meaningful(relevant)
	const specific = isNotOurs ? null : meaningful(suggestion.specific)
	const measurable = isNotOurs ? null : meaningful(suggestion.measurable)
	return {
		title,
		kind,
		kindIs: guess.isSure || kind !== 'goal' ? 'fair' : 'unsure',
		said: {
			...(why && isInTheirWords(why, dump) ? { relevant: why } : {}),
			...(dueAt && whenIsTheirs ? { dueAt } : {}),
		},
		hunches: {
			...(why ? { relevant: why } : {}),
			...(dueAt ? { dueAt } : {}),
			...(measurable ? { measurable } : {}),
			...(specific && kind === 'task' ? { specific } : {}),
			...(kind === 'task' ? { minutes } : {}),
		},
		steps: kind === 'task' ? [] : steps.slice(0, 3),
		distress: distressIn(title),
	}
}
