import { calibrate } from '@/core/calibration'
import { type LeftOut, mendCrossing } from '@/core/crossed'
import { apply, emptyState, goalsIn, replay } from '@/core/journal'
import { MAX_SAVE_BYTES, sizeOf } from '@/core/limits'
import type { WhyRefused } from '@/core/refusals'
import type { NudgeEvent, NudgeState } from '@/core/types'
import type { Copy } from './browserCopy'

/** What becomes of unsaved changes as the list moves on beneath them. All of it for useJournal.ts. */

/** Re-applies unsaved changes on top of newer saved ones, keeping only those that still fit. */
function rebase(base: NudgeState, pending: NudgeEvent[]): NudgeEvent[] {
	const kept: NudgeEvent[] = []
	let state = base
	for (const event of pending) {
		const result = apply(state, event)
		if (result.ok) {
			state = result.state
			kept.push(event)
		}
	}
	return kept
}

export function safeReplay(events: NudgeEvent[]): NudgeState {
	try {
		return replay(events)
	} catch {
		return emptyState()
	}
}

/**
 * Everything saved on the server plus whatever only this browser has. If the saved part no longer
 * fits together, nothing is dropped: a copy should hold too much rather than too little.
 */
export function withLocal(saved: NudgeEvent[], local: NudgeEvent[]): NudgeEvent[] {
	const seen = new Set(saved.map((e) => e.id))
	const extra = local.filter((e) => !seen.has(e.id) && seen.add(e.id))
	try {
		return [...saved, ...rebase(replay(saved), extra)]
	} catch {
		return [...saved, ...extra]
	}
}

/** Unsaved changes from this tab and any others, once each, that still fit on what's saved. */
export function unsavedOn(confirmed: NudgeEvent[], pending: NudgeEvent[]): NudgeEvent[] {
	const seen = new Set(confirmed.map((e) => e.id))
	const fresh = pending.filter((e) => !seen.has(e.id) && seen.add(e.id))
	return fresh.length ? rebase(safeReplay(confirmed), fresh) : []
}

/** Changes the server wouldn't take, by id. */
export type Refused = ReadonlyMap<string, Refusal>
export interface Refusal {
	/** Null if it didn't say. */
	why: WhyRefused | null
	/** When it will take it, by this device's clock, if it only has a date that hasn't come yet. */
	fineAt?: number
}

/**
 * Unsaved changes that can go now, and what holds up each of the others. Later changes to a goal wait
 * behind one the server refused, so that they stay in order, and they wait for the same reason.
 */
function sortWaiting({ confirmed, pending }: Copy, refused: Refused) {
	const held = new Map<string, Refusal>()
	if (!pending.some((e) => refused.has(e.id))) return { canGo: pending, held }
	const stuck = new Map<string, Refusal>()
	let state = safeReplay(confirmed)
	const canGo = pending.filter((event) => {
		const goals = goalsIn(event)
		const behind = goals.flatMap((id) => stuck.get(id) ?? [])[0]
		const refusal = refused.get(event.id) ?? behind
		const result = refusal ? null : apply(state, event)
		if (result?.ok) {
			state = result.state
			return true
		}
		const why = refusal ?? { why: null }
		held.set(event.id, why)
		// Nothing ever waits for the order of the notes.
		if (event.type !== 'arranged') for (const id of goals) stuck.set(id, stuck.get(id) ?? why)
		return false
	})
	return { canGo, held }
}

export const canSend = (copy: Copy, refused: Refused) => sortWaiting(copy, refused).canGo

/** Why each change is still waiting, by its id. */
export const whyWaiting = (copy: Copy, refused: Refused) => sortWaiting(copy, refused).held

/** As many of these as fit in one save, and always at least one. */
export function oneSave(events: NudgeEvent[], most: number): NudgeEvent[] {
	let size = 0
	const over = events.slice(0, most).findIndex((event, i) => {
		size += sizeOf(event) + 2
		return i > 0 && size > MAX_SAVE_BYTES
	})
	return events.slice(0, over < 0 ? most : over)
}

/**
 * Lets go of a "Doing now" the server wouldn't take, once a newer one is saved. It would otherwise
 * go on top of the newer one and win. Kept if the goal was finished since, as that may need it.
 */
export function dropOldPicks(
	confirmed: NudgeEvent[],
	pending: NudgeEvent[],
	refused: Refused,
): NudgeEvent[] {
	const newest = confirmed.filter((e) => e.type === 'agreed').at(-1)
	if (!refused.size || !newest) return pending
	const waiting = new Set(pending.flatMap((e) => (refused.has(e.id) ? goalsIn(e) : [])))
	for (const e of pending) if (e.type === 'finished') waiting.delete(e.goalId)
	return pending.filter(
		(e) =>
			!(
				(e.type === 'agreed' || e.type === 'putBack') &&
				waiting.has(e.goalId) &&
				Date.parse(e.at) < Date.parse(newest.at)
			),
	)
}

interface Sides {
	/** What both had. */
	before: NudgeEvent[]
	mine: NudgeEvent[]
	theirs: NudgeEvent[]
}

interface Mended {
	next: Copy
	leftOut: LeftOut[]
}

/** Puts back what the two sides would have lost in `next`, and lists what it can't. */
function putRight(next: Copy, { before, mine, theirs }: Sides): Mended {
	const after = safeReplay([...next.confirmed, ...next.pending])
	const { events, leftOut } = mendCrossing(
		{ before: safeReplay(before), mine: safeReplay(mine), theirs: safeReplay(theirs), after },
		{ now: new Date(), newId: () => crypto.randomUUID(), calibration: calibrate(after) },
	)
	return { next: { ...next, pending: [...next.pending, ...events] }, leftOut }
}

/** As much as fits of `events`, on top of `start`. */
const on = (start: NudgeEvent[], events: NudgeEvent[]) => [...start, ...unsavedOn(start, events)]

/**
 * Takes in what has been saved since. Puts back what changing the same thing in two places would have
 * lost, and lists what it can't. `had` is what this browser knew before, with `known` unsaved, and
 * `next` is the two together.
 *
 * The server only takes a save from someone who has all of the list so far. So whoever saved the last
 * of this browser's changes, maybe another tab or this one without hearing of it, had everything
 * before that too, and has put right whatever crossed. Only what came after is news.
 *
 * Unless they couldn't see some of them, or put nothing right (`alone`). Nobody else has dealt with
 * those, so then it's everything this tab hadn't heard of.
 */
export function mend(
	had: Copy,
	known: NudgeEvent[],
	next: Copy,
	alone: ReadonlySet<string> = new Set(),
): Mended {
	const ids = new Set([...had.confirmed, ...known].map((e) => e.id))
	const isOurs = next.confirmed.map((e) => ids.has(e.id))
	const settled = isOurs.lastIndexOf(true) + 1
	// With no list here until now, all of it is only being shown for the first time.
	if (!settled && !had.confirmed.length && !alone.size) return { next, leftOut: [] }
	// None of it is there if this is another list, such as a new one after the cookies were cleared.
	const isFromHad = !settled || alone.size > 0
	const hasNews = isFromHad ? isOurs.includes(false) : settled < next.confirmed.length
	if (!hasNews) return { next, leftOut: [] }
	const start = isFromHad ? had.confirmed : next.confirmed.slice(0, settled)
	const started = new Set(start.map((e) => e.id))
	const isApart = ({ id }: NudgeEvent) => alone.has(id) && !started.has(id)
	const firstNews = isOurs.includes(false) ? isOurs.indexOf(false) : isOurs.length
	const saved = new Set(next.confirmed.map((e) => e.id))
	const firstApart = known.some(isApart) ? known.findIndex(isApart) : known.length
	return putRight(next, {
		// Not what was saved after one that nobody else could see: that one now goes on top of it.
		before: on(
			start,
			known.slice(0, firstApart).filter((e) => saved.has(e.id)),
		),
		mine: on(start, known),
		// Without those saved on top of what someone else typed, by a tab that put nothing right.
		theirs: on(
			[],
			next.confirmed.filter((e, i) => i < firstNews || !isApart(e)),
		),
	})
}

/**
 * Takes in unsaved changes from other tabs that were made without seeing all that this one has. They
 * had `length` of the saved list, and any of this tab's changes that are `stored`. Both had `seen` of
 * it. `all` is theirs and this tab's, in the order every tab will have them.
 */
export function mendTabs(
	{ seq, confirmed, pending }: Copy,
	all: NudgeEvent[],
	stored: NudgeEvent[],
	{ seen, length }: { seen: number; length: number },
): Mended {
	const isStored = new Set(stored.map((e) => e.id))
	const before = on(
		confirmed.slice(0, seen),
		pending.filter((e) => isStored.has(e.id)),
	)
	return putRight(
		{ seq, confirmed, pending: unsavedOn(confirmed, all) },
		{
			before,
			mine: [...confirmed, ...pending],
			theirs: on(confirmed.slice(0, length), stored),
		},
	)
}

/**
 * How much of the saved list another tab had when it made `change`. `had` is what it had when that was
 * stored. It also had whatever the change is about, even if that was saved later.
 */
export function lengthHad(change: NudgeEvent, confirmed: NudgeEvent[], had: number): number {
	let state = safeReplay(confirmed.slice(0, had))
	for (let length = had; length < confirmed.length; length++) {
		if (apply(state, change).ok) return length
		const then = apply(state, confirmed[length] as NudgeEvent)
		if (then.ok) state = then.state
	}
	return apply(state, change).ok ? confirmed.length : had
}

/**
 * This tab's unsaved changes with what's stored for every tab, in the order that all of them will
 * have it. One of this tab's that had no room goes just before the next one that did, or last.
 */
export function inOrder(mine: NudgeEvent[], stored: NudgeEvent[]): NudgeEvent[] {
	const isStored = new Set(stored.map((e) => e.id))
	const justBefore = new Map<string, NudgeEvent[]>()
	let noRoom: NudgeEvent[] = []
	for (const event of mine) {
		if (!isStored.has(event.id)) noRoom.push(event)
		else {
			justBefore.set(event.id, noRoom)
			noRoom = []
		}
	}
	return [...stored.flatMap((e) => [...(justBefore.get(e.id) ?? []), e]), ...noRoom]
}

export const sameCopy = (a: Copy, b: Copy) =>
	a.seq === b.seq &&
	a.confirmed.length === b.confirmed.length &&
	a.pending.length === b.pending.length &&
	a.pending.every((event, i) => event.id === b.pending[i]?.id)
