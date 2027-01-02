import { describeDue, describeMinutes } from './dates'
import type { Seen } from './decide'
import { isNotForAList } from './distress'
import { isDayUnclear } from './guess'
import { isOpen, listGoals, openSteps } from './journal'
import { isGuess, KIND_NAMES, kindOf, partOf, type Typed } from './kinds'
import { ANY_TASK } from './smallTasks'
import { needsCare } from './theirThings'
import type { Goal, NudgeState, Part } from './types'

/**
 * Going through what Nudge understood, one thing at a time. Everything is on the list with its
 * guesses before this starts, so it can stop at any point.
 */

/**
 * Whether the person has yet to say if Nudge got it right. A yes always covers what kind of thing
 * it is, so that's the sign. Steps go along with what they're for.
 */
export const isUnchecked = (goal: Goal) => isOpen(goal) && !goal.parentId && isGuess(goal, 'kind')

export const uncheckedGoals = (state: NudgeState) =>
	listGoals(state, (goal) => isUnchecked(goal) && !isNotForAList(goal, state))

const isUnsure = (goal: Goal, part: Part) => goal.guesses?.[part] === 'unsure'

/** How little Nudge can tell about something. The most doubtful come first. */
function doubt(goal: Goal, now: Date): number {
	if (isDayUnclear(goal, now)) return 4
	if (isUnsure(goal, 'kind')) return 3
	// It can be as clear as any: "Get fit" needs no screen of its own among many.
	if (kindOf(goal) !== 'task') return isUnsure(goal, 'measurable') ? 2 : 0
	return isUnsure(goal, 'minutes') ? 1 : 0
}

/** Up to this many things each get a screen, as that's no chore. */
const FEW = 3
/** However long the list is, no more than this many get a screen of their own. */
const MOST_ALONE = 5

/**
 * Which things go on which screen. With a few, each has its own. With more, only those Nudge is
 * least sure of do, and the rest share one last screen: one yes for them all.
 */
export function planChecks(goals: readonly Goal[], now: Date): string[][] {
	const byDoubt = [...goals].sort((a, b) => doubt(b, now) - doubt(a, now))
	const alone =
		goals.length <= FEW
			? byDoubt
			: byDoubt.filter((goal) => doubt(goal, now) > 0).slice(0, MOST_ALONE)
	const together = goals.filter((goal) => !alone.includes(goal)).map(({ id }) => id)
	return [...alone.map(({ id }) => [id]), ...(together.length ? [together] : [])]
}

export interface Line {
	label: string
	words: string
	/** It reads clearly without its label, which is then only for screen readers. */
	isClear?: true
}

/** How much of something was on the screen: a row in a list, its card, or all of it. */
export type View = 'row' | 'card' | 'all'

export interface ToCheck {
	goalId: string
	name: string
	/** Said once, for the whole of it. */
	isUnsure: boolean
	/** What's on the card. A line that's the doubtful part is worded as a guess. */
	lines: Line[]
	/** One tap away. */
	more: Line[]
	/** How long it takes, or how long its first step does. */
	minutes: string
	/** The day, if they gave one, so that one Nudge misread can be spotted in a list. */
	day: string | null
	/** What they're saying yes to. Never the day, unless they gave it: a guessed one stays a guess. */
	seen: (view: View) => { goalId: string; seen: Seen }[]
}

const SIGN = { task: 'Done when', job: 'Done when', goal: 'You’ll know you’re there when' }

const seenIn = (goal: Goal, parts: readonly Typed[]): Seen =>
	Object.fromEntries(parts.map((part) => [part, partOf(goal, part)]))

/** As it reads after a label: "Start: ring the garage". "I" and names in capitals stay. */
const inLine = (words: string) =>
	/^[A-Z][a-z]/.test(words) ? words.charAt(0).toLowerCase() + words.slice(1) : words

/** What the person wrote stays as they wrote it. */
const asWritten = (words: string, isNudges: boolean) => (isNudges ? inLine(words) : words)

/** On a line of its own. */
const asLine = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

const asGuess = (words: string) => `maybe ${inLine(words)}?`

/** One thing in plain words, with what Nudge isn't sure of worded as a question. */
export function toCheck(goal: Goal, state: NudgeState, now: Date): ToCheck {
	const kind = kindOf(goal)
	const step = kind === 'task' ? undefined : openSteps(state.goals, goal.id)[0]
	const { measurable, relevant, dueAt } = goal.smart
	const line = (label: string, words: string, part: Part, isDoubt = false): Line => ({
		label,
		words: isDoubt ? asGuess(words) : asWritten(words, isGuess(goal, part)),
	})

	const first = step ?? goal
	const start = first.smart.specific
	const { minutes } = first.smart
	const isKindUnsure = isUnsure(goal, 'kind')
	const isSizeUnsure = kind === 'task' && isUnsure(goal, 'minutes')
	const isSignUnsure = isUnsure(goal, 'measurable')
	const isTheirDay = dueAt !== null && !isGuess(goal, 'dueAt')
	const isStart = start !== null && start !== goal.title
	const size = minutes ? `${describeMinutes(minutes)}${step ? ' to begin' : ''}` : ''
	// "There's nothing left to do on it" is no way to speak of Mum's clothes, or the photos of two people.
	const isSignLeftOut = measurable === ANY_TASK.doneWhen && needsCare(goal.title)
	const hasSign = measurable && !isSignLeftOut
	const sign = hasSign ? [line(SIGN[kind], measurable, 'measurable', isSignUnsure)] : []

	// What they gave is never put to them as a question.
	const isStartUnsure =
		isStart && isGuess(first, 'specific') && (isKindUnsure || isUnsure(first, 'specific'))

	const lines: Line[] = []
	// What kind of thing it is shows in how it starts, so that's the line for a doubt about it.
	if (isStart) {
		lines.push({ label: 'Start', words: isStartUnsure ? asGuess(start) : inLine(start) })
	}
	if (size) {
		const isDoubt = isSizeUnsure || (isKindUnsure && !isStartUnsure && isGuess(first, 'minutes'))
		lines.push({ label: 'Takes', words: asLine(isDoubt ? asGuess(size) : size), isClear: true })
	}
	if (dueAt) {
		const day = describeDue(dueAt, now)
		if (isTheirDay) lines.push({ label: 'By', words: day })
		else if (kind !== 'task')
			lines.push({ label: 'Look again', words: `Maybe ${day}`, isClear: true })
		else
			lines.push({ label: 'By', words: isDayUnclear(goal, now) ? `maybe ${day}?` : `maybe ${day}` })
	}
	// With the kind in doubt as well, that's the one to say. The rest follows from it.
	const isSignShown = hasSign && isSignUnsure && !isKindUnsure
	if (isSignShown) lines.push(...sign)

	const more: Line[] = [{ label: 'What kind of thing', words: inLine(KIND_NAMES[kind]) }]
	if (goal.pace) more.push({ label: 'How often', words: goal.pace })
	if (!isSignShown) more.push(...sign)
	if (relevant) more.push(line('Why it matters', relevant, 'relevant'))

	return {
		goalId: goal.id,
		name: goal.title,
		isUnsure: isDayUnclear(goal, now) || isKindUnsure || isSizeUnsure || isSignUnsure,
		lines,
		more,
		minutes: size,
		day: dueAt && isTheirDay ? describeDue(dueAt, now) : null,
		seen: (view) => {
			const begin = view === 'row' ? (['minutes'] as const) : (['specific', 'minutes'] as const)
			const own = seenIn(goal, [
				'title',
				'kind',
				...(step ? [] : begin),
				...(view !== 'row' && isSignShown ? (['measurable'] as const) : []),
				...(view === 'all'
					? (['pace', ...(isSignLeftOut ? [] : ['measurable' as const]), 'relevant'] as const)
					: []),
			])
			const ofStep = step ? [{ goalId: step.id, seen: seenIn(step, begin) }] : []
			return [{ goalId: goal.id, seen: own }, ...ofStep]
		},
	}
}

/** The same thing now, if it became another kind of thing since. */
export function asItIsNow(goalId: string, { goals }: NudgeState): Goal | undefined {
	const goal = goals[goalId]
	return goal?.replacedBy ? asItIsNow(goal.replacedBy, { goals } as NudgeState) : goal
}

/**
 * What each goal was called before it became another kind of thing, which makes it a new goal. A row
 * that goes by that stays as it is, with its form open and what's typed in it.
 */
export function firstIds({ goals }: NudgeState) {
	const before = new Map(Object.values(goals).map(({ id, replacedBy }) => [replacedBy, id]))
	const firstId = (id: string): string => {
		const was = before.get(id)
		return was ? firstId(was) : id
	}
	return firstId
}
