import type { Calibration } from './calibration'
import { describeDue, shortMinutes } from './dates'
import { listGoals } from './journal'
import type { Goal, NudgeState } from './types'

/**
 * Focus Cards (ADR 9): a few goals to choose from, never a ranked backlog. They run from a tiny
 * quick win to the frog (the important thing most likely being avoided), with steps in between.
 * Anything urgent or important is always there, even if that makes five. Every card says why
 * it's there, in plain words.
 */

export type NudgeKind = 'quick' | 'step' | 'urgent' | 'important' | 'frog'

export interface Nudge {
	goalId: string
	kind: NudgeKind
	label: string
	reason: string
}

const DAY = 24 * 60 * 60 * 1000

/** Three cards normally; anything urgent or important can push it up to five. */
const USUAL = 3
const MOST = 5

/** Due within this long counts as close to failing. */
const URGENT_WITHIN = DAY

const LABELS: Record<NudgeKind, string> = {
	quick: 'Quick win',
	step: 'Next step',
	urgent: 'Due soon',
	important: 'Matters',
	frog: 'The frog',
}

const minutes = (g: Goal) => g.smart.minutes ?? 15

const dueIn = (g: Goal, now: Date) =>
	g.smart.dueAt ? Date.parse(g.smart.dueAt) - now.getTime() : Number.POSITIVE_INFINITY

const isUrgent = (g: Goal, now: Date) => dueIn(g, now) <= URGENT_WITHIN

/**
 * Nudge can't yet be told what matters (#25), so it guesses: a second try at something that
 * failed, or something put back more than once, still matters.
 */
const isImportant = (g: Goal) => g.retryOf !== null || g.timesPutBack >= 2

/**
 * How likely something is being avoided: put back, already missed once, been around a while,
 * and bigger things get put off more.
 */
function avoidance(goal: Goal, now: Date): number {
	const ageDays = (now.getTime() - Date.parse(goal.createdAt)) / DAY
	return (
		goal.timesPutBack * 2 +
		(goal.retryOf ? 2 : 0) +
		Math.min(ageDays, 7) / 2 +
		Math.min(minutes(goal), 120) / 30
	)
}

function reasonFor(kind: NudgeKind, goal: Goal, state: NudgeState, ctx: ReasonContext): string {
	const due = goal.smart.dueAt ? describeDue(goal.smart.dueAt, ctx.now) : null
	switch (kind) {
		case 'quick':
			return ctx.startingIsHard
				? 'Starting is the hard part, so start tiny.'
				: 'Something tiny to get things moving.'
		case 'step': {
			const parent = goal.parentId ? state.goals[goal.parentId] : undefined
			return parent
				? `A step towards “${parent.title}”.`
				: 'A middle-sized step for when you’re ready.'
		}
		case 'urgent':
			return `Due ${due ?? 'soon'}, so it’s close to failing.`
		case 'important':
			return goal.retryOf
				? 'A second go at something that didn’t happen. You know more about it now.'
				: `Put back ${goal.timesPutBack} times, so it still matters.`
		case 'frog':
			return goal.timesPutBack > 0 || goal.retryOf
				? 'The one most likely being put off. Doing it first lightens everything else.'
				: 'The biggest thing here. Doing it first lightens everything else.'
	}
}

interface ReasonContext {
	now: Date
	startingIsHard: boolean
}

/** Why a card is there when it's both its own kind and urgent or important. */
function withExtra(reason: string, goal: Goal, now: Date): string {
	if (isUrgent(goal, now) && goal.smart.dueAt)
		return `${reason} Due ${describeDue(goal.smart.dueAt, now)}.`
	return reason
}

export function curateNudges(state: NudgeState, calibration: Calibration, now: Date): Nudge[] {
	const ready = listGoals(state, (g) => g.status === 'ready')
	if (!ready.length) return []

	const ctx: ReasonContext = {
		now,
		startingIsHard: (calibration.neverStartedShare ?? 0) >= 0.5 && calibration.results >= 5,
	}
	const picked = new Map<string, NudgeKind>()
	const rest = () => ready.filter((g) => !picked.has(g.id))

	// The quick win: the smallest thing that's ready.
	const quick = [...ready].sort((a, b) => minutes(a) - minutes(b))[0]
	if (quick) picked.set(quick.id, 'quick')

	// The frog: of the rest, the thing most likely being avoided.
	const frog = rest().sort((a, b) => avoidance(b, now) - avoidance(a, now))[0]
	if (frog) picked.set(frog.id, 'frog')

	// Anything urgent or important is always shown, the most pressing first, up to five cards.
	const pressing = rest()
		.filter((g) => isUrgent(g, now) || isImportant(g))
		.sort((a, b) => dueIn(a, now) - dueIn(b, now))
	for (const g of pressing) {
		if (picked.size >= MOST) break
		picked.set(g.id, isUrgent(g, now) ? 'urgent' : 'important')
	}

	// Steps in between, to make at least three: steps of bigger goals first, then the smallest.
	const between = rest().sort(
		(a, b) => Number(!a.parentId) - Number(!b.parentId) || minutes(a) - minutes(b),
	)
	for (const g of between) {
		if (picked.size >= USUAL) break
		picked.set(g.id, 'step')
	}

	// Shown from the quick win, through the steps, to the frog.
	const rank = (kind: NudgeKind) => (kind === 'quick' ? 0 : kind === 'frog' ? 2 : 1)
	return [...picked]
		.map(([id, kind]) => ({ goal: state.goals[id] as Goal, kind }))
		.sort((a, b) => rank(a.kind) - rank(b.kind) || minutes(a.goal) - minutes(b.goal))
		.map(({ goal, kind }) => {
			const base = reasonFor(kind, goal, state, ctx)
			return {
				goalId: goal.id,
				kind,
				label: LABELS[kind],
				reason: kind === 'quick' || kind === 'frog' ? withExtra(base, goal, now) : base,
			}
		})
}

/** What a focus card shows at a glance, each as a short plain phrase. */
export interface CardDetails {
	/** When it fails if not done. */
	urgency: string
	/** True when it fails within a day, so the card can show that more strongly. */
	soon: boolean
	/** How much it matters. */
	impact: string
	/** Whether other things are waiting on it. */
	waiting: string
	/** Its size, like "15 min". */
	size: string
}

/**
 * Until Nudge can be told what matters (#25) or what waits on what (#26), it guesses: a second
 * try or something put back twice matters a lot, and a step's bigger goal is waiting on it.
 */
export function cardDetails(goal: Goal, state: NudgeState, now: Date): CardDetails {
	const soon = isUrgent(goal, now)
	const urgency = goal.smart.dueAt
		? `Fails ${describeDue(goal.smart.dueAt, now)} if not done`
		: 'No date yet'
	const parent = goal.parentId ? state.goals[goal.parentId] : undefined
	const impact = isImportant(goal) ? 'A lot' : parent ? 'Part of something bigger' : 'A little'
	const waiting = parent
		? `1 thing is waiting on this: “${parent.title}”`
		: 'Nothing else is waiting on this'
	return { urgency, soon, impact, waiting, size: shortMinutes(minutes(goal)) }
}
