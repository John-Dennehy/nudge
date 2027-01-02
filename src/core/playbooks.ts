import { BIGGER_THAN_THEY_LOOK, JOBS } from './biggerJobs'
import { clearTone } from './clearWords'
import { GOALS } from './longTermGoals'
import { isChangingMedicine } from './medicine'
import { wholePhrases } from './phrases'
import { alone, type Playbook, type Step, step } from './playbook'
import { needsCare } from './theirThings'
import type { GoalKind } from './types'

/**
 * Nudge's own ideas for bigger things: the sign that you've got there, and small first steps you
 * could see someone doing. Used when the AI is off, and when its own ideas run out. They only come
 * from a whole phrase it knows. For anything else there's one modest step that's right for it all.
 */

export const WHATS_LEFT = step('Write down what’s left to do', 5, 'What’s left is written down')

/** When Nudge can't tell what something involves, writing it down is a real first step. */
const ANY_JOB: Omit<Playbook, 'fits'> = {
	kind: 'job',
	sign: 'There’s nothing left to do about it',
	steps: () => [
		step('Jot down what needs doing', 2, 'It’s written down in a few words'),
		step('Do the smallest thing I wrote down', 10, 'It’s crossed out'),
	],
	again: () => [step('Do the next thing I wrote down', 10, 'It’s crossed out'), WHATS_LEFT],
}

const ANY_GOAL: Omit<Playbook, 'fits'> = {
	kind: 'goal',
	sign: 'I can point to one thing that’s different',
	steps: () => [
		alone('Write one line on what would be different', 5, 'One line is written down'),
		alone('Write down one small thing that might help', 5, 'One thing is written down'),
		alone('Try the small thing I wrote down', 10, 'I’ve tried it once'),
	],
	again: () => [
		alone('Write down one more small thing to try', 5, 'One thing is written down'),
		alone('Try the small thing I wrote down', 10, 'I’ve tried it once'),
	],
}

const BOOKS = [...GOALS, ...BIGGER_THAN_THEY_LOOK, ...JOBS]
const bookWithPhrase = wholePhrases(BOOKS)

/** The playbook for the whole of some words, if Nudge knows them. */
function bookFor(title: string): Playbook | undefined {
	const plain = title.trim().replace(/[\s.!?]+$/, '')
	const book = bookWithPhrase(plain)
	// "Tidy the house for the wake": what suits the first half could hurt because of the second.
	return book && clearTone(plain) !== 'gentle' ? book : undefined
}

/**
 * Which sort of bigger thing Nudge knows it as, if any. "Bigger" is for jobs that would otherwise look
 * like one quick thing: "reply to all my emails".
 */
export function knownAs(title: string): 'goal' | 'bigger' | 'job' | null {
	const book = bookFor(title)
	if (!book) return null
	return GOALS.includes(book) ? 'goal' : BIGGER_THAN_THEY_LOOK.includes(book) ? 'bigger' : 'job'
}

export interface Ideas {
	sign: string
	steps: Step[]
	/** Empty when the last step may well finish it. */
	again: Step[]
	/** False when Nudge had nothing that fits, so these would do for anything. */
	areAboutThis: boolean
}

/** What Nudge would suggest for something bigger. */
export function ideasFor(title: string, kind: Exclude<GoalKind, 'task'>): Ideas {
	const known = bookFor(title)
	// What kind of thing it is stays the same. Its steps could hurt: "Delete ten I don't want".
	const book = known && (GOALS.includes(known) || !needsCare(title)) ? known : undefined
	const { sign, steps, again } =
		book ?? (kind === 'goal' && !isChangingMedicine(title) ? ANY_GOAL : ANY_JOB)
	return {
		sign: typeof sign === 'string' ? sign : sign(title),
		steps: steps(title),
		again: again?.(title) ?? [],
		areAboutThis: book !== undefined,
	}
}

/** Titles that bring out every step, with a thing to name and without one. */
const SAMPLES = ['Sort out my taxes', 'Finish the garden website', 'Write my essay', '']
const EVERY_BOOK = [...BOOKS, ANY_JOB, ANY_GOAL]

const everyStep = (title: string) =>
	EVERY_BOOK.flatMap(({ steps, again }) => [...steps(title), ...(again?.(title) ?? [])])

const STEPS = SAMPLES.flatMap(everyStep)
const DONE_WHEN = new Map(STEPS.map(({ title, doneWhen }) => [title, doneWhen]))

/** What you'd see when one of Nudge's own steps is finished. */
export const doneWhenFor = (stepTitle: string): string | null => DONE_WHEN.get(stepTitle) ?? null

const NEEDS_A_NAME = new Set(
	STEPS.filter(({ standsAlone }) => !standsAlone).map(({ title }) => title),
)

/** Whether a step only makes sense under the name of what it's for, such as "Pack one more box". */
export const needsAName = (stepTitle: string) => NEEDS_A_NAME.has(stepTitle)

/** Every piece of text here, for the plain-English check. */
export function allPlaybookText(): string[] {
	return [
		...STEPS.flatMap(({ title, doneWhen }) => [title, doneWhen]),
		...EVERY_BOOK.map(({ sign }) => (typeof sign === 'string' ? sign : sign('Lose two stone'))),
	]
}
