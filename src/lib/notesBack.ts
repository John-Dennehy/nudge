import type { NudgeState } from '@/core/types'
import type { Kept, Undid } from './keptHere'

/**
 * For undos that turned out not to hold. What they'd typed about something goes back with it, unless
 * it's saved there already.
 */
export function withNotesBack(
	all: Kept['lookingBack'],
	lost: readonly Undid[],
	{ goals }: NudgeState,
): Kept['lookingBack'] {
	const back = { ...all }
	for (const { was, now } of lost) {
		const note = back[now]?.reflection.note?.trim()
		delete back[now]
		if (note && !goals[was]?.reflection?.note?.includes(note)) back[was] = { reflection: { note } }
	}
	return back
}
