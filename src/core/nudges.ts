import { heldToday, inTheirOrder } from './arranging'
import type { Calibration } from './calibration'
import { describeDue, describeMinutes } from './dates'
import { isNotForAList } from './distress'
import { listGoals } from './journal'
import { isGuess, kindOf, minutesOf, parentOf } from './kinds'
import { type Leanings, NO_LEANINGS, quickWin, suitedFirst } from './leanings'
import { startWithCapital, wayInLine, wordsForEach } from './noteWords'
import { shortName } from './shortName'
import type { Goal, NudgeState } from './types'

/**
 * Focus Cards (ADR 9): a few goals to choose from, never a ranked backlog. They run from a tiny
 * quick win to the frog (the important thing most likely being avoided), with steps in between.
 * Anything urgent always gets a place before anything that isn't, and important things come next.
 * Every card says what it's about, how long it takes and why it's there, in a few kind words.
 */

export type NudgeKind = 'quick' | 'step' | 'urgent' | 'important' | 'frog'

export interface Nudge {
	goalId: string
	kind: NudgeKind
	/** Its place before they moved any, from the quick win to the frog. Its colour goes by this. */
	dealtPlace: number
	/** What it's about, in big letters. */
	heading: string
	/** How long it takes, and the way in or why it's there. */
	smallPrint: string
}

const DAY = 24 * 60 * 60 * 1000

/** As many as a wide screen has room for. */
const MOST = 5

/** Due within this long counts as close to failing. */
const URGENT_WITHIN = DAY

/** Up to this many minutes, starting barely feels like starting. */
const TINY_MINUTES = 5
const LITTLE_MINUTES = 15

const dueIn = (g: Goal, now: Date) =>
	g.smart.dueAt ? Date.parse(g.smart.dueAt) - now.getTime() : Number.POSITIVE_INFINITY

/** Only a day the person gave can be urgent. One Nudge guessed would crowd out what matters. */
const isUrgent = (g: Goal, now: Date) => !isGuess(g, 'dueAt') && dueIn(g, now) <= URGENT_WITHIN

/** The day it's due, if that's soon enough to mention. */
const dueSoon = (g: Goal, now: Date) =>
	isUrgent(g, now) && g.smart.dueAt ? describeDue(g.smart.dueAt, now) : null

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
		Math.min(minutesOf(goal), 120) / 30
	)
}

/** One short, kind line. It never orders, nags or guilts. */
function reasonFor(kind: NudgeKind, goal: Goal, state: NudgeState, ctx: ReasonContext): string {
	const size = minutesOf(goal)
	const due = dueSoon(goal, ctx.now)
	const parent = parentOf(goal, state)
	if (parent) {
		const parentName = shortName(parent.title)
		const step = size <= TINY_MINUTES ? 'A tiny step' : 'A step'
		const line = `${step} towards “${parentName}”`
		if (due) return `${line}, due ${due}.`
		return parentName.endsWith('…') ? line : `${line}.`
	}
	switch (kind) {
		case 'quick':
			if (due) return size <= TINY_MINUTES ? `A tiny one, due ${due}.` : `Due ${due}.`
			if (ctx.startingIsHard) return 'Any start is a good start.'
			if (size <= TINY_MINUTES) return 'A tiny one to get going.'
			return size <= LITTLE_MINUTES ? 'A little one to get going.' : 'Any start is a good start.'
		case 'step':
			if (size <= TINY_MINUTES) return 'Over before you know it.'
			return size <= LITTLE_MINUTES
				? 'Not too big, not too small.'
				: 'For when you’ve a bit more in you.'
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
	/** What they tend to pick first. */
	leanings?: Leanings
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

/** What can be offered now: quick tasks and steps, never a bigger job or a long-term goal. */
export const readyGoals = (state: NudgeState) =>
	listGoals(state, (g) => g.status === 'ready' && kindOf(g) === 'task' && !isNotForAList(g, state))

export function curateNudges(
	state: NudgeState,
	calibration: Calibration,
	now: Date,
	{ count = MOST, passedOver = [], leanings = NO_LEANINGS }: Hand = {},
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

	// Urgent ones have a claim on a place, and then the notes they've put in order today.
	const urgent = ready.filter((g) => isUrgent(g, now))
	const held = heldToday(state.arranged, now).flatMap((id) => ready.find((g) => g.id === id) ?? [])
	const claims = new Set(
		urgent.length < count
			? [...new Set([...urgent, ...held])].slice(0, count).map(({ id }) => id)
			: urgent.map(({ id }) => id),
	)
	/** Once there's just enough room left for those with a claim, nothing else can have a place. */
	const isOpenToAll = () => {
		const claiming = [...claims].filter((id) => !picked.has(id)).length
		return claiming === 0 || claiming < count - picked.size
	}
	const candidates = () => (isOpenToAll() ? rest() : rest().filter((g) => claims.has(g.id)))

	// The quick win: the smallest thing that's ready.
	const quick = quickWin(
		candidates().sort((a, b) => minutesOf(a) - minutesOf(b)),
		leanings,
		state,
	)
	if (quick) picked.set(quick.id, 'quick')

	// The frog: of the rest, the thing most likely being avoided.
	const frog = candidates().sort((a, b) => avoidance(b, now) - avoidance(a, now))[0]
	if (frog) picked.set(frog.id, 'frog')

	// Then anything urgent, the most pressing first, and then anything important.
	const pressing = rest()
		.filter((g) => isUrgent(g, now) || isImportant(g))
		.sort(
			(a, b) =>
				Number(isUrgent(b, now)) - Number(isUrgent(a, now)) || dueIn(a, now) - dueIn(b, now),
		)
	for (const g of pressing) {
		if (picked.size >= count) break
		if (!claims.has(g.id) && !isOpenToAll()) continue
		picked.set(g.id, isUrgent(g, now) ? 'urgent' : 'important')
	}

	// Steps in between, to fill the places left: steps of bigger goals first, then the smallest.
	const between = candidates().sort(
		(a, b) => Number(!a.parentId) - Number(!b.parentId) || minutesOf(a) - minutesOf(b),
	)
	for (const g of suitedFirst(between, leanings, state)) {
		if (picked.size >= count) break
		if (!claims.has(g.id) && !isOpenToAll()) continue
		picked.set(g.id, 'step')
	}

	// Dealt from the quick win, through the steps, to the frog.
	const rank = (kind: NudgeKind) => (kind === 'quick' ? 0 : kind === 'frog' ? 2 : 1)
	const hand = [...picked]
		.map(([id, kind]) => ({ goal: state.goals[id] as Goal, kind }))
		.sort(
			(a, b) =>
				rank(a.kind) - rank(b.kind) ||
				minutesOf(a.goal) - minutesOf(b.goal) ||
				ready.indexOf(a.goal) - ready.indexOf(b.goal),
		)
	const words = wordsForEach(
		hand.map(({ goal }) => goal),
		state,
	)
	const dealt = hand.map(({ goal, kind }, i) => {
		const { heading, wayIn } = words[i] as (typeof words)[number]
		const minutes = minutesOf(goal)
		const smallPrint = wayIn
			? wayInLine(wayIn, minutes, dueSoon(goal, now))
			: `${startWithCapital(describeMinutes(minutes))}. ${reasonFor(kind, goal, state, ctx)}`
		const nudge: Nudge = { goalId: goal.id, kind, dealtPlace: i, heading, smallPrint }
		return { id: goal.id, isUrgent: isUrgent(goal, now), nudge }
	})
	return inTheirOrder(dealt, state.arranged).map(({ nudge }) => nudge)
}

/**
 * "2 more due today", for urgent goals there was no room to show. Null when there are none. `seen`
 * is what's on show and what was turned down: bringing that up again would be nagging.
 */
export function moreDueSoon(state: NudgeState, seen: readonly string[], now: Date): string | null {
	const days = readyGoals(state)
		.filter((g) => isUrgent(g, now) && dueIn(g, now) > 0 && !seen.includes(g.id))
		.map((g) => describeDue(g.smart.dueAt as string, now))
	if (!days.length) return null
	const everyDay = new Set(days)
	return `${days.length} more due ${everyDay.size === 1 ? days[0] : 'by tomorrow'}`
}
