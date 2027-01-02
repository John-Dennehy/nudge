import { useMemo, useState } from 'react'
import type { Calibration } from '@/core/calibration'
import { curateNudges, moreDueSoon, passOver, readyGoals } from '@/core/nudges'
import type { NudgeEvent, NudgeState } from '@/core/types'
import { useLeanings } from './useLeanings'
import { useNoteCount } from './useNoteCount'

/** The goals to offer as notes, as many as the screen has room for, and a way to deal others. */
export function useNotesToPick(
	state: NudgeState,
	events: readonly NudgeEvent[],
	calibration: Calibration,
	now: Date,
) {
	const count = useNoteCount()
	const leanings = useLeanings(events, state, now)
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
