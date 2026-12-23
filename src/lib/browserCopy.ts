import type { NudgeEvent } from '@/core/types'

/**
 * The copy of the journal kept in this browser, shared by every open tab.
 *
 * Saved events sit together under one key: the server has them too, so it doesn't matter which
 * tab wrote it last. Each unsaved event has a key of its own, because this may be the only place
 * it exists. A tab only ever adds its own, so two tabs writing at once can't drop each other's.
 *
 * Clearing the copy leaves a new mark behind. Everything is stamped with the mark it was written
 * under, so an old tab can't bring back what was deleted, and can tell that it should let go.
 */

const COPY_KEY = 'nudge_journal_v2'
const UNSAVED_PREFIX = 'nudge_unsaved_v1:'
const MARK_KEY = 'nudge_cleared_v1'
const LOCK = 'nudge_save'
const LOCK_WAIT_MS = 10_000

export interface Copy {
	seq: number
	confirmed: NudgeEvent[]
	pending: NudgeEvent[]
}

interface Unsaved {
	mark: string | null
	/** Puts events in the order they were made. */
	n: number
	event: NudgeEvent
}

export const emptyCopy = (): Copy => ({ seq: 0, confirmed: [], pending: [] })

/** Reads or writes storage, which can be full or blocked. The server copy still works. */
function attempt<T>(work: () => T, otherwise: T): T {
	try {
		return work()
	} catch {
		return otherwise
	}
}

const unsavedKeys = () =>
	attempt(() => Object.keys(localStorage).filter((key) => key.startsWith(UNSAVED_PREFIX)), [])

const remove = (key: string) => attempt(() => localStorage.removeItem(key), undefined)

/** Changes whenever this browser's copy is cleared. Undefined if storage can't be read. */
export const readMark = () =>
	attempt<string | null | undefined>(() => localStorage.getItem(MARK_KEY), undefined)

function readMain(mark: string | null): Copy {
	return attempt(() => {
		const raw = localStorage.getItem(COPY_KEY)
		const main = raw ? (JSON.parse(raw) as Copy & { mark?: string | null }) : null
		return main && (main.mark ?? null) === mark ? main : emptyCopy()
	}, emptyCopy())
}

function readUnsaved(mark: string | null): Unsaved[] {
	return unsavedKeys()
		.flatMap((key) => {
			const entry = attempt(() => JSON.parse(localStorage.getItem(key) ?? '') as Unsaved, null)
			if (entry?.mark === mark) return [entry]
			// Written by a tab that hadn't noticed the copy was cleared.
			remove(key)
			return []
		})
		.sort((a, b) => a.n - b.n)
}

export function readCopy(mark: string | null): Copy {
	const main = readMain(mark)
	// Unsaved events were kept in the main copy before they had keys of their own.
	return { ...main, pending: [...main.pending, ...readUnsaved(mark).map((entry) => entry.event)] }
}

/** Adds any unsaved events this browser doesn't hold yet. Never removes any. */
export function keepUnsaved(mark: string | null, pending: NudgeEvent[]) {
	const held = readUnsaved(mark)
	const ids = new Set(
		[...readMain(mark).pending, ...held.map((entry) => entry.event)].map((e) => e.id),
	)
	let n = held.at(-1)?.n ?? 0
	for (const event of pending) {
		if (ids.has(event.id)) continue
		n += 1
		const entry: Unsaved = { mark, n, event }
		attempt(() => localStorage.setItem(UNSAVED_PREFIX + event.id, JSON.stringify(entry)), undefined)
	}
}

/**
 * Records where the server has got to, and lets go of `settled` events: ones it has saved, or
 * that it never will.
 */
export function keepSaved(mark: string | null, copy: Copy, settled: ReadonlySet<string>) {
	const main = {
		mark,
		seq: copy.seq,
		confirmed: copy.confirmed,
		pending: readMain(mark).pending.filter((event) => !settled.has(event.id)),
	}
	attempt(() => localStorage.setItem(COPY_KEY, JSON.stringify(main)), undefined)
	for (const id of settled) remove(UNSAVED_PREFIX + id)
}

/** Calls back when another tab changes the copy. Returns a way to stop. */
export function onOtherTab(changed: () => void) {
	const listen = ({ key }: StorageEvent) => {
		if (key === null || key === COPY_KEY || key === MARK_KEY || key.startsWith(UNSAVED_PREFIX))
			changed()
	}
	window.addEventListener('storage', listen)
	return () => window.removeEventListener('storage', listen)
}

/**
 * Runs server work in one tab at a time. If another tab has held on for too long (it may be
 * asleep), goes ahead anyway: the server still refuses saves that are out of order.
 */
export async function oneTabAtATime<T>(work: () => Promise<T>): Promise<T> {
	if (!navigator.locks) return work()
	let started = false
	try {
		return await navigator.locks.request(
			LOCK,
			{ signal: AbortSignal.timeout(LOCK_WAIT_MS) },
			() => {
				started = true
				return work()
			},
		)
	} catch (error) {
		if (started) throw error
		return work()
	}
}

/**
 * Deletes this browser's space or swaps it for another, then clears the copy in every tab. Waits
 * for saves under way in other tabs, so none can land afterwards.
 */
export function leaveSpace<T extends { ok: boolean }>(leave: () => Promise<T>): Promise<T> {
	return oneTabAtATime(async () => {
		const result = await leave()
		if (result.ok) {
			for (const key of [COPY_KEY, ...unsavedKeys()]) remove(key)
			attempt(() => localStorage.setItem(MARK_KEY, crypto.randomUUID()), undefined)
		}
		return result
	})
}
