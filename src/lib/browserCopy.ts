import type { LeftOut } from '@/core/crossed'
import { goalsIn, goalsMadeBy } from '@/core/journal'
import type { NudgeEvent } from '@/core/types'
import type { Copy, RightTo, Stored } from './putTogether'
import { standsAlone } from './unsaved'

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

interface Own {
	/** The mark it was written under. */
	mark: string | null
	/** Whether OLD_KEY was there too. If it has gone since, a tab on the first version cleared it. */
	shared: boolean
	seq: number
	confirmed: NudgeEvent[]
	/** The ids of Stored.putRight. Not there if a tab on the version before this one wrote it. */
	putRight?: string[]
}

interface Unsaved {
	/** Puts events in the order they were made. */
	n: number
	event: NudgeEvent
	/** How much of the list it had been put right with when it was stored (putTogether.ts). */
	rightTo?: RightTo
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

const storedLetGo = () => new Map(read<[string, LetGo][]>(LET_GO_KEY) ?? [])
/** Those there was no room to tell the other tabs of yet. */
let letGoHere = new Map<string, LetGo>()
/** Everything let go each time the copy was cleared, less any that is back on the list. */
export const readLetGo = () => new Map([...storedLetGo(), ...letGoHere])

function keepLetGo(letGo: Map<string, LetGo>) {
	write(LET_GO_KEY, [...letGo])
	const stored = storedLetGo()
	letGoHere = new Map([...letGo].filter(([id, how]) => stored.get(id) !== how))
}

const eventsIn = (copy: Copy | null) => (copy ? [...copy.confirmed, ...copy.pending] : [])

/** Saved events, and where the server had got to. */
function readSaved(): Pick<Own, 'seq' | 'confirmed' | 'putRight'> {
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
	// The other tabs have to hear first, or each would store again what this one takes away, for ever.
	if (letGoHere.size) keepLetGo(letGo)
	return attempt(() => Object.keys(localStorage), [])
		.filter((key) => key.startsWith(UNSAVED_PREFIX))
		.flatMap((key) => {
			const entry = read<Unsaved>(key)
			if (entry && !letGo.has(entry.event.id)) return [entry]
			// Put back by a tab that hadn't noticed the copy was cleared.
			if (!entry || !letGoHere.has(entry.event.id)) remove(key)
			return []
		})
		.sort((a, b) => a.n - b.n)
}

/** What's under OLD_KEY. Tabs on the first version don't say who wrote it. */
interface Old extends Copy {
	by?: string
}

export function readCopy(): Stored {
	const { seq, confirmed, putRight } = readSaved()
	const unsaved = readUnsaved()
	const old = readList<Old>(OLD_KEY)
	const fromOld = newIn(old)
	// There can have been room for the whole list and not for one change, if it took the place of another.
	const all = old?.by ? (old.confirmed.at(-1)?.id ?? null) : undefined
	return {
		...{ mark: readMark(), seq, confirmed, letGo: readLetGo() },
		pending: [...fromOld, ...unsaved.map(({ event }) => event)],
		rightTo: new Map([
			...fromOld.map(({ id }) => [id, all] as const),
			...unsaved.map(({ event, rightTo }) => [event.id, rightTo] as const),
		]),
		putRight: putRight ? new Set(putRight) : null,
	}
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

/** Stores what's saved, without what isn't yet. That has been put right with it, as far as it goes. */
export function keepSaved(
	mark: string | null,
	{ seq, confirmed, pending }: Copy,
	rightTo: ReadonlyMap<string, RightTo> = new Map(),
) {
	const shared = attempt(() => localStorage.getItem(OLD_KEY) !== null, false)
	const last = confirmed.at(-1)?.id ?? null
	const putRight = pending.flatMap(({ id }) => (rightTo.get(id) === last ? [id] : []))
	write(OWN_KEY, { mark, shared, seq, confirmed, putRight } satisfies Own)
}

/** Under a key that no tab listens to: storing some of them would set the others off. */
function hasRoomFor(events: NudgeEvent[]) {
	const each = { key: UNSAVED_PREFIX, n: Number.MAX_SAFE_INTEGER, rightTo: 'x'.repeat(40) }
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
export function keepUnsaved(
	pending: NudgeEvent[],
	rightTo: ReadonlyMap<string, RightTo> = new Map(),
): string[] {
	const places = new Map(readUnsaved().map(({ event, n }) => [event.id, n]))
	const held = new Set(places.keys())
	const noRoom = new Set<string>()
	const notStored: string[] = []
	// A later change to something new may be small enough to fit when that wasn't. But if this page
	// were closed, it would have nothing to go on, and nobody would ever see it.
	const madeHereOnly = new Set<string>()
	const needsRoom = (event: NudgeEvent) => goalsIn(event).some((id) => madeHereOnly.has(id))
	const leave = (event: NudgeEvent) => {
		notStored.push(event.id)
		for (const id of goalsMadeBy(event)) madeHereOnly.add(id)
	}
	for (const [i, event] of pending.entries()) {
		if (held.has(event.id)) continue
		// One change can be in parts: another kind of thing is a new one, with the old one taken off.
		// Half of that would show other tabs both, so it's all or none. They're all from one moment.
		const parts = pending.filter(({ id, at }) => at === event.at && !held.has(id))
		if (parts[0] === event && (parts.some(needsRoom) || (parts.length > 1 && !hasRoomFor(parts))))
			noRoom.add(event.at)
		if (noRoom.has(event.at)) {
			leave(event)
			continue
		}
		const taken = [...places.values()]
		// A smaller one made later may have had room when this didn't. It may need this one before it.
		const after = pending.slice(i).find(({ id }) => places.has(id))
		const next = after && places.get(after.id)
		const last = Math.max(0, ...taken.filter((n) => next === undefined || n < next))
		const n = next === undefined ? last + 1 : (last + next) / 2
		const entry: Unsaved = { n, event, rightTo: rightTo.get(event.id) }
		if (write(UNSAVED_PREFIX + event.id, entry)) places.set(event.id, n)
		else leave(event)
	}
	return notStored
}

/**
 * Records where the server has got to and what's still unsaved, and lets go of `settled` events:
 * ones the server has saved, or that it never will. Returns the same as keepUnsaved.
 */
export function keepCopy(
	mark: string | null,
	copy: Copy,
	settled: ReadonlySet<string>,
	rightTo?: ReadonlyMap<string, RightTo>,
): string[] {
	// Linking back to an earlier list brings back what was let go with it.
	const letGo = readLetGo()
	const back = eventsIn(copy).filter((event) => letGo.delete(event.id))
	if (back.length) keepLetGo(letGo)
	const noRoom = keepUnsaved(copy.pending, rightTo)
	keepForOld(copy)
	keepSaved(mark, copy, rightTo)
	for (const id of settled) remove(UNSAVED_PREFIX + id)
	return noRoom
}

/**
 * Tidies away what's stored as unsaved though the list in storage has it. A tab that was behind can
 * put one back just after another tab got it saved, and nobody need ask the server again after that.
 */
export function tidySaved({ confirmed, pending }: Copy) {
	if (!pending.length) return
	const saved = new Set(confirmed.map(({ id }) => id))
	for (const { id } of pending) if (saved.has(id)) remove(UNSAVED_PREFIX + id)
}

/** Lets go of unsaved changes that are never to be sent, in every tab. */
export function letGoOf(ids: readonly string[]) {
	if (!ids.length) return
	const letGo = readLetGo()
	for (const id of ids) letGo.set(id, 'never')
	// First, so that a tab that still has one can't bring it back.
	keepLetGo(letGo)
	for (const id of ids) remove(UNSAVED_PREFIX + id)
	// That may have made the room for it.
	if (letGoHere.size) keepLetGo(letGo)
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
 * were here when this was called, unless `takeUnsaved` takes them along. Later ones come along as
 * well. But only what needs nothing from the old list can: changes to what was on it always go.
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
	// Changes to what was on this list mean nothing on another, so they never stay behind.
	const staying = standsAlone(pending.filter((event) => !going.has(event.id)))
	// Added to what earlier clears let go: a tab from before them may still write that back.
	const letGo = readLetGo()
	const left = [...confirmed, ...pending].map((event) => event.id)
	for (const id of [...going, ...left]) letGo.set(id, how)
	for (const event of staying) letGo.delete(event.id)

	keepUnsaved(staying)
	// Before the mark, so that a tab that sees the new mark knows what went.
	keepLetGo(letGo)
	const mark = crypto.randomUUID()
	const isMarked = write(MARK_KEY, mark)
	remove(OWN_KEY)
	remove(OLD_KEY)
	keepLeftOut([])
	const stays = new Set(staying.map((event) => event.id))
	for (const id of [...going, ...left]) if (!stays.has(id)) remove(UNSAVED_PREFIX + id)
	// Storage was full, but that will have made the room. Otherwise the other tabs would never know.
	if (letGoHere.size) keepLetGo(letGo)
	if (!isMarked) write(MARK_KEY, mark)
}
