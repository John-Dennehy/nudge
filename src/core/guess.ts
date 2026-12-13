import type { Calibration } from './calibration'
import { describeDue, endOfDay, shortMinutes } from './dates'
import { templateFor } from './templates'
import type { Goal, Smart } from './types'
import type { Draft } from './untangle'

/**
 * Nudge never asks: it fills in every part of a goal with its best guess, and the person can
 * change any part later (ADR 9). Guesses from the brain dump or the AI win; these defaults only
 * fill the gaps.
 */

/** Small things are due today, unless the day is nearly over. */
const LATE_HOUR = 20

/** A due date for a goal with none: today for small things, tomorrow otherwise. */
export function guessDue(minutes: number, now: Date, calibration: Calibration): string {
	if (minutes <= 15 && now.getHours() < LATE_HOUR) return endOfDay(now).toISOString()
	return endOfDay(now, Math.max(1, 1 + calibration.dueShiftDays)).toISOString()
}

/** Why it might matter, when the dump didn't say. "Someone's counting on it" is too big a guess. */
export function guessWhy(draft: Pick<Draft, 'kind'>): string {
	if (draft.kind === 'other') return "It'll take a weight off my mind"
	return templateFor(draft.kind).whyOptions[0] ?? "It'll take a weight off my mind"
}

/** All five parts of a small goal, guessed where the draft left gaps. */
export function guessSmart(draft: Draft, now: Date, calibration: Calibration): Smart {
	const template = templateFor(draft.kind)
	const minutes = draft.minutes
	return {
		specific: draft.specific ?? template.starters(draft.title)[0]?.title ?? draft.title,
		measurable: draft.measurable ?? template.doneWhen(draft.title) ?? "It's done",
		minutes,
		relevant: draft.relevant ?? guessWhy(draft),
		dueAt: draft.dueAt ?? guessDue(minutes, now, calibration),
	}
}

/** A goal as one short plain sentence: "Reply to the email from the landlord · 10 min · today". */
export function goalLine(goal: Pick<Goal, 'title' | 'smart'>, now: Date): string {
	return [
		goal.title,
		goal.smart.minutes ? shortMinutes(goal.smart.minutes) : null,
		goal.smart.dueAt ? describeDue(goal.smart.dueAt, now) : null,
	]
		.filter(Boolean)
		.join(' · ')
}
