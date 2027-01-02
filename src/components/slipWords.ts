import { ALL_BACK, ALL_GONE, kindWords } from '@/core/afterFailing'
import type { NudgeState } from '@/core/types'
import type { Slip } from '@/lib/useUndo'

/** What happened, beside its undo. */
export function slipWords({ goalId, name, what, isSeveral }: Slip, state?: NudgeState): string {
	const goal = state?.goals[goalId]
	if (state && what === 'failed' && goal?.reflection) {
		if (isSeveral) return goal.reflection.next === 'let-go' ? ALL_GONE : ALL_BACK
		return kindWords(goal, goal.reflection, state)
	}
	return {
		done: `${name} is done.`,
		failed: `${name} is down as failed.`,
		removed: `${name} is off your list.`,
		becameATask: `${name} is a quick task now, so its steps have gone.`,
	}[what]
}
