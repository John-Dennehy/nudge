import { isNotMeant, saysPlainly, setAside } from '@/core/distress'
import type { Form } from '@/core/goalForm'
import type { Reflection } from '@/core/types'

/**
 * What's half typed, and where the person had got to. It lives outside the pages, so it's still
 * there after a look at another page, and in this browser only, so it's there after a reload or a
 * close. Nothing in here is ever sent anywhere.
 *
 * Each tab keeps its own, so two tabs can't write over each other. What a closed tab left behind is
 * taken over by the next one to open.
 *
 * Words the help panel would hold back are never stored (ADR 11). They stay on the screen, but a
 * reload loses them. The same rules decide it as when someone presses "I'm done".
 */

/** Going through what Nudge understood. */
export interface Checking {
	/** The goals still to check on each screen, in order. One that's been checked comes out. */
	screens: string[][]
	/** The one they're putting right, if any. */
	fixing: string | null
	/** One that became another kind of thing, so its new guesses need a look. */
	again: string | null
}

/** Half-finished answers on how something went. */
export interface LookingBack {
	reflection: Reflection
	wantsRetry: boolean
}

export interface Kept {
	/** What's in the box for new thoughts. */
	thought: string
	/** What's on the screen in place of the notes. */
	screen: 'typing' | 'checking' | null
	checking: Checking | null
	/** Open forms, by the first id of what they're for. */
	forms: Record<string, Form | undefined>
	lookingBack: Record<string, LookingBack | undefined>
	/** What they say Nudge took the wrong way, in plain letters. It goes through the next time. */
	notMeant: string[]
}

export const NOTHING_KEPT: Kept = {
	thought: '',
	screen: null,
	checking: null,
	forms: {},
	lookingBack: {},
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
/** Long enough that a phrase typed in one go is only looked at, and stored, once it's whole. */
const PAUSE_MS = 600
/** Another tab that went less than this long ago may only be reloading. */
const RELOAD_MS = 1500

let kept = NOTHING_KEPT
let tabId = ''
let timer: ReturnType<typeof setTimeout> | undefined
let isOpen = false
const listeners = new Set<() => void>()

/** Storage can be full or blocked. Everything still works then, until the page is closed. */
function attempt<T>(work: () => T, otherwise: T): T {
	try {
		return work()
	} catch {
		return otherwise
	}
}

const isEmpty = ({ thought, screen, forms, lookingBack }: Kept) =>
	!thought.trim() &&
	!screen &&
	!Object.values(forms).some(Boolean) &&
	!Object.values(lookingBack).some(Boolean)

/** What of it may be stored. */
export function storable(all: Kept): Kept {
	const notMeant = new Set(all.notMeant)
	const isFine = (words = '') => !setAside(words, notMeant).found.length
	const forms = Object.entries(all.forms).flatMap(([id, form]) => {
		if (!form) return []
		const typed = Object.fromEntries(
			Object.entries(form.typed).filter(([, words]) => isFine(words)),
		)
		return [[id, { ...form, typed }] as const]
	})
	const lookingBack = Object.entries(all.lookingBack).flatMap(([id, looking]) => {
		if (!looking) return []
		const { note, ...reflection } = looking.reflection
		const rest = note && setAside(note, notMeant).rest
		return [
			[id, { ...looking, reflection: rest ? { ...reflection, note: rest } : reflection }] as const,
		]
	})
	const keeping: Kept = {
		...all,
		thought: setAside(all.thought, notMeant).rest,
		forms: Object.fromEntries(forms),
		lookingBack: Object.fromEntries(lookingBack),
	}
	const words = JSON.stringify([keeping.thought, forms, lookingBack])
	return {
		...keeping,
		notMeant: all.notMeant.filter(
			(said) => !saysPlainly(said) && isNotMeant(words, new Set([said])),
		),
	}
}

/** `leftAt` is when this tab went, if it's going. */
function store(leftAt?: number) {
	clearTimeout(timer)
	timer = undefined
	if (!tabId) return
	attempt(() => {
		if (isEmpty(kept)) localStorage.removeItem(PREFIX + tabId)
		else localStorage.setItem(PREFIX + tabId, JSON.stringify({ ...storable(kept), leftAt }))
	}, undefined)
}

function show(next: Kept) {
	kept = next
	for (const tell of listeners) tell()
}

/**
 * Changes what's kept. Typing is stored at the next pause. Anything else goes straight in, so that
 * words already added or dropped can't come back.
 */
export function keep(change: (before: Kept) => Partial<Kept>, { isTyping = false } = {}) {
	show({ ...kept, ...change(kept) })
	clearTimeout(timer)
	if (isTyping) timer = setTimeout(() => store(), PAUSE_MS)
	else store()
}

export const keptNow = () => kept
export function onKept(tell: () => void) {
	listeners.add(tell)
	return () => void listeners.delete(tell)
}

function readStored(id: string): { all: Kept; leftAt: number } | null {
	return attempt(() => {
		const stored = JSON.parse(localStorage.getItem(PREFIX + id) ?? 'null')
		if (!stored) return null
		const { leftAt = 0, ...all } = stored
		return { all: { ...NOTHING_KEPT, ...all }, leftAt }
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

/** Puts in `mine` what there's room for from a tab that has gone, and says what there wasn't. */
export function takeIn(mine: Kept, theirs: Kept): { mine: Kept; left: Kept } {
	const split = <T>(here: Record<string, T | undefined>, there: Record<string, T | undefined>) => {
		const entries = Object.entries(there).filter(([, value]) => value)
		const same = ([id, value]: [string, T | undefined]) =>
			JSON.stringify(here[id]) === JSON.stringify(value)
		const clashes = entries.filter((entry) => here[entry[0]] && !same(entry))
		return {
			both: { ...Object.fromEntries(entries), ...here },
			left: Object.fromEntries(clashes),
		}
	}
	/** One that was only open has nothing in it to bring back. */
	const filledIn = Object.entries(theirs.forms).filter(
		([, form]) => form && (form.picked || Object.keys(form.typed).length),
	)
	const forms = split(mine.forms, Object.fromEntries(filledIn))
	const lookingBack = split(mine.lookingBack, theirs.lookingBack)
	const wasPuttingRight = theirs.screen === 'checking' && theirs.checking?.fixing
	const screen = theirs.thought.trim() && theirs.screen === 'typing' ? 'typing' : null
	return {
		mine: {
			thought: bothThoughts(theirs.thought, mine.thought),
			// Only back to where they were if they were in the middle of saying something.
			screen: mine.screen ?? (wasPuttingRight ? 'checking' : screen),
			checking: mine.checking ?? (wasPuttingRight ? theirs.checking : null),
			forms: forms.both,
			lookingBack: lookingBack.both,
			notMeant: [...new Set([...mine.notMeant, ...theirs.notMeant])],
		},
		left: {
			...NOTHING_KEPT,
			forms: forms.left,
			lookingBack: lookingBack.left,
			notMeant: theirs.notMeant,
		},
	}
}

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

/** Takes over what closed tabs left behind, one tab at a time so that it's only taken once. */
async function takeOver() {
	if (!storedIds().some((id) => id !== tabId)) return
	await navigator.locks.request(TAKE_OVER_LOCK, async () => {
		for (const id of storedIds()) {
			if (id === tabId) continue
			const leftAt = readStored(id)?.leftAt ?? 0
			// One that went after this page opened is most likely reloading, however long that takes.
			// If it was closed, the next page to open picks it up.
			if (leftAt > performance.timeOrigin) continue
			const wait = leftAt + RELOAD_MS - Date.now()
			if (wait > 0) await new Promise((resolve) => setTimeout(resolve, Math.min(wait, RELOAD_MS)))
			const { held = [], pending = [] } = await navigator.locks.query()
			if ([...held, ...pending].some(({ name }) => name === LOCK_PREFIX + id)) continue
			const theirs = readStored(id)?.all
			if (theirs) {
				const { mine, left } = takeIn(kept, theirs)
				show(mine)
				store()
				if (!isEmpty(left)) {
					attempt(() => localStorage.setItem(PREFIX + id, JSON.stringify(left)), undefined)
					continue
				}
			}
			attempt(() => localStorage.removeItem(PREFIX + id), undefined)
		}
	})
}

/** Brings back what this tab had before a reload, then what closed tabs left. Once per load. */
export function openKept() {
	if (isOpen) return
	isOpen = true
	tabId = attempt(() => sessionStorage.getItem(TAB_KEY), null) ?? ''
	const before = tabId && readStored(tabId)?.all
	// Someone can start typing before this runs.
	if (before) show({ ...before, thought: bothThoughts(before.thought, kept.thought) })
	if (!tabId) startAsNew()

	window.addEventListener('pagehide', () => store(Date.now()))
	document.addEventListener('visibilitychange', () => timer && store())
	if (!navigator.locks) return
	void claim(tabId)
		.then((isOurs) => {
			if (isOurs) return
			// A copy of a tab that's still open. From here on, each keeps its own.
			startAsNew()
			store()
			return claim(tabId)
		})
		.then(takeOver)
		.catch(() => {})
}

/** Lets go of answers about a list that isn't here any more. New thoughts stay. */
export function forgetAnswers() {
	openKept()
	keep(({ screen }) => ({
		forms: {},
		lookingBack: {},
		checking: null,
		screen: screen === 'checking' ? null : screen,
	}))
}

/** For "Delete everything". A tab that's still open keeps what's on its screen. */
export function forgetAll() {
	show(NOTHING_KEPT)
	store()
	for (const id of storedIds()) attempt(() => localStorage.removeItem(PREFIX + id), undefined)
}
