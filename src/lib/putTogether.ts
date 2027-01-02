import { calibrate } from '@/core/calibration'
import { type LeftOut, mendCrossing } from '@/core/crossed'
import { apply, goalsIn, goalsMadeBy } from '@/core/journal'
import type { NudgeEvent } from '@/core/types'
import { dropOldPicks, type Refused, safeReplay, standsAlone, unsavedOn } from './unsaved'

/**
 * Puts together what this tab has with what's in storage, and with the server's list when that has
 * just come. Nothing here reads or writes anything, not even the time: useJournal.ts does all that.
 *
 * First every unsaved change goes in one group (`sortChanges`), and everything after goes by those.
 *
 * Then one rule does the rest. Each unsaved change says how much of the list it has been put right
 * with, by naming the last saved change that was there (`rightTo`). If the list has moved on since,
 * the change is compared with what came after, as two devices would be (core/crossed.ts). Whatever
 * can't be put back is shown. It names a change rather than counting them, as a change is only ever on
 * its own list: on another, it can't be mistaken for a place.
 *
 * Four things can't be told from the changes themselves, so they're kept with them: which list this is
 * (`mark`), what had no room in storage (`onlyHere`), whether the stored list is an old one that
 * couldn't be replaced (`wrote`), and whether an old tab wrote it (`putRight`).
 */

export interface Copy {
	seq: number
	confirmed: NudgeEvent[]
	pending: NudgeEvent[]
}

/** The last saved change that was there, or null if none was. Undefined if that's not known. */
export type RightTo = string | null | undefined

/** What one tab has. */
export interface Here extends Copy {
	/** Which list this is. It changes when this browser's copy is cleared. Undefined if it can't say. */
	mark: string | null | undefined
	rightTo: ReadonlyMap<string, RightTo>
	/** Unsaved changes there was no room to store, so no other tab can know of them. */
	onlyHere: ReadonlySet<string>
	/**
	 * How far the stored list had got when this tab last wrote one. If there was no room, it's an old
	 * list that this tab has gone past, even if it's longer. So it's only taken once it has moved on.
	 */
	wrote: number | null
}

/** What every tab can see. */
export interface Stored extends Copy {
	mark: string | null | undefined
	rightTo: ReadonlyMap<string, RightTo>
	/**
	 * The unsaved changes that whoever wrote the list has put right with all of it. Null if a tab on the
	 * version before this one wrote it: that puts nothing right, not even what it saves.
	 */
	putRight: ReadonlySet<string> | null
	letGo: ReadonlyMap<string, 'deleted' | 'left' | 'never'>
}

export interface Server {
	seq: number
	confirmed: NudgeEvent[]
	/** What was left behind on a list that this browser may have been linked back to since. */
	left: NudgeEvent[]
}

/**
 * - `mine`: this tab has it, and it isn't saved.
 * - `another tab’s`: it's only in storage, and about something on this list.
 * - `waiting`: the same, but about something this tab hasn't heard of yet.
 * - `saved`: it's on the list now.
 * - `let go`: someone has dealt with it, and it's never to be sent.
 * - `not for this list`: it's about something on a list this browser has left.
 */
export type Group = 'mine' | 'another tab’s' | 'waiting' | 'saved' | 'let go' | 'not for this list'

export interface PutTogether {
	/** What this tab has now. `onlyHere` and `wrote` are as they were, until it's stored. */
	next: Here
	groups: ReadonlyMap<string, Group>
	/** What to show, as there was nowhere to put it back. */
	leftOut: LeftOut[]
	/** Never to be sent. Each has been put right or shown, or is for another list. */
	letGo: string[]
	/** Whether this browser was moved to another list, or this one was deleted. */
	isOtherList: boolean
	/** Whether something was put right, which the other tabs needn't do again then. */
	hasPutRight: boolean
}

const idsOf = (events: readonly NudgeEvent[]) => new Set(events.map(({ id }) => id))

/** The list as far as anyone here knows. */
interface List {
	seq: number
	confirmed: NudgeEvent[]
	/** Whether it's from a tab on the version before this one, which puts nothing right. */
	isByOld: boolean
	/** Saved once, and to be saved again, as the server has lost them. */
	goingBack: NudgeEvent[]
	/** What was left behind on it before, to go back after everything else. */
	left: NudgeEvent[]
	/** Whether the server has just said so. Otherwise another tab can have heard of more. */
	isSure: boolean
}

function newestList(here: Here, stored: Stored, server?: Server): List {
	if (server) {
		// With nothing on it that isn't here, it's a new list after the cookies were cleared, say. So
		// what was saved goes back. Another tab may have started to, so part can be there already.
		const held = idsOf([...here.confirmed, ...here.pending, ...stored.pending])
		const saved = idsOf(server.confirmed)
		const gone = here.confirmed.filter(({ id }) => !saved.has(id))
		const isLost = gone.length > 0 && server.confirmed.every(({ id }) => held.has(id))
		const back = { goingBack: isLost ? gone : [], left: isLost ? server.left : [] }
		return { seq: server.seq, confirmed: server.confirmed, isByOld: false, ...back, isSure: true }
	}
	// A tab with nothing saved takes a list that has some, even from a copy that says it's at the
	// start. Otherwise an empty server could wipe the only copy.
	const isAhead = stored.seq > here.seq || (!here.confirmed.length && stored.confirmed.length > 0)
	const isNewer = isAhead && stored.seq !== here.wrote
	const { seq, confirmed } = isNewer ? stored : here
	return {
		seq,
		confirmed,
		isByOld: isNewer && !stored.putRight,
		goingBack: [],
		left: [],
		isSure: false,
	}
}

/** Puts every unsaved change in the one group it belongs to. */
function sortChanges(here: Here, stored: Stored, list: List): Map<string, Group> {
	const { confirmed, goingBack } = list
	const saved = idsOf(confirmed)
	const mine = idsOf(here.pending)
	const isLetGo = ({ id }: NudgeEvent) => stored.letGo.get(id) === 'never'
	const all = [...here.pending, ...stored.pending]
	const going = unsavedOn(confirmed, [...goingBack, ...all.filter((e) => !isLetGo(e))])
	const { goals } = safeReplay([...confirmed, ...going])
	const isOnList = idsOf([...confirmed, ...going])
	// Two tabs can each have made something else of the same thing, and only the first fits. What the
	// other one made has still been heard of, and so has whatever was done with it since.
	const isHeardOf = new Set(Object.keys(goals))
	for (const event of all) {
		if (isLetGo(event)) continue
		const makes = goalsMadeBy(event)
		if (goalsIn(event).every((id) => isHeardOf.has(id) || makes.includes(id)))
			for (const id of makes) isHeardOf.add(id)
	}
	const groupOf = (event: NudgeEvent): Group => {
		if (saved.has(event.id)) return 'saved'
		if (isLetGo(event)) return 'let go'
		if (mine.has(event.id)) return 'mine'
		if (goalsIn(event).every((id) => isHeardOf.has(id))) return 'another tab’s'
		// It was made on a list that isn't this one. One that doesn't say can only be from before this
		// version, and that never clears them away.
		const rightTo = stored.rightTo.get(event.id)
		const isFromHere = rightTo === null || isOnList.has(rightTo ?? '')
		return list.isSure && !isFromHere ? 'not for this list' : 'waiting'
	}
	return new Map(all.map((event) => [event.id, groupOf(event)]))
}

/** As much as fits of `events`, on top of `start`. */
const on = (start: NudgeEvent[], events: NudgeEvent[]) => [...start, ...unsavedOn(start, events)]

/** Two sides that didn't know of each other, as lists of changes. */
interface Sides {
	/** What both had. */
	before: NudgeEvent[]
	mine: NudgeEvent[]
	theirs: NudgeEvent[]
}

/** What a new change needs, when something has to be put back. */
export interface Making {
	now: Date
	newId: () => string
}

/** Puts back what the two sides would have lost in `after`, and lists what it can't. */
function mend(after: NudgeEvent[], { before, mine, theirs }: Sides, making: Making) {
	const state = safeReplay(after)
	return mendCrossing(
		{
			before: safeReplay(before),
			mine: safeReplay(mine),
			theirs: safeReplay(theirs),
			after: state,
		},
		{ ...making, calibration: calibrate(state) },
	)
}

/**
 * This tab's unsaved changes with what's stored for every tab, in the order that all of them will
 * have it. One of this tab's that had no room goes just before the next one that did, or last.
 */
function inOrder(mine: NudgeEvent[], stored: NudgeEvent[]): NudgeEvent[] {
	const isStored = idsOf(stored)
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

/**
 * How much of the list someone had when they made `change`, if it had been put right with `length` of
 * it. They also had whatever it's about, even if that was saved later.
 */
function lengthWith(change: NudgeEvent, list: NudgeEvent[], length: number): number {
	let state = safeReplay(list.slice(0, length))
	for (let now = length; now < list.length; now++) {
		if (apply(state, change).ok) return now
		const then = apply(state, list[now] as NudgeEvent)
		if (then.ok) state = then.state
	}
	return length
}

/** What's left of a tab's changes when this browser has moved to another list. */
function onOtherList(here: Here, stored: Stored): PutTogether {
	const { pending } = here
	const staying = standsAlone(pending.filter(({ id }) => !stored.letGo.has(id)))
	const stays = idsOf(staying)
	const groupOf = ({ id }: NudgeEvent) => (stays.has(id) ? 'mine' : 'not for this list')
	return {
		next: {
			...{ seq: 0, confirmed: [], pending: staying, mark: stored.mark, wrote: null },
			rightTo: new Map(staying.map(({ id }) => [id, null])),
			onlyHere: new Set([...here.onlyHere].filter((id) => stays.has(id))),
		},
		groups: new Map(pending.map((event) => [event.id, groupOf(event)])),
		leftOut: [],
		letGo: pending.flatMap(({ id }) => (stays.has(id) ? [] : [id])),
		isOtherList: true,
		hasPutRight: false,
	}
}

/** Finds where a change is on the list, counting it. 0 is before all of it, and -1 is nowhere. */
function finder(confirmed: NudgeEvent[]) {
	const places = new Map(confirmed.map(({ id }, i) => [id, i + 1]))
	return (rightTo: RightTo) => (rightTo === null ? 0 : (places.get(rightTo ?? '') ?? -1))
}

interface Mended {
	events: NudgeEvent[]
	leftOut: LeftOut[]
	/** Whether the two sides had to be compared. */
	isCompared: boolean
}
type Fits = (events: NudgeEvent[], onto: NudgeEvent[]) => NudgeEvent[]
type PutRight = (events: NudgeEvent[], onto: NudgeEvent[], sides: Sides) => Mended

/** `events` on top of `onto`, with what the two sides would have lost put back or listed. */
const puttingRight =
	(fits: Fits, making: Making): PutRight =>
	(events, onto, sides) => {
		const kept = fits(events, onto)
		const mended = mend([...onto, ...kept], sides, making)
		return { events: [...kept, ...mended.events], leftOut: mended.leftOut, isCompared: true }
	}

/**
 * This tab's own changes, put right with what has been saved since. `place` is how much of the list
 * each had before. Those furthest behind go first, each time up to where the next ones are.
 *
 * For example, this tab has the list [dumped] and types why it matters, with no connection. A phone
 * then saves another reason. They're compared like this. There's only room for one, so this tab's
 * stays and the phone's is shown in the box:
 *
 *     before  [dumped]                    both had this
 *     mine    [dumped, this tab's why]    with only what was done here
 *     theirs  [dumped, the phone's why]   with only what was done there
 *     after   [dumped, the phone's why, this tab's why]
 */
function withNews(
	here: Here,
	{ confirmed, isByOld }: List,
	groups: ReadonlyMap<string, Group>,
	place: ReadonlyMap<string, number>,
	fits: Fits,
	putRight: PutRight,
): Mended {
	const saved = idsOf(confirmed)
	const isOwn = idsOf([...here.confirmed, ...here.pending])
	// One of this tab's can have been saved with no answer, and then had another tab's put before it. On
	// the list it's the other way round, so the other one stands, and this one has to be told.
	const firstLeft = here.pending.findIndex(({ id }) => !saved.has(id))
	const hasSwapped = idsOf(firstLeft < 0 ? [] : here.pending.slice(firstLeft))
	const places = [...new Set(place.values())].sort((a, b) => a - b)
	let events = here.pending
	let leftOut: LeftOut[] = []
	let isCompared = false
	for (const [i, from] of places.entries()) {
		const onto = confirmed.slice(0, places[i + 1] ?? confirmed.length)
		const isAhead = ({ id }: NudgeEvent) => (place.get(id) ?? from) > from
		// The server only takes a save from someone who has all of the list so far. So whoever saved one
		// of these has put right what came before it, unless that was an old tab.
		const isToDo = (event: NudgeEvent) => !isAhead(event) && (isByOld || !saved.has(event.id))
		const isNews = onto
			.slice(Math.max(from, 0))
			.some(({ id }) => !isOwn.has(id) || hasSwapped.has(id))
		// Another tab can have let go of something that one of these was about. It knew of the others, and
		// has dealt with them, but nobody has with one there was no room to store.
		const isLost = (event: NudgeEvent, _: number, all: NudgeEvent[]) =>
			groups.get(event.id) === 'mine' &&
			here.onlyHere.has(event.id) &&
			all.some(({ id }) => groups.get(id) === 'let go') &&
			!fits(all, onto).includes(event)
		if (!events.some(isNews ? isToDo : isLost)) continue

		// Nowhere on this list means it was made on top of what this tab had, which was another one.
		const start = from < 0 ? here.confirmed : confirmed.slice(0, from)
		const firstToDo = events.findIndex(isToDo)
		const firstNews = onto.findIndex(({ id }) => !isOwn.has(id))
		const isSavedByOld = ({ id }: NudgeEvent, at: number) =>
			isByOld && at > firstNews && place.has(id)
		// Not what was saved after one that nobody else could see: that one now goes on top of it. Nor
		// one that nobody else has heard of, if what it's about has been let go of.
		const lost = idsOf(events.filter(isLost))
		const both = [...events.slice(0, firstToDo), ...events.filter(isAhead)].filter(
			({ id }) => !lost.has(id),
		)
		const mended = putRight(events, onto, {
			before: on(start, both),
			mine: on(start, events),
			// Without what an old tab saved on top of what someone else typed. With all that both had, even
			// what was saved further on than this goes: without it, they'd seem to have gone back on it.
			theirs: on(
				on(
					[],
					onto.filter((event, at) => !isSavedByOld(event, at)),
				),
				both,
			),
		})
		events = mended.events
		leftOut = [...leftOut, ...mended.leftOut]
		isCompared = true
	}
	return { events, leftOut, isCompared }
}

interface Others {
	confirmed: NudgeEvent[]
	/** Everything that's stored, and of that what only other tabs have. */
	stored: NudgeEvent[]
	theirs: NudgeEvent[]
	/** How much of the list each of theirs was made with. */
	lengthOf: (event: NudgeEvent) => number
	/** Whether this tab has something they can't have known of: new, or with no room to store it. */
	isUnknown: boolean
}

/**
 * This tab's changes and then the other tabs'. Those had all that's stored when they were made, and
 * the list as far as each was put right with.
 */
function withOtherTabs(mine: NudgeEvent[], others: Others, putRight: PutRight): Mended {
	const { confirmed, stored, theirs, lengthOf, isUnknown } = others
	const lots = new Map<number, NudgeEvent[]>()
	for (const event of theirs) {
		const length = lengthOf(event)
		lots.set(length, [...(lots.get(length) ?? []), event])
	}
	const isStored = idsOf(stored)
	let events = mine
	let leftOut: LeftOut[] = []
	let isCompared = false
	for (const [length, lot] of [...lots].sort(([a], [b]) => a - b)) {
		if (length === confirmed.length && !isUnknown) {
			// In the order they're stored in, as an earlier one may only have had room later.
			const isHere = idsOf([...events, ...lot])
			events = inOrder(
				events,
				stored.filter(({ id }) => isHere.has(id)),
			)
			continue
		}
		// They had whatever theirs are about. That can have been saved with no answer here, and no room to
		// store it, so that only this tab still has it as unsaved.
		const isAbout = new Set(lot.flatMap(goalsIn))
		const made = events.map((e) => goalsMadeBy(e).some((id) => isAbout.has(id))).lastIndexOf(true)
		const shared = events.filter(({ id }, at) => isStored.has(id) || at <= made)
		const isTheirs = idsOf([...shared, ...lot])
		const had = stored.filter(({ id }) => isTheirs.has(id))
		const notStored = shared.filter(({ id }) => !isStored.has(id))
		const start = confirmed.slice(0, length)
		const mended = putRight(inOrder(events, had), confirmed, {
			before: on(start, shared),
			mine: on(confirmed, events),
			theirs: on(start, [...notStored, ...had]),
		})
		events = mended.events
		leftOut = [...leftOut, ...mended.leftOut]
		isCompared = true
	}
	return { events, leftOut, isCompared }
}

export function putTogether(
	here: Here,
	stored: Stored,
	refused: Refused,
	making: Making,
	server?: Server,
): PutTogether {
	const mark = stored.mark === undefined ? here.mark : stored.mark
	// Only a new mark means it was cleared. Storage going missing is no reason to let go.
	if (mark && here.mark !== undefined && mark !== here.mark) return onOtherList(here, stored)

	const list = newestList(here, stored, server)
	// By far the most often, with each tap: nothing has changed, and there's no need to read it all.
	const mineOnly = new Map(here.pending.map(({ id }): [string, Group] => [id, 'mine']))
	const isSame =
		!server &&
		!refused.size &&
		list.confirmed === here.confirmed &&
		stored.pending.every(({ id }) => mineOnly.has(id)) &&
		here.pending.every(({ id }) => !stored.letGo.has(id))
	if (isSame) {
		const nothing = { leftOut: [], letGo: [], isOtherList: false, hasPutRight: false }
		return { next: { ...here, mark }, groups: mineOnly, ...nothing }
	}
	const { seq, confirmed, goingBack, left } = list
	const last = confirmed.at(-1)?.id ?? null
	const groups = sortChanges(here, stored, list)
	const theirs = stored.pending.filter(({ id }) => groups.get(id) === 'another tab’s')
	const fits: Fits = (events, onto) =>
		unsavedOn(
			onto,
			dropOldPicks(
				onto,
				events.filter(({ id }) => groups.get(id) !== 'let go'),
				refused,
			),
		)

	const putRight = puttingRight(fits, making)

	const placeOn = finder(confirmed)
	const storedLength = placeOn(stored.confirmed.at(-1)?.id)
	/** How much of the list a stored change has been put right with, by anyone. -1 if nobody knows. */
	const placeStored = (id: string) =>
		Math.max(placeOn(stored.rightTo.get(id)), stored.putRight?.has(id) ? storedLength : -1)
	const placeHere = ({ id }: NudgeEvent): [string, number] => {
		const rightTo = here.rightTo.get(id)
		const place = rightTo === undefined ? confirmed.length : placeOn(rightTo)
		return [id, Math.max(place, placeStored(id))]
	}
	const own = withNews(here, list, groups, new Map(here.pending.map(placeHere)), fits, putRight)
	const mine = own.events.filter(({ id }) => groups.get(id) !== 'let go')
	// Nor can they have known of what has only just been put back.
	const isStored = idsOf(stored.pending)
	const isUnknown = mine.some(
		({ id }) => !isStored.has(id) && (here.onlyHere.has(id) || !mineOnly.has(id)),
	)
	const lengthOf = (event: NudgeEvent) => {
		const place = placeStored(event.id)
		return place < 0 ? confirmed.length : lengthWith(event, confirmed, place)
	}
	const others = { confirmed, stored: stored.pending, theirs, lengthOf, isUnknown }
	const both = withOtherTabs(mine, others, putRight)
	const pending = fits([...goingBack, ...both.events, ...left], confirmed)

	const stays = idsOf(pending)
	const isDone = ({ id }: NudgeEvent) => {
		const group = groups.get(id)
		return (
			group === 'not for this list' ||
			((group === 'mine' || group === 'another tab’s') && !stays.has(id))
		)
	}
	const rightTo = ({ id }: NudgeEvent): [string, RightTo] => {
		const was = stored.rightTo.get(id)
		// Made on more of the list than this tab has heard of. It keeps its place for when it has.
		const isUnheard = typeof was === 'string' && !list.isSure && placeOn(was) < 0
		return [id, isUnheard && groups.get(id) === 'another tab’s' ? was : last]
	}
	return {
		next: { ...here, mark, seq, confirmed, pending, rightTo: new Map(pending.map(rightTo)) },
		groups,
		leftOut: [...own.leftOut, ...both.leftOut],
		letGo: [...idsOf([...here.pending, ...stored.pending].filter(isDone))],
		isOtherList: false,
		hasPutRight: own.isCompared || both.isCompared,
	}
}
