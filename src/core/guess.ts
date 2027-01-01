import type { Calibration } from './calibration'
import { describeDue, describeMinutes, endOfDay, shortMinutes } from './dates'
import { dayInName, hasUnreadDay } from './ideas'
import { isGuess, KIND_NAMES, kindOf } from './kinds'
import { ideasFor } from './playbooks'
import { ANY_TASK, knownTask } from './smallTasks'
import type { Goal, GoalKind, Guesses, Part, Smart } from './types'
import type { Draft } from './untangle'

/**
 * Nudge never asks: it fills in every part of a goal with its best guess, and the person can
 * change any part later (ADR 9). What the person said always wins, then the AI's guesses, then
 * these. Every guess is marked as one, and "unsure" if it would do for anything.
 */

/** Small things are due today, unless the day is nearly over. */
const LATE_HOUR = 20
/** Up to this many minutes, it could still be done today. */
const SMALL_ENOUGH_FOR_TODAY = 15
/** How long until Nudge asks whether a long-term goal is still wanted. */
const DAYS_TO_LOOK_AGAIN = 28
/** A bigger job with no date gets about this long. */
const DAYS_FOR_A_JOB = 14
/** A whole bigger job. Nudge can't really tell, so it's always marked unsure. */
const MINUTES_FOR_A_JOB = 120
const SHORTEST = 2
/** With a day Nudge can't read, this is enough room for the person to see it and put it right. */
const DAYS_IF_UNREAD = 7

/** A due date for a small goal with none: today if it's short, tomorrow otherwise. */
export function guessDue(minutes: number, now: Date, calibration: Calibration): string {
	if (minutes <= SMALL_ENOUGH_FOR_TODAY && now.getHours() < LATE_HOUR)
		return endOfDay(now).toISOString()
	return endOfDay(now, Math.max(1, 1 + calibration.dueShiftDays)).toISOString()
}

/** When to look at something bigger again, if the person gave no date. */
export function guessLookAgain(kind: GoalKind, now: Date, calibration: Calibration): string {
	const days = kind === 'goal' ? DAYS_TO_LOOK_AGAIN : DAYS_FOR_A_JOB + calibration.dueShiftDays
	return endOfDay(now, days).toISOString()
}

/** Why it might matter. Nudge can't know, so it only says what's sure: they wrote it down. */
const WHY: Record<GoalKind, string> = {
	task: 'It’s one less thing on my mind',
	job: 'It’s one less thing on my mind',
	goal: 'It’s something I want',
}

/** How much and how often, for a long-term goal. It follows how things have been going. */
const PACE: Record<Calibration['pitch'], string> = {
	smaller: '5 minutes, twice a week',
	steady: '10 minutes, three times a week',
	bigger: '20 minutes, three times a week',
}

export const sizeFor = (minutes: number, { minutesFactor }: Calibration) =>
	Math.max(SHORTEST, Math.round(minutes * minutesFactor))

/** Everything about a goal, with what was guessed. */
export interface Parts {
	smart: Smart
	pace: string | null
	guesses: Guesses
}

type Trust = NonNullable<Guesses[Part]>
type Guess<T> = [value: T, trust: Trust]

/** All the parts of a goal, guessed wherever the draft left gaps. */
export function guessParts(draft: Draft, now: Date, calibration: Calibration): Parts {
	const { title, kind, said, hunches } = draft
	const guesses: Guesses = draft.kindIs === 'theirs' ? {} : { kind: draft.kindIs }
	const fill = <K extends keyof Smart>(
		part: K,
		[value, trust]: Guess<NonNullable<Smart[K]>>,
	): NonNullable<Smart[K]> => {
		const given = said[part]
		if (given != null) return given
		const hunch = hunches[part]
		guesses[part] = hunch == null ? trust : 'fair'
		return hunch ?? value
	}

	if (kind !== 'task') {
		const { sign, areAboutThis } = ideasFor(title, kind)
		const smart: Smart = {
			specific: title,
			measurable: fill('measurable', [sign, areAboutThis ? 'fair' : 'unsure']),
			minutes: kind === 'job' ? fill('minutes', [MINUTES_FOR_A_JOB, 'unsure']) : null,
			relevant: fill('relevant', [WHY[kind], 'unsure']),
			dueAt: fill('dueAt', [guessLookAgain(kind, now, calibration), 'unsure']),
		}
		if (kind === 'job') return { smart, pace: null, guesses }
		return { smart, pace: PACE[calibration.pitch], guesses: { ...guesses, pace: 'unsure' } }
	}

	const known = knownTask(title)
	const { minutes: usual, startWith, isOneGo, doneWhen: looksDone } = known ?? ANY_TASK
	const isSignKnown = known !== null && looksDone !== null
	const trust: Trust = known ? 'fair' : 'unsure'
	// "Spend an hour on the garden" is over when the hour is.
	const isTimed = said.minutes && !isOneGo
	const doneWhen = isTimed
		? `I’ve spent ${describeMinutes(said.minutes ?? 0)} on it`
		: (looksDone ?? ANY_TASK.doneWhen)
	const minutes = said.minutes ?? sizeFor(hunches.minutes ?? usual, calibration)
	if (!said.minutes) guesses.minutes = hunches.minutes || known?.isSized ? 'fair' : 'unsure'
	return {
		smart: {
			// With nothing better, the name is what to do, in their own words.
			specific:
				startWith || hunches.specific || said.specific
					? fill('specific', [startWith ?? title, trust])
					: title,
			measurable: fill('measurable', [doneWhen, isTimed || isSignKnown ? 'fair' : 'unsure']),
			minutes,
			relevant: fill('relevant', [WHY.task, 'unsure']),
			dueAt: fill('dueAt', [
				dayInName(title, now)?.toISOString() ??
					(hasUnreadDay(title, now)
						? endOfDay(now, DAYS_IF_UNREAD).toISOString()
						: guessDue(minutes, now, calibration)),
				'unsure',
			]),
		},
		pace: null,
		guesses,
	}
}

/** They gave a day, but Nudge couldn't read it, so it mustn't look as if the guess is theirs. */
export const isDayUnclear = (goal: Pick<Goal, 'title' | 'smart' | 'guesses'>, now: Date) =>
	isGuess(goal, 'dueAt') && hasUnreadDay(goal.title, now)

/** "by Friday", or "maybe today" when the day is only Nudge's guess. */
export function describeWhen(
	goal: Pick<Goal, 'title' | 'smart' | 'guesses'>,
	now: Date,
): string | null {
	const { dueAt } = goal.smart
	if (!dueAt) return null
	// A guess that has gone by says nothing, until there's a new one.
	if (isGuess(goal, 'dueAt') && Date.parse(dueAt) <= now.getTime()) return null
	const day = describeDue(dueAt, now)
	if (isDayUnclear(goal, now)) return 'day not clear'
	return isGuess(goal, 'dueAt') ? `maybe ${day}` : day
}

/** Whether the day to look at something bigger again has come. It never fails by itself. */
export const isTimeToLookAgain = ({ smart }: Pick<Goal, 'smart'>, now: Date) =>
	smart.dueAt !== null && Date.parse(smart.dueAt) <= now.getTime()

/** Where something bigger has got to: "A long-term goal. 3 steps done." */
export function whereItStands(goal: Goal, now: Date): string {
	const steps = goal.stepsDone.length
	const { dueAt } = goal.smart
	const isOnlyAGuess = dueAt && isGuess(goal, 'dueAt') && !isTimeToLookAgain(goal, now)
	const day = isOnlyAGuess ? describeDue(dueAt, now) : ''
	return [
		`${KIND_NAMES[kindOf(goal)]}.`,
		steps ? `${steps} ${steps === 1 ? 'step' : 'steps'} done.` : '',
		day ? `Nudge will ask if you still want it ${/^to/.test(day) ? '' : 'on '}${day}.` : '',
	]
		.filter(Boolean)
		.join(' ')
}

/** A goal as one short plain sentence: "Reply to the email from the landlord · 10 min · today". */
export function goalLine(goal: Goal, now: Date): string {
	const isTask = kindOf(goal) === 'task'
	return [
		goal.title,
		isTask && goal.smart.minutes ? shortMinutes(goal.smart.minutes) : null,
		// Something bigger has a line of its own for a guessed day, or one that has been.
		isTask || !(isGuess(goal, 'dueAt') || isTimeToLookAgain(goal, now))
			? describeWhen(goal, now)
			: null,
	]
		.filter(Boolean)
		.join(' · ')
}
