import {
	A_WORD,
	choicesIn,
	couldBeIn,
	FIRST_WORD,
	GAP,
	inSmallLetters,
	writeFirstWord,
	writeOut,
} from './writeOut'

/**
 * Finds which of many phrases fits some words, without trying them all (ADR 14). One pattern with
 * every phrase in it is easy to write, but takes a phone seconds to get ready the first time. So
 * each phrase stays small, only the few that could begin the way the words do are ever looked at,
 * and a long list of names is looked up rather than made into a pattern.
 *
 * Phrases are written as patterns in small letters, with `names` and `several` for the lists.
 */

/** A list of names, such as "cats?|dogs?", as part of a phrase. Never inside brackets. */
export const names = (list: string) => `‹${list}›`
/** One of these things, or more of them: "my red shoes and a coat". Never inside brackets. */
export const several = (thing: string) => `«${thing}»`
const LIST = /‹([^›]*)›|«([^»]*)»/
const AND = ', and |, | and | & | or '

/** Every name in some lists like "cats?|dogs?", each with its place in the order they'd be tried. */
function everyName(lists: string[]): Map<string, number> {
	const isPlain = !lists.some((list) => /\(\?<?[=!]/.test(list))
	const all = new Map<string, number>()
	for (const words of lists.flatMap((list) => writeOut(list))) {
		if (!isPlain || words.endsWith(GAP)) throw new Error(`“${words}” is only the start of a name`)
		if (!all.has(words)) all.set(words, all.size)
	}
	return all
}

/** Finds names anywhere in some words, as one pattern of them all would: the first that fits. */
export function nameFinder(lists: string[]) {
	const known = once(() => {
		const all = everyName(lists)
		return { all, longest: Math.max(...[...all.keys()].map(({ length }) => length)) }
	})
	/** Where the name that starts here ends, with any "'s" on the end of it. */
	function endOfName(words: string, from: number): number | undefined {
		const { all, longest } = known()
		let found: { end: number; place: number } | undefined
		for (let end = from + 1; end <= Math.min(words.length, from + longest + 2); end++) {
			if (/[\p{L}\d-]/u.test(words.charAt(end))) continue
			const said = words.slice(from, end)
			for (const name of /(?:'s|s')$/.test(said) ? [said.slice(0, -2), said] : [said]) {
				const place = all.get(name)
				if (place !== undefined && (!found || place <= found.place)) found = { end, place }
			}
		}
		return found?.end
	}
	/** The same words with a space in place of each name. */
	function takeOut(words: string): string {
		let rest = ''
		for (let at = 0; at < words.length; ) {
			const isStart = at === 0 || !/[\p{L}\d'-]/u.test(words.charAt(at - 1))
			const end = isStart ? endOfName(words, at) : undefined
			rest += end === undefined ? words.charAt(at) : ' '
			at = end ?? at + 1
		}
		return rest
	}
	return { takeOut, isIn: (words: string) => takeOut(words) !== words }
}

/** Sorts phrases by how they begin. What comes back finds the few that could begin with a word. */
function byFirstWord<Phrase>(phrases: Phrase[], patternOf: (phrase: Phrase) => string) {
	/** The place of each phrase in the list, by its first word. */
	const whole = new Map<string, number[]>()
	const starts = new Map<string, number[]>()
	for (const [place, phrase] of phrases.entries())
		for (const written of writeFirstWord(patternOf(phrase))) {
			const gap = written.indexOf(GAP)
			const words = gap < 0 ? written : written.slice(0, gap)
			const [first = ''] = FIRST_WORD.exec(words) ?? []
			// With nothing after it, there could be more of the word: "griev" is how "grieving" starts.
			const sorted = words.length > first.length ? whole : starts
			const before = sorted.get(first)
			if (before) before.push(place)
			else sorted.set(first, [place])
		}
	return (words: Iterable<string>): Phrase[] => {
		const found = new Set<number>()
		for (const word of words) {
			for (const place of whole.get(word) ?? []) found.add(place)
			for (let end = 0; end <= word.length; end++)
				for (const place of starts.get(word.slice(0, end)) ?? []) found.add(place)
		}
		return [...found].sort((a, b) => a - b).map((place) => phrases[place] as Phrase)
	}
}

/** Does something the first time it's needed, and keeps what comes of it. */
function once<Result>(make: () => Result): () => Result {
	let made: { result: Result } | undefined
	return () => {
		made ??= { result: make() }
		return made.result
	}
}

/** Keeps the last answer, as the same words are often asked about many times in a row. */
function lastAnswer<Answer>(find: (words: string) => Answer): (words: string) => Answer {
	let last: { words: string; answer: Answer } | undefined
	return (words) => {
		if (last?.words !== words) last = { words, answer: find(words) }
		return last.answer
	}
}

/** Finds phrases anywhere in some words. `edges` go round every one of them. */
export function anyPhrase(phrases: string[], [before, after]: [string, string], flags = '') {
	const sorted = once(() =>
		byFirstWord(
			phrases.flatMap(choicesIn).map((phrase) => ({
				phrase,
				pattern: once(() => new RegExp(`${before}(?:${phrase})${after}`, `g${flags}`)),
			})),
			({ phrase }) => phrase,
		),
	)
	const patternsFor = lastAnswer((words) => {
		const couldBe = couldBeIn(words)
		return sorted()(['', ...(words.match(A_WORD) ?? [])])
			.filter(({ phrase }) => couldBe(phrase))
			.map(({ pattern }) => pattern())
	})
	return {
		/** Whether there's one in any of these. Asking about them all at once is a lot quicker. */
		isIn(...all: string[]): boolean {
			const patterns = patternsFor(all.join('\n'))
			return all.some((words) => patterns.some((pattern) => words.search(pattern) >= 0))
		},
		/** Puts `instead` in place of each one. Where two begin together, the first in the list wins. */
		replaceIn(words: string, instead: string): string {
			let left = patternsFor(words)
			let done = ''
			for (let from = 0; ; ) {
				let found: RegExpExecArray | undefined
				left = left.filter((pattern) => {
					pattern.lastIndex = from
					const next = pattern.exec(words)
					if (next && (!found || next.index < found.index)) found = next
					return next
				})
				if (!found) return done + words.slice(from)
				done += words.slice(from, found.index) + instead
				from = found.index + found[0].length
			}
		},
	}
}

/** Everywhere that something starting at `from` could stop. */
type Reader = (words: string, from: number) => number[]

/** The places between words, where one part of a phrase can end and the next begin. */
function placesAfter(words: string, from: number): number[] {
	const places = [from]
	for (let at = from + 1; at <= words.length; at++)
		if (at === words.length || /[ ,]/.test(words.charAt(at)) || words[at - 1] === ' ')
			places.push(at)
	return places
}

const readers = new Map<string, Reader>()
/** Most parts turn up in lots of phrases, so each is only ever made once. */
function readerFor(part: string, make: () => Reader): Reader {
	const before = readers.get(part)
	if (before) return before
	const reader = make()
	readers.set(part, reader)
	return reader
}

function readPattern(pattern: string): Reader {
	const whole = new RegExp(`^(?:${pattern})$`, 'u')
	return (words, from) => placesAfter(words, from).filter((to) => whole.test(words.slice(from, to)))
}

function readName(list: string): Reader {
	const all = everyName([list])
	return (words, from) => placesAfter(words, from).filter((to) => all.has(words.slice(from, to)))
}

function readSeveral(thing: string): Reader {
	const one = readersIn(thing)
	const and = readersIn(AND)
	return (words, from) => {
		const ends = new Set(readAll(one, words, [from]))
		// Each one that's found is gone through as well, for what comes after it.
		for (const end of ends)
			for (const next of readAll([...and, ...one], words, [end])) ends.add(next)
		return [...ends]
	}
}

/** A phrase as its parts, in turn. */
function readersIn(phrase: string): Reader[] {
	const found = LIST.exec(phrase)
	if (!found) return phrase ? [readerFor(phrase, () => readPattern(phrase))] : []
	const [part, list, thing = ''] = found
	return [
		...readersIn(phrase.slice(0, found.index)),
		readerFor(part, () => (list === undefined ? readSeveral(thing) : readName(list))),
		...readersIn(phrase.slice(found.index + part.length)),
	]
}

const readAll = (parts: Reader[], words: string, from: number[]): number[] =>
	parts.reduce((places, read) => [...new Set(places.flatMap((place) => read(words, place)))], from)

/** Phrases to find from beginning to end, and what could come after any of them. */
export interface Whole {
	phrases: string
	after?: string
	/** Words that it never is, however well it fits. */
	unless?: RegExp
}

/** Finds the first of these that fits the whole of some words. */
export function wholePhrases<Known extends { fits: Whole }>(all: Known[]) {
	const sorted = once(() =>
		byFirstWord(
			all.flatMap((known) =>
				choicesIn(known.fits.phrases).map((phrase) => ({
					known,
					phrase,
					parts: once(() => readersIn(phrase)),
					// What comes after doesn't matter until the rest has been found.
					after: once(() => readersIn(known.fits.after ?? '')),
				})),
			),
			({ phrase }) => phrase,
		),
	)
	const find = lastAnswer((words) => {
		const couldBe = couldBeIn(words)
		return sorted()(words.match(FIRST_WORD) ?? ['']).find(({ known, phrase, parts, after }) => {
			if (!couldBe(phrase) || known.fits.unless?.test(words)) return false
			const ends = readAll(parts(), words, [0])
			if (!ends.length) return false
			return ends.includes(words.length) || readAll(after(), words, ends).includes(words.length)
		})?.known
	})
	return (typed: string): Known | undefined => find(inSmallLetters(typed))
}
