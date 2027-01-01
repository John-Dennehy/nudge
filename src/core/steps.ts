import type { Calibration } from './calibration'
import { endOfDay } from './dates'
import { sizeFor } from './guess'
import { hearMinutes } from './ideas'
import { isToDo, listGoals, openSteps } from './journal'
import { isGuess, kindOf } from './kinds'
import { doneWhenFor, ideasFor, needsAName } from './playbooks'
import { knownTask } from './smallTasks'
import type { Goal, GoalKind, Guesses, NewGoal, NudgeState } from './types'

/**
 * Bigger jobs and long-term goals move along one small step at a time. Nudge picks each next step,
 * and after a miss it tries another way.
 */

export interface StepContext {
	now: Date
	newId: () => string
	calibration: Calibration
}

/** Something to do next, before it has an id or a date. */
export interface NextStep {
	title: string
	minutes: number
	doneWhen?: string
}

/** What a step belongs to, as it is now or as it's about to be saved. */
export type Bigger = Pick<Goal, 'id' | 'title' | 'smart' | 'guesses'> & { kind: GoalKind }

/** Enough room that a step for a long-term goal never feels like a deadline. */
const DAYS_FOR_A_STEP: Record<GoalKind, number> = { task: 1, job: 1, goal: 3 }

/** For a step in words Nudge doesn't know. */
export const ANY_STEP_DONE = 'There’s something to show for it'

interface StepOptions {
	/** True when the person wrote it, rather than Nudge or the AI. */
	isTheirs?: boolean
	/** How many steps in a row were missed just before this. Each one gives a little more room. */
	missesBefore?: number
	/** How long the person said it takes. */
	theirMinutes?: number
}

/** How the reason for a step begins. */
export const PART_OF = 'Part of “'

/** A step of something bigger, with all its parts filled in. */
export function makeStep(
	parent: Bigger,
	{ title, minutes, doneWhen }: NextStep,
	{ now, newId, calibration }: StepContext,
	{ isTheirs = false, missesBefore = 0, theirMinutes }: StepOptions = {},
): NewGoal {
	const minutesInName = hearMinutes(title)
	const known = knownTask(title)
	const seen = doneWhen ?? doneWhenFor(title) ?? known?.doneWhen
	const days = DAYS_FOR_A_STEP[parent.kind] + Math.max(0, calibration.dueShiftDays) + missesBefore
	const due = endOfDay(now, days).toISOString()
	// Only a day the person gave can hurry a step along.
	const theirDay = isGuess(parent, 'dueAt') ? null : parent.smart.dueAt
	const isHeldToTheirDay = theirDay !== null && theirDay <= due && Date.parse(theirDay) > +now
	const guesses: Guesses = {
		...(isTheirs ? {} : { specific: 'fair' }),
		measurable: seen ? 'fair' : 'unsure',
		...(theirMinutes || (isTheirs && minutesInName)
			? {}
			: { minutes: isTheirs && !seen && !known?.isSized ? 'unsure' : 'fair' }),
		...(isHeldToTheirDay ? {} : { dueAt: 'unsure' }),
	}
	return {
		id: newId(),
		title,
		parentId: parent.id,
		kind: 'task',
		smart: {
			specific: title,
			measurable: seen ?? ANY_STEP_DONE,
			minutes: theirMinutes ?? minutesInName ?? sizeFor(minutes, calibration),
			relevant: `${PART_OF}${parent.title}”`,
			dueAt: isHeldToTheirDay ? theirDay : due,
		},
		guesses,
		card: null,
	}
}

/** Two notes mustn't look the same. Steps shown under the name of what they're for never do. */
const isTaken = ({ title }: NextStep, taken: ReadonlySet<string>) =>
	taken.has(title) && !needsAName(title)

/** The very first step of something new. */
export function firstStep(title: string, kind: GoalKind, taken: ReadonlySet<string>): NextStep {
	const { steps, again } = ideasFor(title, kind === 'goal' ? 'goal' : 'job')
	const choices = [...steps, ...again]
	return (choices.find((step) => !isTaken(step, taken)) ?? choices[0]) as NextStep
}

/** Every step there has been, the latest last. One that was undone never was. */
const stepsOf = (parentId: string, state: NudgeState) =>
	listGoals(state, (goal) => goal.parentId === parentId && !goal.isUndone)

/** How many of the latest steps in a row were missed. */
export function missesInARow(parentId: string, state: NudgeState): number {
	const finished = stepsOf(parentId, state).filter(
		({ status }) => status === 'succeeded' || status === 'failed',
	)
	const sinceLastDone = finished.reverse().findIndex(({ status }) => status === 'succeeded')
	return sinceLastDone < 0 ? finished.length : sinceLastDone
}

/** After this many steps in a row that were never even started, Nudge stops bringing up more. */
const IGNORED_ENOUGH = 2

const LAST_FEW_DAYS = 3 * 24 * 60 * 60 * 1000

/** Whether these are the last few days before a day the person gave. */
export function isNearlyDue(goal: Goal, now: Date, within = LAST_FEW_DAYS): boolean {
	const left = goal.smart.dueAt ? Date.parse(goal.smart.dueAt) - now.getTime() : 0
	return !isGuess(goal, 'dueAt') && left > 0 && left <= within
}

/**
 * Whether Nudge has stopped bringing up steps for something, as the last few were never started.
 * It waits until the day it asks "Still want this?", so that being away isn't a pile of misses.
 * Or until the last few days before a day the person gave, as that's when it matters.
 */
export function isResting(parentId: string, state: NudgeState, now: Date): boolean {
	const parent = state.goals[parentId]
	if (openSteps(state.goals, parentId).length || (parent && isNearlyDue(parent, now))) return false
	const latest = stepsOf(parentId, state)
		.filter(({ status }) => status === 'succeeded' || status === 'failed')
		.slice(-IGNORED_ENOUGH)
	return latest.length === IGNORED_ENOUGH && latest.every(({ cause }) => cause === 'never-started')
}

/** What Nudge could offer next: the AI's own ideas first, then the built-in ones. */
function choicesFor(goal: Goal): { steps: NextStep[]; again: NextStep[] } {
	const ideas = ideasFor(goal.title, kindOf(goal) === 'goal' ? 'goal' : 'job')
	return { steps: [...goal.ideas, ...ideas.steps], again: ideas.again }
}

/** Without any step they've said they don't want to do, as long as that leaves something. */
function stillWanted(steps: NextStep[], goal: Goal, state: NudgeState): NextStep[] {
	const notWanted = new Set(
		stepsOf(goal.id, state)
			.filter(({ reflection }) => reflection?.why === 'not-wanted')
			.map(({ title }) => title),
	)
	const wanted = steps.filter(({ title }) => !notWanted.has(title))
	return wanted.length ? wanted : steps
}

/** Whether a step is one Nudge would offer for this. */
export function suits(stepTitle: string, goal: Goal): boolean {
	const { steps, again } = choicesFor(goal)
	return [...steps, ...again].some(({ title }) => title === stepTitle)
}

/** Steps that need an earlier one to have been done. */
const LEANS_ON = /\bI wrote down\b/

/**
 * What to offer next: one that hasn't been tried, and the smallest of those if the last one didn't
 * work out. Then whichever keeps it going and was tried longest ago. Null when the last step may
 * well have finished the job, which only the person can say.
 */
export function nextStep(goal: Goal, state: NudgeState, didItWork: boolean): NextStep | null {
	const choices = choicesFor(goal)
	// "Do the smallest thing I wrote down" is no use to someone who hasn't written anything down.
	const canDo = ({ title }: NextStep) =>
		didItWork || goal.stepsDone.length > 0 || !LEANS_ON.test(title)
	const steps = choices.steps.filter(canDo)
	const again = choices.again.filter(canDo)
	const tried = stepsOf(goal.id, state).map(({ title }) => title)
	const elsewhere = new Set(listGoals(state, isToDo).map(({ title }) => title))
	const untried = steps.filter((step) => !tried.includes(step.title) && !isTaken(step, elsewhere))
	if (!didItWork) untried.sort((a, b) => a.minutes - b.minutes)
	if (untried[0]) return untried[0]

	const keepsGoing = stillWanted(
		didItWork || again.length > 1 ? again : [...again, ...steps],
		goal,
		state,
	)
	const lastTried = (step: NextStep) => tried.lastIndexOf(step.title)
	const longestAgo = [...keepsGoing].sort((a, b) => lastTried(a) - lastTried(b))
	return longestAgo.find((step) => !isTaken(step, elsewhere)) ?? longestAgo[0] ?? null
}

/**
 * Whether what's been done may be all of it, which only the person can say. Nudge has nothing left to
 * suggest then, or the last step was one they'd done before.
 */
export function mayBeFinished(goal: Goal): boolean {
	if (goal.status !== 'split') return false
	if (goal.card) return true
	const last = goal.stepsDone.at(-1)
	return kindOf(goal) === 'job' && goal.stepsDone.indexOf(last ?? '') !== goal.stepsDone.length - 1
}
