import { describeDue, describeMinutes } from './dates'
import type { Seen } from './decide'
import { isNotForAList } from './distress'
import { isDayUnclear } from './guess'
import { listGoals, openSteps } from './journal'
import { isGuess, KIND_NAMES, kindOf, partOf, type Typed } from './kinds'
import type { Goal, NudgeState, Part } from './types'

/**
 * Going through what Nudge understood, one thing at a time. Everything is on the list with its
 * guesses before this starts, so it can stop at any point.
 */

export const isOpen = ({ status }: Goal) => ['ready', 'agreed', 'split'].includes(status)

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
	if (kindOf(goal) !== 'task') return 2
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

export interface PartToCheck {
	label: string
	words: string
	/** Said on the screen, with a dashed outline. Empty when Nudge is fairly sure, or was told. */
	doubt: string
}

export interface ToCheck {
	goalId: string
	name: string
	kind: string
	isKindUnsure: boolean
	/** What's on the card, the least sure first. */
	shown: PartToCheck[]
	/** One tap away. */
	rest: PartToCheck[]
	/** What they're saying yes to, with the rest in view or not. */
	seen: (isRestOpen: boolean) => { goalId: string; seen: Seen }[]
}

const NOT_SURE = 'Not sure about this'

const LABELS = {
	task: { measurable: 'Done when', dueAt: 'By' },
	job: { measurable: 'Done when', dueAt: 'By, or look at it again' },
	goal: { measurable: 'You’ll know you’re there when', dueAt: 'By, or look at it again' },
}

const seenIn = (goal: Goal, parts: readonly Typed[]): Seen =>
	Object.fromEntries(parts.map((part) => [part, partOf(goal, part)]))

/** One thing in plain words, with what Nudge isn't sure of marked. */
export function toCheck(goal: Goal, state: NudgeState, now: Date): ToCheck {
	const kind = kindOf(goal)
	const step = kind === 'task' ? undefined : openSteps(state.goals, goal.id)[0]
	const { specific, minutes, measurable, relevant, dueAt } = goal.smart
	const doubtAbout = (part: Part) => (isUnsure(goal, part) ? NOT_SURE : '')

	const shown: PartToCheck[] = []
	if (step) {
		const size = step.smart.minutes ? `. ${describeMinutes(step.smart.minutes)}` : ''
		const isStepUnsure = isUnsure(step, 'specific') || isUnsure(goal, 'kind')
		shown.push({
			label: 'Start with',
			words: `${step.title}${size}`,
			doubt: isStepUnsure ? NOT_SURE : '',
		})
	}
	if (kind === 'task' && specific && specific !== goal.title)
		shown.push({ label: 'Start with', words: specific, doubt: doubtAbout('specific') })
	if (kind === 'task' && minutes)
		shown.push({ label: 'Takes', words: describeMinutes(minutes), doubt: doubtAbout('minutes') })
	if (goal.pace) shown.push({ label: 'How often', words: goal.pace, doubt: doubtAbout('pace') })
	if (dueAt) {
		const day = describeDue(dueAt, now)
		shown.push({
			label: LABELS[kind].dueAt,
			words: isGuess(goal, 'dueAt') ? `maybe ${day}` : day,
			doubt: isDayUnclear(goal, now) ? 'Nudge couldn’t read the day' : doubtAbout('dueAt'),
		})
	}
	shown.sort((a, b) => Number(Boolean(b.doubt)) - Number(Boolean(a.doubt)))

	const rest: PartToCheck[] = []
	if (measurable)
		rest.push({
			label: LABELS[kind].measurable,
			words: measurable,
			doubt: doubtAbout('measurable'),
		})
	if (relevant)
		rest.push({ label: 'Why it matters', words: relevant, doubt: doubtAbout('relevant') })

	return {
		goalId: goal.id,
		name: goal.title,
		kind: KIND_NAMES[kind],
		isKindUnsure: isUnsure(goal, 'kind'),
		shown,
		rest,
		seen: (isRestOpen) => {
			const size = kind === 'task' ? (['specific', 'minutes'] as const) : (['pace'] as const)
			const more = isRestOpen ? (['measurable', 'relevant'] as const) : []
			const own = {
				goalId: goal.id,
				seen: seenIn(goal, ['title', 'kind', 'dueAt', ...size, ...more]),
			}
			return step
				? [own, { goalId: step.id, seen: seenIn(step, ['title', 'specific', 'minutes']) }]
				: [own]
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
