import { describeMinutes } from './dates'
import { kindOf, parentOf } from './kinds'
import { JUST_TWO_MINUTES, wayInto } from './olderSteps'
import { shorten } from './shortName'
import type { Goal, NudgeState } from './types'

/** The most of a name that goes on a note. */
const MOST_ON_A_NOTE = 70

export interface Words {
	/** What it's about, in big letters. */
	heading: string
	/** How to begin, when the heading is the bigger goal. Null when the heading is the thing to do. */
	wayIn: string | null
}

/**
 * A step such as "Give it just two minutes" doesn't say what it's about, so the goal it's for is the
 * heading and the step is the way in. Anything else is named by what it is.
 */
export function wordsFor(goal: Goal, state: NudgeState): Words {
	const parent = parentOf(goal, state)
	const wayIn = parent ? wayInto(goal.title, parent.title) : null
	return parent && wayIn ? { heading: parent.title, wayIn } : { heading: goal.title, wayIn: null }
}

/**
 * The same for several notes side by side. A step whose name another one has too also goes under
 * its goal's name, as two notes that look the same are no choice at all.
 */
export function wordsForEach(goals: readonly Goal[], state: NudgeState): Words[] {
	const alone = goals.map((goal) => wordsFor(goal, state))
	const whole = alone.map((words, i) => {
		const goal = goals[i] as Goal
		const parent = parentOf(goal, state)
		const isShared = alone.some((other, j) => i !== j && other.heading === words.heading)
		// A long-term goal is never something to do now, so it's never the heading.
		const clearer = isShared && parent && !words.wayIn && kindOf(parent) !== 'goal'
		return clearer ? { heading: parent.title, wayIn: goal.title } : words
	})
	const short = whole.map(({ heading }) => shorten(heading, MOST_ON_A_NOTE))
	return whole.map((words, i) => {
		// Cutting two different names short can leave them the same, and then all of each is needed.
		const looksSame = short.some(
			(other, j) => other === short[i] && whole[j]?.heading !== words.heading,
		)
		return { ...words, heading: looksSame ? words.heading : (short[i] as string) }
	})
}

/** The small print for a way in: "5 minutes. Find the paperwork." */
export function wayInLine(wayIn: string, minutes: number, due: string | null): string {
	const line =
		wayIn === JUST_TWO_MINUTES
			? `Just ${minutes === 2 ? 'two minutes' : describeMinutes(minutes)} to get going`
			: `${startWithCapital(describeMinutes(minutes))}. ${wayIn}`
	return `${line}.${due ? ` Due ${due}.` : ''}`
}

export const startWithCapital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)
