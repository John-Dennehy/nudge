import type { Calibration } from './calibration'
import { describeMinutes, endOfDay } from './dates'
import { ideasFor, WHATS_LEFT } from './playbooks'
import { knownTask } from './smallTasks'
import type { NextStep } from './steps'
import type { CardOption, ClarificationCard, Criterion, OptionEffect, Smart } from './types'

/**
 * Clarification Cards are retired (ADR 9): Nudge guesses every part instead. What's left answers
 * questions older goals are still waiting on, and checks whether a bigger job is finished.
 */

export interface CardContext {
	now: Date
	newId: () => string
	calibration: Calibration
}

/** The order Nudge asks in. */
export const ASK_ORDER: Criterion[] = ['specific', 'measurable', 'minutes', 'dueAt', 'relevant']

export function missingParts(smart: Smart): Criterion[] {
	return ASK_ORDER.filter((part) => smart[part] === null)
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

const scaled = (minutes: number, ctx: CardContext) =>
	Math.max(2, Math.round(minutes * ctx.calibration.minutesFactor))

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

function dueOptions(ctx: CardContext): CardOption[] {
	const shift = ctx.calibration.dueShiftDays
	const choices = [
		{ label: 'Today', days: 0 },
		{ label: 'Tomorrow', days: 1 },
		{ label: 'In a few days', days: 3 },
		{ label: 'Within a week', days: 7 },
	]
	return choices.map((c) => {
		const days = Math.max(0, c.days + (c.days === 0 ? 0 : shift))
		return option(ctx, c.label, {
			kind: 'set',
			patch: { dueAt: endOfDay(ctx.now, days).toISOString() },
		})
	})
}

const DONE_OPTIONS = ['The first bit is done', 'It looks better than before']
const WHY_OPTIONS = [
	"Someone's counting on it",
	"It'll take a weight off my mind",
	'It moves something bigger forward',
	"It's good for future me",
]

/** The question for one missing part. */
export function partCard(
	part: Criterion,
	title: string,
	smart: Smart,
	ctx: CardContext,
): ClarificationCard {
	const ideas = ideasFor(title, 'job')
	switch (part) {
		case 'specific':
			return card(
				ctx,
				part,
				"What's the very first thing you'd physically do?",
				ideas.steps.map((s) =>
					option(ctx, s.title, {
						kind: 'set',
						patch: {
							specific: s.title,
							...(smart.minutes === null ? { minutes: scaled(s.minutes, ctx) } : {}),
						},
					}),
				),
			)
		case 'measurable':
			return card(
				ctx,
				part,
				'How will you know it’s done?',
				[...new Set([knownTask(title)?.doneWhen ?? ideas.sign, ...DONE_OPTIONS])].map((text) =>
					option(ctx, text, { kind: 'set', patch: { measurable: text } }),
				),
			)
		case 'minutes': {
			const sizes = [5, 15, 30, 60].map((m) => scaled(m, ctx))
			return card(
				ctx,
				part,
				'Roughly how long will it take?',
				sizes.map((m) =>
					option(ctx, `About ${describeMinutes(m)}`, { kind: 'set', patch: { minutes: m } }),
				),
			)
		}
		case 'dueAt':
			return card(ctx, part, 'When should this be done by?', dueOptions(ctx))
		case 'relevant':
			return card(
				ctx,
				part,
				'Why does this matter to you?',
				WHY_OPTIONS.map((why) => option(ctx, why, { kind: 'set', patch: { relevant: why } })),
			)
	}
}

/** The next question for a goal, or null when all five parts are in place. */
export function nextCard(title: string, smart: Smart, ctx: CardContext): ClarificationCard | null {
	const [part] = missingParts(smart)
	return part ? partCard(part, title, smart, ctx) : null
}

/** Every fixed question, for the plain-English check. */
export const CARD_QUESTIONS = [
	THATS_ALL,
	MORE_TO_DO,
	...DONE_OPTIONS,
	...WHY_OPTIONS,
	'Mark the whole thing as done',
	"What's the very first thing you'd physically do?",
	'How will you know it’s done?',
	'Roughly how long will it take?',
	'When should this be done by?',
	'Why does this matter to you?',
]
