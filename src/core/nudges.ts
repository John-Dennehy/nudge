import type { Calibration } from './calibration'
import { describeDue, shortMinutes } from './dates'
import { listGoals } from './journal'
import type { Goal, NudgeState } from './types'

/**
 * Focus Cards (ADR 9): a few goals to choose from, never a ranked backlog. They run from a tiny
 * quick win to the frog (the important thing most likely being avoided), with steps in between.
 * Anything urgent or important takes the places in between first. Every card says why it's there,
 * in a few kind words.
 */

export type NudgeKind = 'quick' | 'step' | 'urgent' | 'important' | 'frog'

export interface Nudge {
	goalId: string
	kind: NudgeKind
	label: string
	reason: string
}

const DAY = 24 * 60 * 60 * 1000

/** As many as a wide screen has room for. */
const MOST = 5
/** A bigger goal with a longer name than this would make the reason too long to take in. */
const SHORT_TITLE = 40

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

/** One short, kind line. It never orders, nags or guilts. */
function reasonFor(kind: NudgeKind, goal: Goal, state: NudgeState, ctx: ReasonContext): string {
	const size = minutes(goal)
	const due =
		isUrgent(goal, ctx.now) && goal.smart.dueAt ? describeDue(goal.smart.dueAt, ctx.now) : null
	switch (kind) {
		case 'quick':
			if (due) return size <= 5 ? `A tiny one, due ${due}.` : `Due ${due}.`
			if (ctx.startingIsHard) return 'Any start is a good start.'
			if (size <= 5) return 'A tiny one to get going.'
			return size <= 15 ? 'A little one to get going.' : 'Any start is a good start.'
		case 'step': {
			const parent = goal.parentId ? state.goals[goal.parentId] : undefined
			if (parent) {
				return parent.title.length <= SHORT_TITLE
					? `A step towards “${parent.title}”.`
					: 'A step towards something bigger.'
			}
			if (size <= 5) return 'Over before you know it.'
			return size <= 15 ? 'Not too big, not too small.' : 'For when you’ve a bit more in you.'
		}
		case 'urgent':
			return `Due ${due ?? 'soon'}.`
		case 'important':
			return goal.retryOf ? 'A second go. You know more now.' : 'You’ve come back to this one.'
		case 'frog':
			if (due) return `Due ${due}. It’ll feel good after.`
			if (goal.retryOf) return 'A second go. You know more now.'
			return goal.timesPutBack > 0
				? 'You’ve come back to this one.'
				: 'This one will feel good after.'
	}
}

interface ReasonContext {
	now: Date
	startingIsHard: boolean
}

interface Hand {
	/** How many there's room for. */
	count?: number
	/** Goals already turned down with "Not these". */
	passedOver?: readonly string[]
}

/** The goals turned down so far. Once they all have been, they start coming round again. */
export function passOver(
	passedOver: readonly string[],
	turnedDown: readonly string[],
	ready: readonly string[],
): string[] {
	const allSeen = ready.every((id) => passedOver.includes(id))
	return [...(allSeen ? [] : passedOver), ...turnedDown]
}

export const readyGoals = (state: NudgeState) => listGoals(state, (g) => g.status === 'ready')

export function curateNudges(
	state: NudgeState,
	calibration: Calibration,
	now: Date,
	{ count = MOST, passedOver = [] }: Hand = {},
): Nudge[] {
	const all = readyGoals(state)
	const notSeen = all.filter((g) => !passedOver.includes(g.id))
	const ready = notSeen.length ? notSeen : all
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

	// Then anything urgent or important, the most pressing first.
	const pressing = rest()
		.filter((g) => isUrgent(g, now) || isImportant(g))
		.sort((a, b) => dueIn(a, now) - dueIn(b, now))
	for (const g of pressing) {
		if (picked.size >= count) break
		picked.set(g.id, isUrgent(g, now) ? 'urgent' : 'important')
	}

	// Steps in between, to fill the places left: steps of bigger goals first, then the smallest.
	const between = rest().sort(
		(a, b) => Number(!a.parentId) - Number(!b.parentId) || minutes(a) - minutes(b),
	)
	for (const g of between) {
		if (picked.size >= count) break
		picked.set(g.id, 'step')
	}

	// Shown from the quick win, through the steps, to the frog.
	const rank = (kind: NudgeKind) => (kind === 'quick' ? 0 : kind === 'frog' ? 2 : 1)
	return [...picked]
		.map(([id, kind]) => ({ goal: state.goals[id] as Goal, kind }))
		.sort((a, b) => rank(a.kind) - rank(b.kind) || minutes(a.goal) - minutes(b.goal))
		.map(({ goal, kind }) => {
			return {
				goalId: goal.id,
				kind,
				label: LABELS[kind],
				reason: reasonFor(kind, goal, state, ctx),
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
