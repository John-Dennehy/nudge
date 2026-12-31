import { useMemo, useState } from 'react'
import type { Calibration } from '@/core/calibration'
import { curateNudges, minutesFor, moreDueSoon, passOver, readyGoals } from '@/core/nudges'
import type { NudgeState } from '@/core/types'
import { useNoteCount } from './useNoteCount'

/** The goals to offer as notes, as many as the screen has room for, and a way to deal others. */
export function useNotesToPick(state: NudgeState, calibration: Calibration, now: Date) {
	const count = useNoteCount()
	const [passedOver, setPassedOver] = useState<string[]>([])
	const notes = useMemo(
		() =>
			curateNudges(state, calibration, now, { count, passedOver }).flatMap(({ goalId, reason }) => {
				const goal = state.goals[goalId]
				return goal ? [{ id: goalId, title: goal.title, minutes: minutesFor(goal), reason }] : []
			}),
		[state, calibration, now, count, passedOver],
	)
	const ready = readyGoals(state).map((goal) => goal.id)
	const shown = notes.map((note) => note.id)
	const dealAgain = () => {
		setPassedOver(passOver(passedOver, shown, ready))
	}
	return {
		notes,
		moreDue: moreDueSoon(state, shown, now),
		canDealAgain: ready.length > notes.length,
		dealAgain,
	}
}
