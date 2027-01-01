import { type Change, type DecideContext, decide } from './decide'
import { distressIn } from './distress'
import { changeIn, type Form } from './goalForm'
import { apply } from './journal'
import type { Goal, NudgeState } from './types'

/** With a name that gets this far, the person has said that it's nothing worrying (ADR 11). */
export const asMeant = (change: Change): Change =>
	change.title && distressIn(change.title) ? { ...change, isOrdinary: true } : change

/** Everything typed in a change that could be worrying. */
export const wordsIn = ({ title, pace, patch }: Change) => [
	title,
	pace,
	patch.specific,
	patch.measurable,
	patch.relevant,
]

export interface Typed {
	goal: Goal
	form: Form
}

/**
 * What something would be with what's typed about it, and about its first step, before any of that
 * is saved. What can't be saved is left as it was. Words that aren't for a list change nothing.
 */
export function asTyped(
	goal: Goal,
	typed: readonly Typed[],
	state: NudgeState,
	ctx: DecideContext,
	isForAList: (words: (string | undefined)[]) => boolean,
): { goal: Goal; state: NudgeState } {
	let is = { goal, state }
	const changes = typed.map(({ goal, form }) => ({ goal, change: changeIn(goal, form).change }))
	if (!isForAList(changes.flatMap(({ change }) => wordsIn(change)))) return is
	for (const { goal: about, change } of changes) {
		// A day that has been is the one thing that only shows on saving.
		const { dueAt: _, ...otherParts } = change.patch
		for (const each of [change, { ...change, patch: otherParts }]) {
			const decision = decide(is.state, { type: 'edit', goalId: about.id, ...asMeant(each) }, ctx)
			if (!decision.ok) continue
			let after = is.state
			for (const event of decision.events) {
				const result = apply(after, event)
				if (result.ok) after = result.state
			}
			const id = after.goals[goal.id]?.replacedBy ?? goal.id
			is = { goal: after.goals[id] ?? goal, state: after }
			break
		}
	}
	return is
}
