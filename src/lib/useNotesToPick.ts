import { useMemo, useState } from 'react'
import type { Calibration } from '@/core/calibration'
import { leaningsFrom } from '@/core/leanings'
import { curateNudges, moreDueSoon, passOver, readyGoals } from '@/core/nudges'
import type { NudgeEvent, NudgeState } from '@/core/types'
import { useNoteCount } from './useNoteCount'

/** How often to look again at what they've picked, as older choices slowly count for less. */
const LOOK_AGAIN_MS = 60 * 60_000

/** The goals to offer as notes, as many as the screen has room for, and a way to deal others. */
export function useNotesToPick(
	state: NudgeState,
	events: readonly NudgeEvent[],
	calibration: Calibration,
	now: Date,
) {
	const count = useNoteCount()
	const hour = Math.floor(now.getTime() / LOOK_AGAIN_MS)
	const leanings = useMemo(
		() => leaningsFrom(events, state, new Date(hour * LOOK_AGAIN_MS)),
		[events, state, hour],
	)
	const [passedOver, setPassedOver] = useState<string[]>([])
	const notes = useMemo(
		() =>
			curateNudges(state, calibration, now, { count, passedOver, leanings }).map(
				({ goalId, heading, smallPrint, dealtPlace }) => ({
					id: goalId,
					heading,
					smallPrint,
					dealtPlace,
				}),
			),
		[state, calibration, now, count, passedOver, leanings],
	)
	const ready = readyGoals(state).map((goal) => goal.id)
	const shown = notes.map((note) => note.id)
	const dealAgain = () => {
		setPassedOver(passOver(passedOver, shown, ready))
	}
	return {
		notes,
		moreDue: moreDueSoon(state, [...shown, ...passedOver], now),
		canDealAgain: ready.length > notes.length,
		dealAgain,
	}
}
