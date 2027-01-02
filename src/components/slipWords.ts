import { ALL_BACK, ALL_GONE, kindWords } from '@/core/afterFailing'
import { asItIsNow } from '@/core/checking'
import { callIt } from '@/core/distress'
import type { NudgeState } from '@/core/types'
import type { Slip } from '@/lib/useUndo'

/** What happened, beside its undo. */
export function slipWords({ goalId, name, what, isSeveral }: Slip, state?: NudgeState): string {
	const goal = state?.goals[goalId]
	if (state && what === 'failed' && goal?.reflection) {
		if (isSeveral) return goal.reflection.next === 'let-go' ? ALL_GONE : ALL_BACK
		return kindWords(goal, goal.reflection, state)
	}
	// With a new name as well, they never said that it's a quick task: that's only what it is now.
	const now = state && what === 'becameATask' ? asItIsNow(goalId, state) : undefined
	if (state && now && now.title !== goal?.title)
		return `${callIt(now, state)} is one quick thing, so the old steps have gone.`
	return {
		done: `${name} is done.`,
		failed: `${name} is down as failed.`,
		removed: `${name} is off your list.`,
		becameATask: `${name} is a quick task now, so its steps have gone.`,
	}[what]
}
