import type { LeftOut } from '@/core/crossed'
import type { NudgeEvent } from '@/core/types'

/**
 * The copy of the journal kept in this browser, shared by every open tab.
 *
 * Tabs still running the first version write their whole list over OLD_KEY whenever they like, so
 * nothing here relies on that key. This version keeps its own copy where they never write:
 * - Saved events sit together under OWN_KEY.
 * - Each unsaved event has a key of its own, as this may be the only place it exists. A tab only
 *   ever adds its own, so two tabs writing at once can't drop each other's.
 *
 * From OLD_KEY it only takes in events it doesn't have yet, as unsaved ones; any the server does
 * have are matched by id. It also leaves the whole list there, unsaved events included, so that
 * nothing is hidden if this release is undone.
 *
 * Clearing the copy leaves a new mark behind, so that other tabs let go of theirs, and the ids of
 * everything let go, so that an old tab can't bring it back. If in doubt, keep it. A deleted goal
 * coming back does less harm than a new one being lost.
 */

const OLD_KEY = 'nudge_journal_v2'
const OWN_KEY = 'nudge_copy_v3'
const UNSAVED_PREFIX = 'nudge_unsaved_v1:'
const MARK_KEY = 'nudge_cleared_v1'
const LET_GO_KEY = 'nudge_let_go_v1'
const LEFT_OUT_KEY = 'nudge_left_out_v1'
/** Only there for a moment, to see whether something fits. */
const ROOM_KEY = 'nudge_is_there_room'
const LOCK = 'nudge_save'
const LOCK_WAIT_MS = 10_000
const GATHER_MS = 50

export interface Copy {
	seq: number
	confirmed: NudgeEvent[]
	pending: NudgeEvent[]
}

interface Own {
	/** The mark it was written under. */
	mark: string | null
	/** Whether OLD_KEY was there too. If it has gone since, a tab on the first version cleared it. */
	shared: boolean
	seq: number
	confirmed: NudgeEvent[]
	/**
	 * Whoever wrote it put right whatever crossed. Tabs on the version before this one don't, and share
	 * this key.
	 */
	isPutRight?: boolean
}

interface Unsaved {
	/** Puts events in the order they were made. */
	n: number
	event: NudgeEvent
	/** How much of the saved list the tab that stored it had. */
	had?: number
}

/**
 * Deleted for good, left behind on a list this browser was linked away from, or never going to be
 * saved as it was (`never`). Nobody is asked about the last, so other open tabs have to hear of it.
 */
type LetGo = 'deleted' | 'left' | 'never'

export const emptyCopy = (): Copy => ({ seq: 0, confirmed: [], pending: [] })

/** Reads or writes storage, which can be full or blocked. The server copy still works. */
function attempt<T>(work: () => T, otherwise: T): T {
	try {
		return work()
	} catch {
		return otherwise
	}
}

const read = <T>(key: string) =>
	attempt(() => JSON.parse(localStorage.getItem(key) ?? 'null') as T | null, null)

/**
 * The same for the whole list, which is read several times for every change and has often not moved
 * on in between. Reading it again is slow on a phone, so the last one is handed out while the words
 * in storage are the same. Nothing may ever change what it gets from here.
 */
const lastRead = new Map<string, { words: string; list: unknown }>()
function readList<T>(key: typeof OWN_KEY | typeof OLD_KEY): T | null {
	return attempt(() => {
		const words = localStorage.getItem(key) ?? 'null'
		const before = lastRead.get(key)
		if (before?.words === words) return before.list as T | null
		const list: T | null = JSON.parse(words)
		lastRead.set(key, { words, list })
		return list
	}, null)
}

const write = (key: string, value: unknown) =>
	attempt(() => {
		localStorage.setItem(key, JSON.stringify(value))
		return true
	}, false)

const remove = (key: string) => attempt(() => localStorage.removeItem(key), undefined)

/** Changes whenever this browser's copy is cleared. Undefined if storage can't be read. */
export const readMark = () =>
	attempt<string | null | undefined>(() => localStorage.getItem(MARK_KEY), undefined)

/** Everything let go each time the copy was cleared, less any that is back on the list. */
export const readLetGo = () => new Map(read<[string, LetGo][]>(LET_GO_KEY) ?? [])

const eventsIn = (copy: Copy | null) => (copy ? [...copy.confirmed, ...copy.pending] : [])

/** Saved events, and where the server had got to. */
function readSaved(): Pick<Own, 'seq' | 'confirmed' | 'isPutRight'> {
	const mark = readMark() ?? null
	const own = readList<Own>(OWN_KEY)
	if (own) return own.mark === mark ? own : emptyCopy()
	// Not opened on this version before: carry on from the first version's copy.
	return (mark === null && readList<Copy>(OLD_KEY)) || emptyCopy()
}

/** What a tab on the first version wrote that isn't here, and wasn't let go. */
function newIn(old: Copy | null): NudgeEvent[] {
	const saved = new Set(readSaved().confirmed.map((event) => event.id))
	const letGo = readLetGo()
	return eventsIn(old).filter((event) => !saved.has(event.id) && !letGo.has(event.id))
}

function readUnsaved(): Unsaved[] {
	const letGo = readLetGo()
	return attempt(() => Object.keys(localStorage), [])
		.filter((key) => key.startsWith(UNSAVED_PREFIX))
		.flatMap((key) => {
			const entry = read<Unsaved>(key)
			if (entry && !letGo.has(entry.event.id)) return [entry]
			// Put back by a tab that hadn't noticed the copy was cleared.
			remove(key)
			return []
		})
		.sort((a, b) => a.n - b.n)
}

/** What's under OLD_KEY. Tabs on the first version don't say who wrote it. */
interface Old extends Copy {
	by?: string
}

interface StoredCopy extends Copy {
	isPutRight: boolean
	/** How much of the saved list each unsaved change was stored with, if that's known. */
	had: ReadonlyMap<string, number>
}

export function readCopy(): StoredCopy {
	const { seq, confirmed, isPutRight = false } = readSaved()
	const unsaved = readUnsaved()
	const old = readList<Old>(OLD_KEY)
	const fromOld = newIn(old)
	const pending = [...fromOld, ...unsaved.map((entry) => entry.event)]
	// There can have been room for the whole list and not for one change, if it took the place of another.
	const had = new Map(old?.by ? fromOld.map(({ id }) => [id, old.confirmed.length]) : [])
	for (const { event, had: length } of unsaved) if (length !== undefined) had.set(event.id, length)
	return { seq, confirmed, pending, isPutRight, had }
}

/**
 * Events left behind when linking that are in the first version's copy again. While this release
 * was undone, this browser may have been linked back to the list they are on.
 */
export function readLeft(): NudgeEvent[] {
	const letGo = readLetGo()
	return eventsIn(readList(OLD_KEY)).filter((event) => letGo.get(event.id) === 'left')
}

const storedLeftOut = () => read<LeftOut[]>(LEFT_OUT_KEY) ?? []
/** Those there was no room to store. They're only on this page until there is. */
let onlyHere: LeftOut[] = []
/** Those put away that storage wouldn't let go of. */
let putAwayHere: LeftOut[] = []
/** For when another tab has cleared the rest. */
export function dropLeftOutHere() {
	onlyHere = []
	putAwayHere = []
}

/** Whether some of it goes if this page is closed. */
export const isLeftOutOnlyHere = () => onlyHere.length > 0

/** What someone typed that lost its place when two devices crossed, until they say what to do. */
export const readLeftOut = () => {
	const stored = storedLeftOut()
	return [...without(stored, putAwayHere), ...without(onlyHere, stored)]
}

export function keepLeftOut(leftOut: LeftOut[]) {
	const stored = storedLeftOut()
	const isSame = leftOut.length === stored.length && !without(leftOut, stored).length
	if (!leftOut.length) remove(LEFT_OUT_KEY)
	else if (!isSame) write(LEFT_OUT_KEY, leftOut)
	const now = storedLeftOut()
	onlyHere = without(leftOut, now)
	putAwayHere = without(now, leftOut)
}

/** Leaves the whole list where the first version looks for it, in case this release is undone. */
export const keepForOld = ({ seq, confirmed, pending }: Copy) =>
	write(OLD_KEY, { seq, confirmed, pending, by: 'own' })

/** Stores what's saved, without what isn't yet. */
export function keepSaved(mark: string | null, { seq, confirmed }: Copy) {
	const shared = attempt(() => localStorage.getItem(OLD_KEY) !== null, false)
	write(OWN_KEY, { mark, shared, seq, confirmed, isPutRight: true } satisfies Own)
}

/** Under a key that no tab listens to: storing some of them would set the others off. */
function hasRoomFor(events: NudgeEvent[]) {
	const each = { key: UNSAVED_PREFIX, n: Number.MAX_SAFE_INTEGER, had: Number.MAX_SAFE_INTEGER }
	const isRoom = write(
		ROOM_KEY,
		events.map((event) => ({ ...each, event, id: event.id })),
	)
	remove(ROOM_KEY)
	return isRoom
}

/**
 * Gives any unsaved event without a key of its own one. Never removes any. Returns the ids of those
 * there was no room for, which no other tab can see.
 */
export function keepUnsaved(pending: NudgeEvent[], had?: number): string[] {
	const places = new Map(readUnsaved().map(({ event, n }) => [event.id, n]))
	const held = new Set(places.keys())
	const noRoom = new Set<string>()
	return pending.flatMap((event, i) => {
		if (held.has(event.id)) return []
		// One change can be in parts: another kind of thing is a new one, with the old one taken off.
		// Half of that would show other tabs both, so it's all or none. They're all from one moment.
		const parts = pending.filter(({ id, at }) => at === event.at && !held.has(id))
		if (parts[0] === event && parts.length > 1 && !hasRoomFor(parts)) noRoom.add(event.at)
		if (noRoom.has(event.at)) return [event.id]
		const taken = [...places.values()]
		// A smaller one made later may have had room when this didn't. It may need this one before it.
		const after = pending.slice(i).find(({ id }) => places.has(id))
		const next = after && places.get(after.id)
		const last = Math.max(0, ...taken.filter((n) => next === undefined || n < next))
		const n = next === undefined ? last + 1 : (last + next) / 2
		if (!write(UNSAVED_PREFIX + event.id, { n, event, had } satisfies Unsaved)) return [event.id]
		places.set(event.id, n)
		return []
	})
}

/**
 * Records where the server has got to and what's still unsaved, and lets go of `settled` events:
 * ones the server has saved, or that it never will. Returns the same as keepUnsaved.
 */
export function keepCopy(mark: string | null, copy: Copy, settled: ReadonlySet<string>): string[] {
	// Linking back to an earlier list brings back what was let go with it.
	const letGo = readLetGo()
	const back = eventsIn(copy).filter((event) => letGo.delete(event.id))
	if (back.length) write(LET_GO_KEY, [...letGo])
	const noRoom = keepUnsaved(copy.pending, copy.confirmed.length)
	keepForOld(copy)
	keepSaved(mark, copy)
	for (const id of settled) remove(UNSAVED_PREFIX + id)
	return noRoom
}

/** Lets go of unsaved changes that are never to be sent, in every tab. */
export function letGoOf(ids: readonly string[]) {
	if (!ids.length) return
	const letGo = readLetGo()
	for (const id of ids) letGo.set(id, 'never')
	// First, so that a tab that still has one can't bring it back.
	write(LET_GO_KEY, [...letGo])
	for (const id of ids) remove(UNSAVED_PREFIX + id)
}

/** Takes note of what tabs on the first version have done to the copy they share. */
export function noticeOldTabs() {
	const mark = readMark()
	if (mark === undefined) return
	const own = readList<Own>(OWN_KEY)
	const old = attempt(() => localStorage.getItem(OLD_KEY), undefined)
	// First time on this version: keep a copy of the list before anything can write over it.
	if (!own && mark === null && old) keepSaved(null, { ...readSaved(), pending: [] })
	// Deleted or linked there. It can't be told which, so only what was saved is let go.
	if (own?.shared && own.mark === mark && old === null) clearCopy(new Set(), 'left')
}

/**
 * Calls back when another tab changes the copy. Returns a way to stop. Another tab can add or
 * remove hundreds of unsaved events in a row, and reading the copy means reading them all, so
 * those get one call between them. Waiting loses nothing: each is already stored under its key.
 */
export function onOtherTab(changed: () => void) {
	let gathering: ReturnType<typeof setTimeout> | undefined
	const callBack = () => {
		clearTimeout(gathering)
		gathering = undefined
		changed()
	}
	const listen = ({ key, newValue }: StorageEvent) => {
		if (key === OLD_KEY && newValue) {
			// By now this tab may have written over what a tab on the first version wrote.
			const old = attempt(() => JSON.parse(newValue) as Old, null)
			if (!old?.by) keepUnsaved(newIn(old))
		}
		if (key === null || key === OLD_KEY || key === OWN_KEY || key === MARK_KEY) callBack()
		else if (key.startsWith(UNSAVED_PREFIX)) gathering ??= setTimeout(callBack, GATHER_MS)
	}
	window.addEventListener('storage', listen)
	return () => {
		clearTimeout(gathering)
		window.removeEventListener('storage', listen)
	}
}

/**
 * Calls back with what another tab has shown or put away since, so that nobody is asked twice about
 * the same words. Only what has changed: this tab may have some that there was no room to store.
 */
export function onLeftOutElsewhere(changed: (gone: LeftOut[], more: LeftOut[]) => void) {
	const listen = ({ key, oldValue, newValue }: StorageEvent) => {
		if (key !== LEFT_OUT_KEY) return
		const [before, now] = [oldValue, newValue].map((words) =>
			attempt(() => (JSON.parse(words ?? '[]') ?? []) as LeftOut[], []),
		) as [LeftOut[], LeftOut[]]
		changed(without(before, now), without(now, before))
	}
	window.addEventListener('storage', listen)
	return () => window.removeEventListener('storage', listen)
}

/** Those that aren't in `others`, going by what they say. */
export function without(all: readonly LeftOut[], others: readonly LeftOut[]): LeftOut[] {
	const there = new Set(others.map((each) => JSON.stringify(each)))
	return all.filter((each) => !there.has(JSON.stringify(each)))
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
 *
 * Something else can answer in the server's place, such as a Wi-Fi sign-in page, and a page's own
 * `ok` is true. That fails instead, and is thrown as it came, so a refusal still looks like one.
 */
export function leaveSpace<T extends { ok: boolean }>(
	leave: () => Promise<T>,
	{ takeUnsaved = false } = {},
): Promise<T> {
	const before = readCopy()
	const recorded = [...before.confirmed, ...(readList<Copy>(OLD_KEY)?.confirmed ?? [])]
	const going = new Set((takeUnsaved ? recorded : eventsIn(before)).map((event) => event.id))
	return oneTabAtATime(async () => {
		const result = await leave()
		if (result instanceof Response || typeof result?.ok !== 'boolean') throw result
		if (result.ok) clearCopy(going, takeUnsaved ? 'left' : 'deleted')
		return result
	})
}

function clearCopy(going: ReadonlySet<string>, how: LetGo) {
	const { confirmed, pending } = readCopy()
	const staying = pending.filter((event) => !going.has(event.id))
	// Added to what earlier clears let go: a tab from before them may still write that back.
	const letGo = readLetGo()
	for (const id of [...going, ...confirmed.map((event) => event.id)]) letGo.set(id, how)
	for (const event of staying) letGo.delete(event.id)

	keepUnsaved(staying)
	// Before the mark, so that a tab that sees the new mark knows what went.
	write(LET_GO_KEY, [...letGo])
	write(MARK_KEY, crypto.randomUUID())
	remove(OWN_KEY)
	remove(OLD_KEY)
	keepLeftOut([])
	for (const id of going) remove(UNSAVED_PREFIX + id)
}
