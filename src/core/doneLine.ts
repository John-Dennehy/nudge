import { callIt } from './distress'
import { kindOf, parentOf } from './kinds'
import type { Goal, NudgeState } from './types'

/** More than one way to say it, so that it doesn't wear thin. N is how many they've done today. */
const LINES: Record<'one' | 'two' | 'more', string[]> = {
	one: ['And that counts.', 'You started it, and you finished it.', 'That’s one. Nice.'],
	two: ['That’s two. You’re rolling.', 'Two today. Look at you.', 'Two down. Lovely.'],
	more: ['N down. Lovely.', 'N today. Nice going.', 'That’s N today. Not bad at all.'],
}
/** After midnight, or with a count from elsewhere that hasn't come in yet. */
const ALWAYS_TRUE = 'And that counts.'

/** What to say once something's done. Only ever what they did, and never what's next. */
export function doneLine(goal: Goal, state: NudgeState, doneToday: number): string {
	const parent = parentOf(goal, state)
	const steps = parent?.stepsDone.length ?? 0
	if (parent && steps > 0) {
		const name = callIt(parent, state)
		return steps === 1
			? `That’s the first step of ${name}.`
			: `That’s ${steps} steps of ${name} now.`
	}
	if (kindOf(goal) === 'goal') return `You got there: ${callIt(goal, state)}.`
	// Older jobs don't say that's what they are, but they have steps.
	const hadSteps = Object.values(state.goals).some(({ parentId }) => parentId === goal.id)
	if (kindOf(goal) === 'job' || hadSteps) return `All of ${callIt(goal, state)}. The whole thing.`
	if (doneToday < 1) return ALWAYS_TRUE
	const lines = LINES[doneToday === 1 ? 'one' : doneToday === 2 ? 'two' : 'more']
	const turn = [...goal.id].reduce((sum, letter) => sum + letter.charCodeAt(0), 0)
	return (lines[turn % lines.length] as string).replace('N', `${doneToday}`)
}

/** Stopping for now, with a true count. */
export const enoughLine = (doneToday: number): { heading: string; words: string } =>
	doneToday
		? { heading: `${doneToday} done today.`, words: 'Nicely done.' }
		: { heading: 'No rush.', words: 'It’ll all keep until you’re ready.' }

export const allDoneText = (): string[] => [...Object.values(LINES).flat(), ALWAYS_TRUE]
