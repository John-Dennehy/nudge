import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { calibrate } from '@/core/calibration'
import { type LeftOut, mendCrossing } from '@/core/crossed'
import { type Command, type Decision, decide } from '@/core/decide'
import { apply, emptyState, goalsIn, replay } from '@/core/journal'
import { MAX_SAVE_BYTES, sizeOf } from '@/core/limits'
import type { NudgeEvent, NudgeState } from '@/core/types'
import type { Draft } from '@/core/untangle'
import { appendEvents, loadJournal, wentQuiet } from './askServer'
import {
	type Copy,
	emptyCopy,
	keepCopy,
	keepForOld,
	keepLeftOut,
	keepUnsaved,
	noticeOldTabs,
	oneTabAtATime,
	onOtherTab,
	readCopy,
	readLeft,
	readLeftOut,
	readLetGo,
	readMark,
} from './browserCopy'
import { legacyDrafts } from './legacy'
import { goToLogin, needsLogin } from './needsLogin'

/**
 * Keeps the journal in sync. Changes apply instantly in the browser, are cached locally so the
 * app opens straight away, and are sent to the server in order. If another device saved
 * first, this catches up and replays its own unsaved changes on top. If any no longer make sense,
 * what was typed in them is put back another way, or shown (core/crossed.ts). Tabs share one local copy (browserCopy.ts) and pick up each other's changes.
 */

const RETRY_MS = 10_000
const EXPIRE_EVERY_MS = 60_000
const COPY_WAIT_MS = 15_000

export type SyncStatus = 'loading' | 'saved' | 'saving' | 'offline' | 'problem'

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

function safeReplay(events: NudgeEvent[]): NudgeState {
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
function withLocal(saved: NudgeEvent[], local: NudgeEvent[]): NudgeEvent[] {
	const seen = new Set(saved.map((e) => e.id))
	const extra = local.filter((e) => !seen.has(e.id) && seen.add(e.id))
	try {
		return [...saved, ...rebase(replay(saved), extra)]
	} catch {
		return [...saved, ...extra]
	}
}

/** Unsaved changes from this tab and any others, once each, that still fit on what's saved. */
function unsavedOn(confirmed: NudgeEvent[], pending: NudgeEvent[]): NudgeEvent[] {
	const seen = new Set(confirmed.map((e) => e.id))
	const fresh = pending.filter((e) => !seen.has(e.id) && seen.add(e.id))
	return fresh.length ? rebase(safeReplay(confirmed), fresh) : []
}

/**
 * Something else can answer in the server's place, such as a Wi-Fi sign-in page. Fails the call
 * then, as if there had been no connection. Thrown as it came, so a refusal still looks like one.
 */
function ours<T>(answer: T, isOurs: (answer: T) => boolean): T {
	if (!isOurs(answer)) throw answer
	return answer
}

/**
 * Which of the changes sent didn't pass the server's checks (core/events.ts), from its error: a
 * list of what's wrong and where. Nothing if it failed for any other reason, such as no connection.
 */
function failedChecks(error: unknown): number[] {
	try {
		const issues = JSON.parse((error as Error).message) as { path: [string, number?] }[]
		return issues.flatMap(({ path: [key, at] }) => (key === 'events' ? [at ?? 0] : []))
	} catch {
		return []
	}
}

/**
 * Unsaved changes that can go now: not those the server refused, nor later ones to the same goals,
 * so that a goal's changes stay in order.
 */
function canSend({ confirmed, pending }: Copy, refused: ReadonlySet<string>): NudgeEvent[] {
	if (!pending.some((e) => refused.has(e.id))) return pending
	const stuck = new Set<string>()
	let state = safeReplay(confirmed)
	return pending.filter((event) => {
		const goals = goalsIn(event)
		const waits = refused.has(event.id) || goals.some((id) => stuck.has(id))
		const result = waits ? null : apply(state, event)
		if (result?.ok) state = result.state
		// Nothing ever waits for the order of the notes.
		else if (event.type !== 'arranged') for (const id of goals) stuck.add(id)
		return result?.ok
	})
}

/** As many of these as fit in one save, and always at least one. */
function oneSave(events: NudgeEvent[], most: number): NudgeEvent[] {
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
function dropOldPicks(
	confirmed: NudgeEvent[],
	pending: NudgeEvent[],
	refused: ReadonlySet<string>,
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
 * Puts back what two devices changing the same thing would have lost, and lists what it can't.
 * `had` is what this browser knew before, with `known` unsaved, and `next` is the two together.
 */
function mend(had: Copy, known: NudgeEvent[], next: Copy): { next: Copy; leftOut: LeftOut[] } {
	const ids = new Set([...had.confirmed, ...known].map((e) => e.id))
	const isNews = had.confirmed.length > 0 && next.confirmed.some((e) => !ids.has(e.id))
	if (!isNews) return { next, leftOut: [] }
	const after = safeReplay([...next.confirmed, ...next.pending])
	const { events, leftOut } = mendCrossing(
		{
			before: safeReplay(had.confirmed),
			mine: safeReplay([...had.confirmed, ...unsavedOn(had.confirmed, known)]),
			theirs: safeReplay(next.confirmed),
			after,
		},
		{ now: new Date(), newId: () => crypto.randomUUID(), calibration: calibrate(after) },
	)
	return { next: { ...next, pending: [...next.pending, ...events] }, leftOut }
}

const sameCopy = (a: Copy, b: Copy) =>
	a.seq === b.seq &&
	a.confirmed.length === b.confirmed.length &&
	a.pending.length === b.pending.length &&
	a.pending.every((event, i) => event.id === b.pending[i]?.id)

export function useJournal() {
	const [cache, setCache] = useState<Copy>(emptyCopy)
	const [status, setStatus] = useState<SyncStatus>('loading')
	/** Null until the server says. Nothing is sent to an AI before that. */
	const [ai, setAi] = useState<boolean | null>(null)
	// What was still waiting when the server last refused something. It stays through another try.
	const [couldNotSave, setCouldNotSave] = useState<NudgeEvent[]>([])
	const [leftOut, setLeftOut] = useState<LeftOut[]>(readLeftOut)
	const [notBroughtOver, setNotBroughtOver] = useState<Draft[]>([])
	// Goes up when the list is deleted or swapped in any tab, to load afresh.
	const [round, setRound] = useState(0)
	const ref = useRef(cache)
	const mark = useRef<string | null | undefined>(undefined)
	// Changes the server wouldn't take. They stay on the list here, and are tried again next time
	// Nudge is opened or come back to.
	const refused = useRef(new Set<string>())
	const oneAtATime = useRef(false)
	const sent = useRef<NudgeEvent[]>([])
	// Where the stored copy had got to when this tab last wrote it. If that write failed, it's out
	// of date, so it's only taken again once another tab has moved it on.
	const stale = useRef<number | null>(null)
	const flushing = useRef(false)
	const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

	const show = useCallback((next: Copy) => {
		ref.current = next
		setCache(next)
	}, [])

	/** Has the person told what couldn't be put back, once, however many tabs find it. */
	const tell = useCallback((more: LeftOut[]) => {
		if (!more.length) return
		const all = [...readLeftOut(), ...more].map((each) => JSON.stringify(each))
		const once = [...new Set(all)].map((each) => JSON.parse(each) as LeftOut)
		keepLeftOut(once)
		setLeftOut(once)
	}, [])

	const putAway = useCallback((done: LeftOut) => {
		const isOther = (each: LeftOut) => JSON.stringify(each) !== JSON.stringify(done)
		keepLeftOut(readLeftOut().filter(isOther))
		setLeftOut((before) => before.filter(isOther))
	}, [])

	/**
	 * Takes in what other tabs have done. Returns every unsaved event this browser knows of, or
	 * null if the list was deleted or swapped. This tab has then let go of all but new goals.
	 */
	const sync = useCallback((): NudgeEvent[] | null => {
		noticeOldTabs()
		const before = mark.current
		const now = readMark()
		if (now !== undefined) mark.current = now
		// Only a new mark means it was cleared. Storage going missing is no reason to let go.
		if (now && before !== undefined && now !== before) {
			const letGo = readLetGo()
			const added = ref.current.pending.filter((e) => !letGo.has(e.id))
			show({ ...emptyCopy(), pending: unsavedOn([], added) })
			stale.current = null
			setLeftOut([])
			setStatus('loading')
			setRound((n) => n + 1)
			return null
		}
		const mine = ref.current
		const stored = readCopy()
		// A tab with nothing saved takes a list that has some, even from a copy that says it's at the
		// start. Otherwise an empty server could wipe the only copy.
		const ahead = stored.seq > mine.seq || (!mine.confirmed.length && stored.confirmed.length > 0)
		const newer = ahead && stored.seq !== stale.current
		const { seq, confirmed } = newer ? stored : mine
		const known = [...mine.pending, ...stored.pending]
		const merged = {
			seq,
			confirmed,
			pending: unsavedOn(confirmed, dropOldPicks(confirmed, known, refused.current)),
		}
		const { next, leftOut } = mend(mine, known, merged)
		tell(leftOut)
		// Those from a tab on the first version need keys here, as it may write over them.
		const here = new Set(stored.pending.map((e) => e.id))
		const mended = next.pending.slice(merged.pending.length)
		keepUnsaved([...next.pending.filter((e) => here.has(e.id)), ...mended])
		if (!sameCopy(mine, next)) show(next)
		// Another tab got it saved after all, or the list was deleted: there's no trouble left to tell of.
		if (!next.pending.length) {
			setCouldNotSave((before) => (before.length ? [] : before))
			setStatus((before) => (before === 'problem' ? 'saved' : before))
		}
		return [...known, ...mended]
	}, [show, tell])

	/** Takes the server's word for what's saved. Unsaved events that no longer fit are dropped. */
	const settle = useCallback(
		(seq: number, confirmed: NudgeEvent[], pending: NudgeEvent[], known: NudgeEvent[]) => {
			const kept = dropOldPicks(confirmed, pending, refused.current)
			const merged = { seq, confirmed, pending: unsavedOn(confirmed, kept) }
			const { next, leftOut } = mend(ref.current, pending, merged)
			tell(leftOut)
			const waiting = new Set(next.pending.map((e) => e.id))
			keepCopy(
				mark.current ?? null,
				next,
				new Set(known.map((e) => e.id).filter((id) => !waiting.has(id))),
			)
			stale.current = readCopy().seq
			show(next)
		},
		[show, tell],
	)

	/** Loads the whole journal and puts unsaved changes on top. */
	const catchUp = useCallback(async () => {
		const server = ours(
			await loadJournal({ data: { afterSeq: 0 } }),
			(a) => Array.isArray(a.events) && Number.isInteger(a.seq),
		)
		const known = sync()
		if (known) {
			// All of `known`, even ones that didn't fit on the copy here: they may fit on this one.
			// A fresh server space but a local copy: put the local copy back (say, after clearing
			// cookies). Another tab may have started to, so the server can hold part of it already.
			const { confirmed } = ref.current
			const held = new Set([...confirmed, ...known].map((e) => e.id))
			const lost = server.events.every((e) => held.has(e.id))
			const saved = new Set(server.events.map((e) => e.id))
			const left = lost && confirmed.some((e) => !saved.has(e.id)) ? readLeft() : []
			const pending = lost ? [...confirmed, ...known, ...left] : known
			settle(server.seq, server.events, pending, known)
		}
		return server
	}, [settle, sync])

	/**
	 * Catches up in turn with other tabs. If the server goes quiet, tries again until it answers,
	 * even if a later try fails outright. Being refused (401) is an answer.
	 */
	const firstLoad = useCallback(
		async (left: () => boolean) => {
			let quiet = false
			while (true) {
				try {
					return await oneTabAtATime(catchUp)
				} catch (error) {
					quiet ||= wentQuiet(error)
					const refused = error instanceof Response && error.status === 401
					if (!quiet || refused || left()) throw error
					setStatus('offline')
					await new Promise((resolve) => setTimeout(resolve, RETRY_MS))
					if (left()) throw error
				}
			}
		},
		[catchUp],
	)

	/** Sends the next few unsaved changes. Returns false if the server refused them. */
	const sendNext = useCallback(async (): Promise<boolean> => {
		// Another tab may have sent them while this one waited its turn.
		if (!sync()) return true
		const { seq, confirmed } = ref.current
		const batch = oneSave(canSend(ref.current, refused.current), oneAtATime.current ? 1 : 50)
		if (!batch.length) return true
		sent.current = batch
		const result = ours(await appendEvents({ data: { afterSeq: seq, events: batch } }), (a) =>
			// A web page comes back as a Response, which has an `ok` of its own. A save that worked
			// always moves the list on, or the same one would go again at once.
			a.ok ? Number.isInteger(a.seq) && a.seq > seq : 'conflict' in a,
		)
		if (!result.ok) {
			// Another device saved first, or this isn't the list this tab knew (cookies cleared, say, and
			// another tab saved to the new one). Catch up, then replay what's left on top.
			const server = await catchUp()
			const same =
				server.events.length === confirmed.length &&
				server.events.every((e, i) => e.id === confirmed[i]?.id)
			if (result.conflict || !same) return true
			console.warn('Nudge could not save a change:', result.reason)
			// A fast clock dates every change too far ahead. Set them all aside now, not one by one.
			const { latest } = result
			if (latest === undefined) return false
			for (const event of ref.current.pending)
				if (Date.parse(event.at) > latest) refused.current.add(event.id)
			return true
		}
		const known = sync()
		if (known) {
			const now = ref.current
			if (now.seq < result.seq) {
				settle(result.seq, [...confirmed, ...batch], now.pending, known)
			} else {
				settle(now.seq, now.confirmed, now.pending, known)
			}
		}
		return true
	}, [catchUp, settle, sync])

	/** Sends the next few. Any the server refuses are set aside, so that the rest can go. */
	const sendWhatFits = useCallback(async () => {
		const setAside = (events: NudgeEvent[]) => {
			for (const event of events) refused.current.add(event.id)
		}
		try {
			if (await sendNext()) return
			// It doesn't say which of them was the problem.
			if (sent.current.length > 1) oneAtATime.current = true
			else setAside(sent.current)
		} catch (error) {
			const failed = failedChecks(error).flatMap((at) => sent.current[at] ?? [])
			if (!failed.length) throw error
			console.warn('Nudge could not save a change:', error)
			setAside(failed)
		}
	}, [sendNext])

	const flush = useCallback(async () => {
		if (flushing.current) return
		flushing.current = true
		try {
			while (canSend(ref.current, refused.current).length) {
				setStatus('saving')
				await oneTabAtATime(sendWhatFits)
			}
			if (ref.current.pending.length) {
				setCouldNotSave(ref.current.pending)
				setStatus('problem')
				return
			}
			setCouldNotSave((before) => (before.length ? [] : before))
			setStatus('saved')
		} catch {
			setStatus('offline')
			clearTimeout(retryTimer.current)
			retryTimer.current = setTimeout(() => void flush(), RETRY_MS)
		} finally {
			flushing.current = false
			oneAtATime.current = false
		}
	}, [sendWhatFits])

	/** Has another go at what the server refused. */
	const tryAgain = useCallback(() => {
		refused.current.clear()
		void flush()
	}, [flush])

	const state = useMemo(() => safeReplay([...cache.confirmed, ...cache.pending]), [cache])
	/** With changes made since the screen was last drawn. */
	const stateNow = useCallback(
		() => safeReplay([...ref.current.confirmed, ...ref.current.pending]),
		[],
	)
	const eventsNow = useCallback(() => [...ref.current.confirmed, ...ref.current.pending], [])
	const events = useMemo(() => [...cache.confirmed, ...cache.pending], [cache])
	const calibration = useMemo(() => calibrate(state), [state])

	const dispatch = useCallback(
		(command: Command): Decision => {
			sync()
			const current = safeReplay([...ref.current.confirmed, ...ref.current.pending])
			const decision = decide(current, command, {
				now: new Date(),
				newId: () => crypto.randomUUID(),
				calibration: calibrate(current),
			})
			if (decision.ok && decision.events.length) {
				const next = { ...ref.current, pending: [...ref.current.pending, ...decision.events] }
				keepUnsaved(next.pending)
				keepForOld(next)
				show(next)
				void flush()
			}
			return decision
		},
		[flush, show, sync],
	)

	/**
	 * Every event for a copy to keep, fetched afresh because another device may have saved since
	 * this page opened, with whatever any tab here hasn't saved yet. `complete` is false when the
	 * server couldn't be reached, so only this browser's copy is in it. Null when the login has run
	 * out and the login page is opening.
	 */
	const gatherAll = useCallback(async (): Promise<{
		events: NudgeEvent[]
		complete: boolean
	} | null> => {
		// With what the server refused, as that stays on the list, but not a "Doing now" since replaced.
		const local = (saved = ref.current.confirmed) => {
			const known = sync() ?? ref.current.pending
			return [...ref.current.confirmed, ...dropOldPicks(saved, known, refused.current)]
		}
		try {
			while (true) {
				local()
				const before = mark.current
				const signal = AbortSignal.timeout(COPY_WAIT_MS)
				const server = await loadJournal({ data: { afterSeq: 0 }, signal })
				const events = withLocal(server.events, local(server.events))
				// If the list was deleted or swapped meanwhile, what came back is the one before it.
				if (mark.current === before) return { events, complete: true }
			}
		} catch (error) {
			if (needsLogin(error)) {
				goToLogin()
				return null
			}
			const all = local()
			return { events: withLocal(ref.current.confirmed, all), complete: false }
		}
	}, [sync])

	// Load: show the local copy at once, then catch up with the server.
	// biome-ignore lint/correctness/useExhaustiveDependencies: a new round means load again
	useEffect(() => {
		sync()
		let cancelled = false
		;(async () => {
			try {
				const server = await firstLoad(() => cancelled)
				if (cancelled) return
				setAi(server.ai)
				if (!server.events.length && !ref.current.pending.length) {
					const all = legacyDrafts(new Date()) ?? []
					const drafts = all.filter(({ distress }) => !distress)
					if (drafts.length) dispatch({ type: 'import', drafts })
					setNotBroughtOver(all.filter(({ distress }) => distress))
				}
				setStatus('saved')
				void flush()
			} catch {
				if (!cancelled) setStatus('offline')
			}
		})()
		return () => {
			cancelled = true
		}
	}, [dispatch, firstLoad, flush, round, sync])

	// Other tabs: show their changes here, and send any they were closed too soon to send.
	useEffect(
		() =>
			onOtherTab(() => {
				if (sync() && ref.current.pending.length) void flush()
			}),
		[flush, sync],
	)

	// Coming back to Nudge tries again what was refused: a change from a fast clock is fine by then.
	useEffect(() => {
		const onVisible = () => {
			if (document.visibilityState === 'visible' && refused.current.size) tryAgain()
		}
		document.addEventListener('visibilitychange', onVisible)
		return () => document.removeEventListener('visibilitychange', onVisible)
	}, [tryAgain])

	// Deadlines: goals fail by themselves once their date passes.
	useEffect(() => {
		if (status === 'loading') return
		const expire = () => dispatch({ type: 'expire' })
		// Not as each change sets off to be saved: this would read the whole list again with every tap.
		if (status !== 'saving') expire()
		const timer = setInterval(expire, EXPIRE_EVERY_MS)
		const onVisible = () => document.visibilityState === 'visible' && expire()
		document.addEventListener('visibilitychange', onVisible)
		return () => {
			clearInterval(timer)
			document.removeEventListener('visibilitychange', onVisible)
		}
	}, [status, dispatch])

	return {
		state,
		stateNow,
		events,
		eventsNow,
		calibration,
		dispatch,
		gatherAll,
		status,
		couldNotSave,
		tryAgain,
		leftOut,
		tell,
		putAway,
		notBroughtOver,
		ai,
	}
}
