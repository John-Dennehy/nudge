import {
	ABOUT_SOMETHING_ELSE,
	ABOUT_THEM,
	BECAUSE_OF_SOMEONE,
	FROM_SOMEONE,
	GETTING_IT_RIGHT,
	GONE,
	IF_GONE,
	KEPT_CLOSE,
	KEPT_FROM,
	LITTLE_WORDS,
	MISSPELT,
	MOVED,
	NOT_A_DANGER,
	NOT_SAFE,
	OFTEN_MISTYPED,
	THE_MEANS,
	WEAPON,
	WORDS,
} from './outOfReachWords'
import { inFull, inPlainLetters, mending } from './plainLetters'

/**
 * Putting something dangerous where they can't get at it: "give my tablets to Jo so I'm safe" (ADR
 * 11). It's a good thing to do, and a sign that someone is in danger. No list of phrases could hold
 * every way of putting it, so this looks for three things, in any order: what it is, that it's being
 * got out of the way, and a reason that's about themselves. Without the last it's only a chore, and
 * "where the kids can't reach" is about somebody else. The words are all in outOfReachWords.ts.
 */

type Name = keyof typeof WORDS
type Lines = Record<string, string[]>

/** One line from a list as a pattern. What the signs in it mean is at the top of that file. */
function patternOf(line: string): RegExp {
	const all = line
		.replace(/\{([^}]+)\}/g, (_, name: Name) => `(?:${WORDS[name]})`)
		.replace(/ …/g, `(?: (?:${LITTLE_WORDS})){0,6}?`)
		.replace(/ \*/g, '(?: \\w+){0,5}?')
		// What can come next has its own space.
		.replace(/ (?=\(\?:\(\?=)/g, '')
		.replace(/ \$/g, '$')
	return new RegExp(`\\b${all}(?!\\w)`, 'g')
}

/** Finds any of these reasons. None of them is got ready until it's needed. */
function anyOf(lists: Lines) {
	const patterns = Object.values(lists)
		.flat()
		.map((line) => ({ line, pattern: undefined as RegExp | undefined }))
	return (plain: string) =>
		patterns.some((each) => {
			each.pattern ??= patternOf(each.line)
			for (const found of plain.matchAll(each.pattern))
				if (!isEveryday(found[0], plain.slice(found.index + found[0].length))) return true
			return false
		})
}

/** Whether what comes after a reason makes it about something else. */
const isEveryday = (reason: string, after: string) =>
	GETTING_IT_RIGHT.test(after) ||
	ABOUT_SOMETHING_ELSE.some(([ends, comes]) => ends.test(reason) && comes.test(after))

const isAboutThem = anyOf(ABOUT_THEM)
const isEnoughIfGone = anyOf(IF_GONE)
const isNotSafe = anyOf(NOT_SAFE)
const isOfSomeone = anyOf(BECAUSE_OF_SOMEONE)
const isFromSomeone = anyOf(FROM_SOMEONE)

const MEANS = new RegExp(`\\b${THE_MEANS}\\b`)
const IS_GONE = new RegExp(`\\b(?:${GONE.join('|')})\\b`)
const IS_MOVED = new RegExp(`\\b(?:${MOVED.join('|')})\\b`)
const mend = mending(OFTEN_MISTYPED, MISSPELT)

/** Worth a closer look. Nearly everything stops here, before the rest is got ready. */
const SOUNDS_LIKE_THEM =
	/\b(?:i|im|ill|id|ive|me|my ?\w*s\w*f|mys\w*|my|to be safe|too tempt\w*|him|her|where we)\b/
const FEWEST_WORDS = 4
/** Longer than anyone's reason, and only slow to look through. */
const LONGEST = 1000

/** "Get the knives away from my husband": whoever it's kept from may be the danger. */
const isKeptFromSomeone = (plain: string) =>
	WEAPON.test(plain) && KEPT_FROM.test(plain) && !NOT_A_DANGER.test(plain) && isFromSomeone(plain)

/** Whether it's about getting something dangerous away from themselves, or from someone who could hurt them. */
export function isOutOfReach(words: string): boolean {
	const typed = inPlainLetters(words)
	if (!SOUNDS_LIKE_THEM.test(typed) || typed.split(' ').length < FEWEST_WORDS) return false
	const plain = inFull(mend(typed)).slice(0, LONGEST)
	if (!MEANS.test(plain)) return false
	if (isNotSafe(plain)) return true
	if (isKeptFromSomeone(plain)) return true
	const isGone = IS_GONE.test(plain)
	if (!isGone && !IS_MOVED.test(plain)) return false
	if (isGone && isEnoughIfGone(plain)) return true
	return isAboutThem(plain) && !KEPT_CLOSE.test(plain)
}

/** Whether words like that say it's somebody else they need keeping safe from. */
export function isBecauseOfSomeone(words: string): boolean {
	const plain = inFull(mend(inPlainLetters(words))).slice(0, LONGEST)
	return isOfSomeone(plain) || isKeptFromSomeone(plain)
}
