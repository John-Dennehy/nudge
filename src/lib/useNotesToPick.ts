import { useMemo, useState } from 'react'
import type { Calibration } from '@/core/calibration'
import { curateNudges, moreDueSoon, passOver, readyGoals } from '@/core/nudges'
import type { NudgeState } from '@/core/types'
import { useNoteCount } from './useNoteCount'

/** The goals to offer as notes, as many as the screen has room for, and a way to deal others. */
export function useNotesToPick(state: NudgeState, calibration: Calibration, now: Date) {
	const count = useNoteCount()
	const [passedOver, setPassedOver] = useState<string[]>([])
	const notes = useMemo(
		() =>
			curateNudges(state, calibration, now, { count, passedOver }).map(
				({ goalId, heading, smallPrint }) => ({ id: goalId, heading, smallPrint }),
			),
		[state, calibration, now, count, passedOver],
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
