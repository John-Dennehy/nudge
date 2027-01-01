import type { Goal, GoalKind, NudgeState, Part } from './types'
import { guessKind } from './untangle'

/**
 * A quick task, a bigger job that splits into steps, or a long-term goal (ADR 10). Only tasks are
 * ever offered as something to do.
 */

/** The kinds in plain words, for the person to choose between. */
export const KIND_NAMES: Record<GoalKind, string> = {
	task: 'A quick task',
	job: 'A bigger job, in small steps',
	goal: 'A long-term goal',
}

/** What kind of thing it is. Goals saved before ADR 10 don't say, so how they're kept decides. */
export function kindOf(goal: Pick<Goal, 'kind' | 'title' | 'status' | 'parentId'>): GoalKind {
	if (goal.kind) return goal.kind
	if (goal.status !== 'split') return 'task'
	return guessKind(goal.title).kind === 'goal' ? 'goal' : 'job'
}

/** Whether Nudge guessed this part. Older goals don't say, and are taken as the person's own. */
export const isGuess = (goal: Pick<Goal, 'guesses'>, part: Part) =>
	goal.guesses?.[part] !== undefined

/** Older goals can be without a size, so those are taken as middling. */
export const minutesOf = ({ smart }: Pick<Goal, 'smart'>) => smart.minutes ?? MIDDLING_MINUTES
const MIDDLING_MINUTES = 15

/** The bigger job or goal this is a step of. */
export const parentOf = (goal: Goal, state: NudgeState): Goal | undefined =>
	goal.parentId ? state.goals[goal.parentId] : undefined

/** A part of a goal, or its name. */
export type Typed = Part | 'title'

/** What a goal says for one of its parts. */
export function partOf(goal: Goal, part: Typed): string | number | null {
	if (part === 'title') return goal.title
	if (part === 'kind') return kindOf(goal)
	return part === 'pace' ? goal.pace : goal.smart[part]
}
