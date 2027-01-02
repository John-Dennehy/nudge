import type { NoteColour } from '@/components/atoms/NoteSurface'
import {
	couldBecomeDistress,
	isNotMeant,
	type NotMeant,
	saysPlainly,
	setAside,
} from '@/core/distress'
import type { Form } from '@/core/goalForm'
import { thoughtsIn } from '@/core/ideas'
import type { DoingScreen } from '@/core/onScreen'
import type { Reflection } from '@/core/types'

/**
 * What's half typed, and where the person had got to. It lives outside the pages, so it's still
 * there after a look at another page, and in this browser only, so it's there after a reload or a
 * close. Nothing in here is ever sent anywhere.
 *
 * Each tab keeps its own, so two tabs can't write over each other. What a closed tab left behind is
 * taken over by the next one to open.
 *
 * It's only stored as the page is hidden or closed, and never while someone types. Words the help
 * panel would hold back aren't stored at all (ADR 11), nor what looks like the start of some. They
 * stay on the screen, but a reload loses them. The same rules decide it as for "I'm done".
 */

/** Going through what Nudge understood. */
export interface Checking {
	/** The goals on each screen, in order. The first with something still to check is shown. */
	screens: string[][]
	/** The one they're putting right, if any. */
	fixing: string | null
	/** Shown though they've been checked: they went back to these, or their guesses are new. */
	again: string[]
	/** What they've answered here. Anything else that gets checked was on another device or tab. */
	answered: string[]
}

/** Half-finished answers on how something went. */
export interface LookingBack {
	reflection: Reflection
}

/** The last thing they did that could have been a slip (ADR 13). Ids only: the list has the names. */
export interface JustDid {
	goalId: string
	/** The changes it made, in order. */
	did: string[]
	at: number
	/** Its steps that were open then. */
	steps: string[]
	/** What was half typed about it then. */
	forms: Kept['forms']
	/** More that went the same way with one tap, for when several things had failed. */
	others?: { goalId: string; did: string[] }[]
}

/** Where they were when they took something off here, or made it a quick task, to go back to. */
export interface Slipped {
	goalId: string
	checking: Checking
	/** How many steps back home was from there. */
	depth: number
}

/** What it was, and what an undo brought it back as. */
export interface Undid {
	was: string
	now: string
}

/** What's on the screen in place of the notes. */
export type Screen = 'typing' | 'checking' | DoingScreen | null

export interface Kept {
	/** What's in the box for new thoughts. */
	thought: string
	/** True while Nudge reads that. It's never stored, as a reload stops it. */
	isReading: boolean
	screen: Screen
	/** What they're doing or have just done, or the bigger thing they're asked about. */
	about: string | null
	/** Of the note it was on. */
	colour: NoteColour
	justDid: JustDid | null
	/** An undo that isn't saved yet: what it was, and what it came back as. */
	undid: Undid[] | null
	checking: Checking | null
	/** Where an undo goes back to, if the last thing they did was while checking. */
	slipped: Slipped | null
	/** Open forms, by the first id of what they're for. */
	forms: Record<string, Form | undefined>
	lookingBack: Record<string, LookingBack | undefined>
	/** The day they said "Not now" to what had failed, so that it isn't brought up again that day. */
	notToday: string | null
	/** What they say Nudge took the wrong way, in plain letters. It goes through the next time. */
	notMeant: string[]
}

export const NOTHING_KEPT: Kept = {
	thought: '',
	isReading: false,
	screen: null,
	about: null,
	colour: 'yellow',
	justDid: null,
	undid: null,
	checking: null,
	slipped: null,
	forms: {},
	lookingBack: {},
	notToday: null,
	notMeant: [],
}

/** A list can be missing something for a moment while it catches up. Typed words wait for longer. */
export const GONE_MS = 60_000

const PREFIX = 'nudge_half_typed_v1:'
const TAB_KEY = 'nudge_tab_v1'
const LOCK_PREFIX = 'nudge_tab:'
const TAKE_OVER_LOCK = 'nudge_take_over'
/** A reload can start before the page it replaces has quite gone. */
const CLAIM_WAIT_MS = 1000
/** Another tab that went less than this long ago may only be reloading. */
const RELOAD_MS = 1500
/**
 * Without locks, a tab that never said it was closing may still be open. Phones close tabs without
 * a word, though, so after this long it's most likely gone.
 */
const SURELY_GONE_MS = 7 * 24 * 60 * 60_000

const MOMENTS = new Set<Screen>(['done', 'enough', 'isThatAll', 'failed', 'why'])
const A_MOMENT_MS = 60 * 60_000

let kept = NOTHING_KEPT
let tabId = ''
let isOpen = false
/** True once this page is closing for good, rather than being put by for the Back button. */
let isClosing = false
const listeners = new Set<() => void>()

/** Storage can be full or blocked. Everything still works then, until the page is closed. */
function attempt<T>(work: () => T, otherwise: T): T {
	try {
		return work()
	} catch {
		return otherwise
	}
}

const isEmpty = ({ thought, screen, justDid, undid, forms, lookingBack, notToday }: Kept) =>
	!thought.trim() &&
	!notToday &&
	!screen &&
	!justDid &&
	!undid &&
	!Object.values(forms).some(Boolean) &&
	!Object.values(lookingBack).some(Boolean)

/** Without a last thought that's still being typed, if it could be about to become a worrying one. */
function withoutRiskyEnd(words: string, notMeant: NotMeant): string {
	if (/[\n.!?]\s*$/.test(words)) return words
	const { sentence = '', thoughts = [] } = thoughtsIn(words).at(-1) ?? {}
	const risky = [thoughts.at(-1) ?? '', sentence].find(
		(said) => couldBecomeDistress(said) && !isNotMeant(said, notMeant),
	)
	return risky ? words.slice(0, words.lastIndexOf(risky)).trimEnd() : words
}

/** What of it may be stored. */
export function storable(all: Kept): Kept {
	const notMeant = new Set(all.notMeant)
	const fine = (words = '') => withoutRiskyEnd(setAside(words, notMeant).rest, notMeant)
	const isFine = (words = '') => fine(words) === words
	const fineForms = (all: Kept['forms']) =>
		Object.entries(all).flatMap(([id, form]) => {
			if (!form) return []
			const typed = Object.fromEntries(
				Object.entries(form.typed).filter(([, words]) => isFine(words)),
			)
			return [[id, { ...form, typed }] as const]
		})
	const forms = fineForms(all.forms)
	const formsThen = fineForms(all.justDid?.forms ?? {})
	const lookingBack = Object.entries(all.lookingBack).flatMap(([id, looking]) => {
		if (!looking) return []
		const { note, ...reflection } = looking.reflection
		const rest = fine(note)
		return [
			[id, { ...looking, reflection: rest ? { ...reflection, note: rest } : reflection }] as const,
		]
	})
	const keeping: Kept = {
		...all,
		isReading: false,
		thought: fine(all.thought),
		forms: Object.fromEntries(forms),
		justDid: all.justDid && { ...all.justDid, forms: Object.fromEntries(formsThen) },
		lookingBack: Object.fromEntries(lookingBack),
	}
	const words = JSON.stringify([keeping.thought, forms, formsThen, lookingBack])
	return {
		...keeping,
		notMeant: all.notMeant.filter(
			(said) => !saysPlainly(said) && isNotMeant(words, new Set([said])),
		),
	}
}

const forget = (id: string) => attempt(() => localStorage.removeItem(PREFIX + id), undefined)
const write = (id: string, all: Kept, leftAt?: number, isClosed?: boolean) =>
	isEmpty(all)
		? forget(id)
		: attempt(
				() => localStorage.setItem(PREFIX + id, JSON.stringify({ ...all, leftAt, isClosed })),
				undefined,
			)

/** With the time, as it may be closing. The browser can say so before it says the page is hidden. */
const store = () => tabId && write(tabId, storable(kept), Date.now(), isClosing || undefined)

/** Takes back whatever was stored the last time this page was hidden. What's on the screen stays. */
export const forgetStored = () => tabId && forget(tabId)

function show(next: Kept) {
	kept = next
	for (const tell of listeners) tell()
}

/**
 * Changes what's kept. Nothing is stored before the page is hidden. Anything but typing takes back
 * what was stored before, so that words already added or dropped can't come back.
 */
export function keep(change: (before: Kept) => Partial<Kept>, { isTyping = false } = {}) {
	show({ ...kept, ...change(kept) })
	if (document.visibilityState === 'hidden') store()
	else if (!isTyping) forgetStored()
}

export const keptNow = () => kept
export function onKept(tell: () => void) {
	listeners.add(tell)
	return () => void listeners.delete(tell)
}

interface Stored {
	all: Kept
	leftAt: number
	/** It said it was closing for good, or reloading. */
	isClosed: boolean
}

function readStored(id: string): Stored | null {
	return attempt(() => {
		const stored = JSON.parse(localStorage.getItem(PREFIX + id) ?? 'null')
		if (!stored) return null
		const { leftAt = 0, isClosed = false, undid = null, ...all } = stored
		// Before an undo could be of several, this was just the one.
		return { all: { ...NOTHING_KEPT, ...all, undid: undid && [undid].flat() }, leftAt, isClosed }
	}, null)
}

/** One above the other, without any line that's in both. */
function bothThoughts(one: string, other: string) {
	const there = new Set(other.split('\n').map((line) => line.trim()))
	const more = one.split('\n').filter((line) => !there.has(line.trim()))
	return [...more, other].filter((words) => words.trim()).join('\n')
}

/** Gives words back to the box, above anything half typed. */
export const giveBack = (words: string) =>
	keep(({ thought }) => ({ thought: bothThoughts(words, thought), screen: 'typing' }))

/** The words in `thought` without some that have been dealt with. Anything typed since stays. */
export const withoutWords = (thought: string, dealtWith: string) =>
	thought.includes(dealtWith) ? thought.replace(dealtWith, () => '').trim() : thought

/**
 * Puts what a closed tab left in with `mine`. If both have answers about the same thing, its answers
 * are left where they are, for the next tab to open.
 */
export function takeIn(mine: Kept, theirs: Kept): { mine: Kept; left: Kept } {
	/** One that was only open has nothing in it to bring back. */
	const forms = Object.fromEntries(
		Object.entries(theirs.forms).filter(
			([, form]) => form && (form.picked || Object.keys(form.typed).length),
		),
	)
	const isClash = (here: Record<string, unknown>, there: Record<string, unknown>) =>
		Object.keys(there).some((id) => here[id] && !isSame(here[id], there[id]))
	const isLeft = isClash(mine.forms, forms) || isClash(mine.lookingBack, theirs.lookingBack)
	const wasPuttingRight = !isLeft && theirs.screen === 'checking' && theirs.checking?.fixing
	const screen = theirs.thought.trim() && theirs.screen === 'typing' ? 'typing' : null
	return {
		mine: {
			...mine,
			thought: bothThoughts(theirs.thought, mine.thought),
			// Only back to where they were if they were in the middle of saying something.
			screen: mine.screen ?? (wasPuttingRight ? 'checking' : screen),
			checking: mine.checking ?? (wasPuttingRight ? theirs.checking : null),
			justDid: mine.justDid ?? theirs.justDid,
			slipped: mine.justDid ? mine.slipped : theirs.slipped,
			undid: mine.undid ?? theirs.undid,
			notToday: mine.notToday ?? theirs.notToday,
			...(isLeft
				? {}
				: {
						forms: { ...forms, ...mine.forms },
						lookingBack: { ...theirs.lookingBack, ...mine.lookingBack },
					}),
			notMeant: [...new Set([...mine.notMeant, ...theirs.notMeant])],
		},
		left: isLeft
			? { ...NOTHING_KEPT, forms, lookingBack: theirs.lookingBack, notMeant: theirs.notMeant }
			: NOTHING_KEPT,
	}
}

const isSame = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b)

/** Holds this tab's id until it closes, so that others can tell it's open. */
function claim(id: string): Promise<boolean> {
	return new Promise((resolve) => {
		navigator.locks
			.request(LOCK_PREFIX + id, { signal: AbortSignal.timeout(CLAIM_WAIT_MS) }, () => {
				resolve(true)
				return new Promise(() => {})
			})
			.catch(() => resolve(false))
	})
}

function startAsNew() {
	tabId = crypto.randomUUID()
	attempt(() => sessionStorage.setItem(TAB_KEY, tabId), undefined)
}

const storedIds = () =>
	attempt(() => Object.keys(localStorage), [])
		.filter((key) => key.startsWith(PREFIX))
		.map((key) => key.slice(PREFIX.length))

/** Whether the tab with this id has gone. Without locks, all there is to go by is what it stored. */
async function hasGone(id: string): Promise<boolean> {
	if (!navigator.locks) {
		const stored = readStored(id)
		return !stored || stored.isClosed || Date.now() - stored.leftAt > SURELY_GONE_MS
	}
	const { held = [], pending = [] } = await navigator.locks.query()
	return ![...held, ...pending].some(({ name }) => name === LOCK_PREFIX + id)
}

/** Takes over what closed tabs left behind. */
async function takeOver() {
	for (const id of storedIds()) {
		if (id === tabId) continue
		const leftAt = readStored(id)?.leftAt ?? 0
		// One that went after this page opened is most likely reloading, however long that takes.
		// If it was closed, the next page to open picks it up.
		if (leftAt > performance.timeOrigin) continue
		const wait = leftAt + RELOAD_MS - Date.now()
		if (wait > 0) await new Promise((resolve) => setTimeout(resolve, Math.min(wait, RELOAD_MS)))
		if (!(await hasGone(id))) continue
		// From here on there's no waiting, so that without locks another tab can hardly get in between.
		const theirs = readStored(id)?.all
		if (!theirs) {
			forget(id)
			continue
		}
		const { mine, left } = takeIn(kept, theirs)
		// Only with what was stored already. Anything typed here since waits like the rest.
		write(tabId, takeIn(readStored(tabId)?.all ?? NOTHING_KEPT, theirs).mine, Date.now())
		write(id, left, leftAt, true)
		show(mine)
	}
}

/** Brings back what this tab had before a reload, then what closed tabs left. Once per load. */
export function openKept() {
	if (isOpen) return
	isOpen = true
	tabId = attempt(() => sessionStorage.getItem(TAB_KEY), null) ?? ''
	const stored = tabId ? readStored(tabId) : null
	if (stored) {
		const { all, leftAt } = stored
		// It was only reloading, so no other tab should take this.
		write(tabId, all, leftAt)
		// "Done." is for a moment, not for tomorrow morning.
		const isOver = MOMENTS.has(all.screen) && Date.now() - leftAt > A_MOMENT_MS
		show({
			...all,
			screen: isOver ? null : all.screen,
			// Someone can start typing before this runs.
			thought: bothThoughts(all.thought, kept.thought),
		})
	}
	if (!tabId) startAsNew()

	window.addEventListener('pagehide', ({ persisted }) => {
		isClosing = !persisted
		store()
	})
	window.addEventListener('pageshow', () => {
		isClosing = false
	})
	document.addEventListener('visibilitychange', () => {
		if (document.visibilityState === 'hidden') store()
	})
	// Nothing to take is the usual case, and needs no waiting.
	const takeTurn = async () => {
		if (!storedIds().some((id) => id !== tabId)) return
		// One tab at a time, so that it's only taken once.
		if (navigator.locks) await navigator.locks.request(TAKE_OVER_LOCK, takeOver)
		else await takeOver()
	}
	if (!navigator.locks) {
		void takeTurn().catch(() => {})
		return
	}
	void claim(tabId)
		.then((isOurs) => {
			if (isOurs) return
			// A copy of a tab that's still open. From here on, each keeps its own.
			startAsNew()
			return claim(tabId)
		})
		.then(takeTurn)
		.catch(() => {})
}

/** Lets go of answers about a list that isn't here any more. New thoughts stay. */
export function forgetAnswers() {
	openKept()
	keep(({ screen }) => ({
		forms: {},
		lookingBack: {},
		checking: null,
		slipped: null,
		justDid: null,
		undid: null,
		about: null,
		screen: screen === 'typing' ? screen : null,
	}))
}

/** For "Delete everything". A tab that's still open keeps what's on its screen. */
export function forgetAll() {
	show(NOTHING_KEPT)
	for (const id of storedIds()) forget(id)
}
