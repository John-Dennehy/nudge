import { apply, emptyState, goalsIn, replay } from '@/core/journal'
import { MAX_SAVE_BYTES, sizeOf } from '@/core/limits'
import type { WhyRefused } from '@/core/refusals'
import type { NudgeEvent, NudgeState } from '@/core/types'
import type { Copy } from './putTogether'

/** What becomes of unsaved changes as the list moves on beneath them. See putTogether.ts for when tabs or devices cross. */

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

/**
 * Those that need nothing from the list they were made on, so they can go to another: new goals, and
 * what's been done with them since. Not one that takes the place of something there.
 */
export function standsAlone(events: NudgeEvent[]): NudgeEvent[] {
	let state = emptyState()
	return events.filter((event) => {
		const result = apply(state, event)
		if (!result.ok) return false
		const { goals } = result.state
		if (!goalsIn(event).every((id) => goals[id])) return false
		state = result.state
		return true
	})
}

/**
 * The ids of what has changes that would go if this browser moved to another list, as they aren't
 * saved and mean nothing there. Not what Nudge did by itself, or only the order of the notes.
 */
export function goesWithList(pending: NudgeEvent[]): string[] {
	const along = new Set(standsAlone(pending).map(({ id }) => id))
	const isTheirs = (e: NudgeEvent) =>
		e.type !== 'arranged' && !(e.type === 'finished' && e.auto) && !along.has(e.id)
	const ids = pending.filter(isTheirs).map((e) => {
		// As another kind of thing it has a new id, which the one it was is known by too.
		const was = e.type === 'dumped' ? e.replaces : undefined
		return was ?? goalsIn(e)[0]
	})
	return [...new Set(ids.filter((id) => id !== undefined))]
}

export const sameCopy = (a: Copy, b: Copy) =>
	a.seq === b.seq &&
	a.confirmed.length === b.confirmed.length &&
	a.pending.length === b.pending.length &&
	a.pending.every((event, i) => event.id === b.pending[i]?.id)
