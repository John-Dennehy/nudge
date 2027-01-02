import { isGuess } from './kinds'
import type { Goal } from './types'

/** Due within this long counts as close to failing. */
const URGENT_WITHIN = 24 * 60 * 60 * 1000

export const dueIn = (g: Goal, now: Date) =>
	g.smart.dueAt ? Date.parse(g.smart.dueAt) - now.getTime() : Number.POSITIVE_INFINITY

/** A day the person gave, and not one that Nudge guessed. */
export const hasRealDay = (g: Goal) => g.smart.dueAt !== null && !isGuess(g, 'dueAt')

/** Only a day the person gave can be urgent. One Nudge guessed would crowd out what matters. */
export const isUrgent = (g: Goal, now: Date) => hasRealDay(g) && dueIn(g, now) <= URGENT_WITHIN
