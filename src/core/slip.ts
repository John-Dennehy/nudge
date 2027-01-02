import { kindOf } from './kinds'
import type { NudgeState } from './types'

/** Long enough to notice a slip. An undo from days ago would only be a puzzle (ADR 13). */
const UNDO_MS = 60 * 60_000

/** Whether something done `at` can still be undone. Not if the clock has been put back since, either. */
export const canStillUndo = (at: number, now: number) => Math.abs(now - at) < UNDO_MS

/** How something left the list, when that can be undone: see undo.ts. */
export type GoneWith = 'done' | 'failed' | 'removed' | 'becameATask'

/**
 * What happened to it, or null if it's nothing to undo. Changing a bigger thing into a quick task
 * takes its open steps with it, so that counts. Any other change of kind can be changed straight back.
 */
export function goneWith(
	goalId: string,
	{ goals }: NudgeState,
	before: NudgeState | null = null,
): GoneWith | null {
	const goal = goals[goalId]
	if (!goal || goal.isUndone) return null
	const now = goal.replacedBy ? goals[goal.replacedBy] : undefined
	if (now) {
		const was = before?.goals[goalId]
		if (was && was.status !== 'split') return null
		return kindOf(now) === 'task' ? 'becameATask' : null
	}
	switch (goal.status) {
		case 'succeeded':
			return 'done'
		case 'failed':
			return 'failed'
		case 'removed':
			return 'removed'
		default:
			return null
	}
}
