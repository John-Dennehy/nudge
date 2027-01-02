/**
 * Reads a pattern such as "cats?|(?:big )?dogs?" for what it could be, without making it. Making one
 * is slow on a phone, and hardly any of them are needed for any one phrase (ADR 14).
 */

/** Letters with or without accents, and numbers. A quote mark or an emoji is never part of a word. */
const IN_A_WORD = 'a-z\\d\\u00df-\\u00f6\\u00f8-\\u024f'
export const A_WORD = new RegExp(`[${IN_A_WORD}]+`, 'g')
export const FIRST_WORD = new RegExp(`^[${IN_A_WORD}]*`)
const AFTER_A_WORD = new RegExp(`[^${IN_A_WORD}]`)
/** Whether there's anything after the first word. */
export const hasMore = (words: string) => AFTER_A_WORD.test(words)

/** Where a pattern could have anything, such as "\w+", so it can't be written out. */
export const GAP = '…'

/** Where the bracket that opens at `from` closes. */
function closingOf(pattern: string, from: number): number {
	const sign = /\\.|[()]/g
	sign.lastIndex = from
	let depth = 0
	for (let found = sign.exec(pattern); found; found = sign.exec(pattern)) {
		if (found[0] === '(') depth++
		else if (found[0] === ')' && --depth === 0) return found.index
	}
	throw new Error(`No closing bracket in ${pattern}`)
}

/** The choices in a pattern: "a|b(?:c|d)" has two. */
export function choicesIn(pattern: string): string[] {
	if (!/[\\(«‹]/.test(pattern)) return pattern.split('|')
	const choices: string[] = []
	const sign = /\\.|[(|«‹]/g
	let start = 0
	for (let found = sign.exec(pattern); found; found = sign.exec(pattern)) {
		const { 0: said, index } = found
		if (said === '(') sign.lastIndex = closingOf(pattern, index)
		else if (said === '«') sign.lastIndex = pattern.indexOf('»', index)
		else if (said === '‹') sign.lastIndex = pattern.indexOf('›', index)
		else if (said === '|') {
			choices.push(pattern.slice(start, index))
			start = index + 1
		}
	}
	return [...choices, pattern.slice(start)]
}

const SIGN = /[()[\]{}\\^$.?*+«»‹›]/
/** Plain letters, up to the next sign. The last of them is left if it's one that can be missed out. */
const LETTERS = /[^()[\]{}\\^$.?*+|«»‹›]+(?![?*+{])/y

/** The first word, when it's always the same one and there's more after it. */
const PLAIN_START = /^[a-z]+ (?![?*+{])/

/** The same when it's one of a few: "(?:clean|tidy up) ". Most phrases begin like one of these. */
const A_FEW_STARTS = /^\(\?:([a-z]+(?:[ |][a-z]+)*)\) (?![?*+{])/

/** How words are compared: in small letters, with straight apostrophes. */
export const inSmallLetters = (words: string) => words.replace(/’/g, "'").toLowerCase()

/** One part of a pattern: a few things it could be, or what's in a bracket or a list. */
interface Part {
	said: string[] | { inside: string; isList: boolean }
	canBeMissed: boolean
	/** There could be more of it, or of something else. */
	hasGap: boolean
}

/** What's said at one place in a pattern, and where the next part begins. */
function saidAt(pattern: string, at: number): [Part['said'], next: number] {
	const sign = pattern.charAt(at)
	if (sign === '(') {
		const end = closingOf(pattern, at)
		const inside = pattern.slice(at + 1, end)
		// What has to come before or after isn't part of the words.
		if (/^\?<?[=!]/.test(inside)) return [[''], end + 1]
		return [{ inside: inside.replace(/^\?(?::|<\w+>)/, ''), isList: false }, end + 1]
	}
	if (sign === '«' || sign === '‹') {
		const end = pattern.indexOf(sign === '«' ? '»' : '›', at)
		return [{ inside: pattern.slice(at + 1, end), isList: true }, end + 1]
	}
	if (sign === '[') {
		const inside = pattern.slice(at + 1, pattern.indexOf(']', at))
		const letters = inside.replace('\\s', ' ')
		const isPlain = !/\\|^\^|.-./.test(letters)
		return [isPlain ? [...letters].map(inSmallLetters) : [GAP], at + inside.length + 2]
	}
	if (sign === '\\') {
		const kind = pattern.charAt(at + 1)
		// "\p{L}" is any letter, and all one sign.
		const end = kind === 'p' ? pattern.indexOf('}', at) + 1 : at + 2
		return [[{ b: '', s: ' ' }[kind] ?? GAP], end]
	}
	if (sign === '^' || sign === '$') return [[''], at + 1]
	if (sign === '.') return [[GAP], at + 1]
	LETTERS.lastIndex = at
	const [letters = sign] = LETTERS.exec(pattern) ?? []
	return [[inSmallLetters(letters)], at + letters.length]
}

/** The parts of one choice, in turn. */
function* partsOf(choice: string): Generator<Part> {
	for (let at = 0; at < choice.length; ) {
		const [said, after] = saidAt(choice, at)
		// A list of things can always go on: "a coat and my red shoes".
		const isSeveral = choice.charAt(at) === '«'
		const times = /^(?:[?*+]|\{[^}]*\})/.exec(choice.slice(after, after + 12))?.[0] ?? ''
		at = after + times.length
		// "As few as possible" makes no difference to what it could be.
		if (times && choice.charAt(at) === '?') at++
		yield {
			said,
			canBeMissed: /^(?:[?*]|\{0)/.test(times),
			hasGap: isSeveral || /^[*+{]/.test(times),
		}
	}
}

/** Works something out for each pattern once, as the same ones turn up again and again. */
function once<Answer>(find: (pattern: string) => Answer): (pattern: string) => Answer {
	const found = new Map<string, Answer>()
	return (pattern) => {
		const before = found.get(pattern)
		if (before !== undefined) return before
		const answer = find(pattern)
		found.set(pattern, answer)
		return answer
	}
}

/**
 * Writes out everything a pattern could be, in the order the pattern would try them: "cats?" is
 * "cats" and "cat". Each one stops at the first gap.
 */
export const writeOut: (pattern: string) => string[] = once((pattern) =>
	choicesIn(pattern).flatMap((choice) => writeUntil(choice, writeOut, () => false)),
)

const firstWords: (pattern: string) => string[] = once((pattern) => [
	...new Set(choicesIn(pattern).flatMap(writeFirstWord)),
])
/** The same for one choice, but only as far as the end of the first word. */
export const writeFirstWord = (choice: string): string[] => {
	const [start = ''] = PLAIN_START.exec(choice) ?? []
	if (start) return [start]
	const [, few] = A_FEW_STARTS.exec(choice) ?? []
	return few ? few.split('|').map((each) => `${each} `) : writeUntil(choice, firstWords, hasMore)
}

function writeUntil(
	choice: string,
	write: (inside: string) => string[],
	isEnough: (said: string) => boolean,
): string[] {
	if (!SIGN.test(choice)) return [inSmallLetters(choice)]
	const isDone = (said: string) => said.endsWith(GAP) || isEnough(said)
	let all = ['']
	for (const { said, canBeMissed, hasGap } of partsOf(choice)) {
		const each = Array.isArray(said) ? said : said.isList ? [GAP] : write(said.inside)
		const next = each.map((words) => (hasGap ? words + GAP : words))
		if (canBeMissed) next.push('')
		all = all.flatMap((start) => (isDone(start) ? [start] : next.map((words) => start + words)))
		if (all.every(isDone)) break
	}
	return all
}

/** Every part of every choice, for looking through again and again. */
const readAll = once((pattern): Part[][] =>
	SIGN.test(pattern)
		? choicesIn(pattern).map((choice) => [...partsOf(choice)])
		: [[{ said: writeOut(pattern), canBeMissed: false, hasGap: false }]],
)

/** Asked about this often, a pattern is worth getting ready, as it's quicker from then on. */
const OFTEN = 200
const timesAsked = new Map<string, number>()

/**
 * Tells whether the plain words of a pattern are in these words, on both sides of any gap. If they
 * aren't, it can't fit, and there's no need to get it ready. That's the slow part, and this isn't.
 */
export function couldBeIn(words: string): (pattern: string) => boolean {
	const plain = inSmallLetters(words).replace(/\s/g, ' ')
	const isIn = (said: string) =>
		said.includes(GAP)
			? said.split(GAP).every((each) => plain.includes(each))
			: plain.includes(said)
	/** What's been said so far, with this part after it, as long as it's in the words. */
	function withNext(before: Set<string>, { said, canBeMissed, hasGap }: Part): Set<string> {
		const all = new Set(canBeMissed ? before : [])
		for (const next of Array.isArray(said) ? said : saidIn(said.inside))
			for (const start of before) {
				const both = start + next
				// What's between two gaps has been found by now, so only the words at each end still matter.
				if (isIn(both)) all.add(hasGap ? `${both}${GAP}`.replace(/….*…/, GAP) : both)
			}
		return all
	}
	const saidIn: (pattern: string) => string[] = once((pattern) =>
		readAll(pattern).flatMap((parts) => {
			let all = new Set([''])
			for (const part of parts) {
				all = withNext(all, part)
				if (!all.size) break
			}
			return [...all]
		}),
	)
	return (pattern) => {
		const times = (timesAsked.get(pattern) ?? 0) + 1
		timesAsked.set(pattern, times)
		return times > OFTEN || saidIn(pattern).length > 0
	}
}
