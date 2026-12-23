import type { NudgeEvent } from '@/core/types'

/**
 * The copy of the journal kept in this browser, shared by every open tab.
 *
 * Saved events sit together under one key: the server has them too, so it doesn't matter which
 * tab wrote it last. Each unsaved event has a key of its own, because this may be the only place
 * it exists. A tab only ever adds its own, so two tabs writing at once can't drop each other's.
 *
 * Clearing the copy leaves a new mark behind, and the ids of everything let go, then or before.
 * Everything is stamped with the mark it was written under, so an old tab can tell that it should
 * let go. An unsaved event under another mark is still kept unless its id was let go: it may have
 * been added since, by a tab that hadn't noticed or that runs a version from before marks. So are
 * the saved events of a copy under another mark, as this may be the only place left that has them
 * (say, after clearing cookies). If in doubt, keep it. A deleted goal coming back does less harm
 * than a new one being lost.
 */

const COPY_KEY = 'nudge_journal_v2'
const UNSAVED_PREFIX = 'nudge_unsaved_v1:'
const MARK_KEY = 'nudge_cleared_v1'
const LET_GO_KEY = 'nudge_let_go_v1'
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

/** The ids of everything let go each time the copy was cleared, less any that are back on the list. */
export const readLetGo = () =>
	attempt(
		() => new Set<string>(JSON.parse(localStorage.getItem(LET_GO_KEY) ?? '[]')),
		new Set<string>(),
	)

const writeLetGo = (ids: ReadonlySet<string>) =>
	attempt(() => localStorage.setItem(LET_GO_KEY, JSON.stringify([...ids])), undefined)

/** The main copy just as it was written, whatever its mark. */
const readStored = () =>
	attempt(
		() =>
			JSON.parse(localStorage.getItem(COPY_KEY) ?? 'null') as
				| (Copy & { mark?: string | null })
				| null,
		null,
	)

function readMain(mark: string | null): Copy {
	return attempt(() => {
		const main = readStored()
		if (!main) return emptyCopy()
		if ((main.mark ?? null) === mark) return main
		// Its saved events may be on a list that can't be reached any more, so none count as saved.
		// Any the server does have are matched by id.
		const letGo = readLetGo()
		const kept = [...main.confirmed, ...main.pending].filter((event) => !letGo.has(event.id))
		return { ...emptyCopy(), pending: kept }
	}, emptyCopy())
}

function readUnsaved(mark: string | null): Unsaved[] {
	let letGo: Set<string> | undefined
	return unsavedKeys()
		.flatMap((key) => {
			const entry = attempt(() => JSON.parse(localStorage.getItem(key) ?? '') as Unsaved, null)
			if (entry?.mark === mark) return [entry]
			letGo ??= readLetGo()
			if (entry && !letGo.has(entry.event.id)) return [entry]
			// Put back by a tab that hadn't noticed the copy was cleared.
			remove(key)
			return []
		})
		.sort((a, b) => a.n - b.n)
}

export function readCopy(mark: string | null): Copy {
	const main = readMain(mark)
	// The main copy holds unsaved events from before they had keys of their own, or with no room for one.
	return { ...main, pending: [...main.pending, ...readUnsaved(mark).map((entry) => entry.event)] }
}

/** Gives any unsaved event without a key of its own one. Never removes any. */
export function keepUnsaved(mark: string | null, pending: NudgeEvent[]) {
	const held = readUnsaved(mark)
	const ids = new Set(held.map((entry) => entry.event.id))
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
 * that it never will. Unsaved events there was no room to give a key stay in the main copy.
 */
export function keepSaved(mark: string | null, copy: Copy, settled: ReadonlySet<string>) {
	const keyed = new Set(readUnsaved(mark).map((entry) => entry.event.id))
	const main = { ...copy, mark, pending: copy.pending.filter((event) => !keyed.has(event.id)) }
	attempt(() => localStorage.setItem(COPY_KEY, JSON.stringify(main)), undefined)
	for (const id of settled) remove(UNSAVED_PREFIX + id)
	// Linking back to an earlier list brings back what was let go with it.
	const letGo = readLetGo()
	const back = copy.confirmed.filter((event) => letGo.delete(event.id))
	if (back.length) writeLetGo(letGo)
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
 * for saves under way in other tabs, so none can land afterwards. Unsaved events go too if they
 * were here when this was called, unless `takeUnsaved` takes them along: then only those a tab
 * has recorded as saved stay behind. Later ones always stay in this browser.
 */
export function leaveSpace<T extends { ok: boolean }>(
	leave: () => Promise<T>,
	{ takeUnsaved = false } = {},
): Promise<T> {
	const before = readCopy(readMark() ?? null)
	const going = (
		takeUnsaved ? (readStored()?.confirmed ?? []) : [...before.confirmed, ...before.pending]
	).map((e) => e.id)
	return oneTabAtATime(async () => {
		const result = await leave()
		if (result.ok) clearCopy(new Set(going))
		return result
	})
}

function clearCopy(going: ReadonlySet<string>) {
	const { confirmed, pending } = readCopy(readMark() ?? null)
	const staying = pending.filter((event) => !going.has(event.id))
	// Added to what earlier clears let go: a tab from before them may still write that back.
	const letGo = new Set([...readLetGo(), ...going, ...confirmed.map((event) => event.id)])
	for (const event of staying) letGo.delete(event.id)

	remove(COPY_KEY)
	for (const id of going) remove(UNSAVED_PREFIX + id)
	const mark = crypto.randomUUID()
	// Before the mark, so that a tab that sees the new mark knows what went.
	writeLetGo(letGo)
	attempt(() => localStorage.setItem(MARK_KEY, mark), undefined)
	keepUnsaved(mark, staying)
}
