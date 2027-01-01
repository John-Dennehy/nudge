import type { Calibration } from './calibration'
import { WHATS_LEFT } from './playbooks'
import type { NextStep } from './steps'
import type { CardOption, ClarificationCard, OptionEffect } from './types'

/**
 * Clarification Cards are retired (ADR 9): Nudge guesses every part instead. The one question left
 * is whether a bigger job is finished, as only the person knows.
 */

export interface CardContext {
	now: Date
	newId: () => string
	calibration: Calibration
}

const option = (
	ctx: CardContext,
	label: string,
	effect: OptionEffect,
	hint?: string,
): CardOption => ({
	id: ctx.newId(),
	label,
	effect,
	...(hint ? { hint } : {}),
})

const card = (
	ctx: CardContext,
	about: ClarificationCard['about'],
	question: string,
	options: CardOption[],
): ClarificationCard => ({ id: ctx.newId(), about, question, options })

const THATS_ALL = "That's all of it"
const MORE_TO_DO = 'There’s more to do'

/** Once the last step Nudge knows of is done, only the person can say whether that's all of it. */
export function isThatAllCard(title: string, ctx: CardContext): ClarificationCard {
	return card(ctx, 'next', `Is that all of “${title}”?`, [
		option(ctx, THATS_ALL, { kind: 'complete' }, 'Mark the whole thing as done'),
		option(ctx, MORE_TO_DO, { kind: 'step', title: WHATS_LEFT.title, minutes: WHATS_LEFT.minutes }),
	])
}

/** A question Nudge answers itself, to bring up a next step without asking anything. */
export function chosenStepCard(title: string, step: NextStep, ctx: CardContext): ClarificationCard {
	return card(ctx, 'next', `What's the next small step for “${title}”?`, [
		option(ctx, step.title, { kind: 'step', title: step.title, minutes: step.minutes }),
	])
}

/** Every fixed question, for the plain-English check. */
export const CARD_QUESTIONS = [THATS_ALL, MORE_TO_DO, 'Mark the whole thing as done']
