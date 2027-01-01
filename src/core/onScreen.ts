import { canLookAt } from './afterFailing'
import { isNotForAList } from './distress'
import { mayBeFinished } from './steps'
import type { Goal, NudgeEvent, NudgeState } from './types'

/** From starting something to stopping for now. */
export type DoingScreen = 'doing' | 'done' | 'enough' | 'isThatAll' | 'failed' | 'why'

/** What's being done, unless its name isn't for a list. */
export function doingIn(state: NudgeState): Goal | undefined {
	const goal = state.agreedId ? state.goals[state.agreedId] : undefined
	return goal && !isNotForAList(goal, state) ? goal : undefined
}

/** Something bigger that can be asked about, as its last known step is done. */
export function mayBeAll(goalId: string | null, state: NudgeState): Goal | undefined {
	const goal = goalId ? state.goals[goalId] : undefined
	return goal && mayBeFinished(goal) && !isNotForAList(goal, state) ? goal : undefined
}

/** Whether there's anything to show on that screen. */
export function isThere(screen: DoingScreen, goalId: string | null, state: NudgeState): boolean {
	if (screen === 'enough') return true
	if (screen === 'isThatAll') return mayBeAll(goalId, state) !== undefined
	const goal = goalId ? state.goals[goalId] : undefined
	if (screen === 'done') return goal?.status === 'succeeded'
	if (screen === 'failed' || screen === 'why') return goal !== undefined && canLookAt(goal, state)
	return goalId !== null && doingIn(state)?.id === goalId
}

/** When this was last started, as it can be put back and picked up again. */
export const startedAt = (goalId: string | undefined, events: NudgeEvent[]): string | undefined =>
	events.filter((event) => event.type === 'agreed' && event.goalId === goalId).at(-1)?.at
