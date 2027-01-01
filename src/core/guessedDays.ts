import type { Calibration } from './calibration'
import { endOfDay } from './dates'
import { isNotForAList } from './distress'
import { guessDue, isDayUnclear } from './guess'
import { isToDo, listGoals } from './journal'
import { isGuess, kindOf, minutesOf } from './kinds'
import type { Goal, NudgeState } from './types'

/**
 * A day that was only Nudge's guess never fails anything (ADR 14). When it goes by, the thing is
 * quietly given a new one, with more room each time. After a few of those, Nudge asks once whether
 * it's still wanted, and leaves the day alone until it hears.
 */

/** Days of room for each new guess. The first is whatever Nudge would guess for something new. */
const ROOM = [0, 3, 7]
/** A day Nudge couldn't read gets long enough, each time, for the person to put it right. */
const ROOM_IF_UNREAD = 7
/** After "Yes, keep it". */
const ROOM_IF_WANTED = 14

const hasGone = ({ smart }: Goal, now: Date) =>
	smart.dueAt !== null && Date.parse(smart.dueAt) <= now.getTime()

/** Only a guess. Before ADR 10 nobody noted which days were, so those count as the person's own. */
export const isGuessedDayGone = (goal: Goal, now: Date) =>
	isToDo(goal) && isGuess(goal, 'dueAt') && hasGone(goal, now)

/** Its guessed days have run out, so the next thing is to ask. */
export const isStillWantedAsked = (goal: Goal, now: Date) =>
	isGuessedDayGone(goal, now) && goal.guessedDaysGone >= ROOM.length

/** The next day to guess, or null when it's time to ask instead. */
export function nextGuessedDay(goal: Goal, now: Date, calibration: Calibration): string | null {
	const days = ROOM[goal.guessedDaysGone]
	if (days === undefined) return null
	if (isDayUnclear(goal, now)) return endOfDay(now, ROOM_IF_UNREAD).toISOString()
	return days ? endOfDay(now, days).toISOString() : guessDue(minutesOf(goal), now, calibration)
}

export const dayIfWanted = (now: Date) => endOfDay(now, ROOM_IF_WANTED).toISOString()

/** The one to ask about, if any: whichever has waited longest. */
export const toAskIfWanted = (state: NudgeState, now: Date): Goal | undefined =>
	listGoals(
		state,
		(goal) =>
			isStillWantedAsked(goal, now) &&
			goal.id !== state.agreedId &&
			kindOf(goal) === 'task' &&
			!isNotForAList(goal, state),
	).sort((a, b) => Date.parse(a.smart.dueAt ?? '') - Date.parse(b.smart.dueAt ?? ''))[0]
