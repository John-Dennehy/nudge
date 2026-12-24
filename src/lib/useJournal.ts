import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { calibrate } from '@/core/calibration'
import { type Command, type Decision, decide } from '@/core/decide'
import { apply, emptyState, replay } from '@/core/journal'
import type { NudgeEvent, NudgeState } from '@/core/types'
import { appendEvents, loadJournal } from '@/server/journal'
import {
	type Copy,
	emptyCopy,
	keepCopy,
	keepForOld,
	keepUnsaved,
	noticeOldTabs,
	oneTabAtATime,
	onOtherTab,
	readCopy,
	readLeft,
	readLetGo,
	readMark,
} from './browserCopy'
import { legacyDrafts } from './legacy'
import { goToLogin, keepChanges, needsLogin } from './needsLogin'

/**
 * Keeps the journal in sync. Changes apply instantly in the browser, are cached locally so the
 * app opens straight away, and are sent to the server in order. If another device saved
 * first, this catches up and replays its own unsaved changes on top, dropping any that no
 * longer make sense. Tabs share one local copy (browserCopy.ts) and pick up each other's changes.
 */

const EXPIRE_EVERY_MS = 60_000
const RELOAD_EVERY_MS = 10_000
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

const sameCopy = (a: Copy, b: Copy) =>
	a.seq === b.seq &&
	a.confirmed.length === b.confirmed.length &&
	a.pending.length === b.pending.length &&
	a.pending.every((event, i) => event.id === b.pending[i]?.id)

export function useJournal() {
	const [cache, setCache] = useState<Copy>(emptyCopy)
	const [status, setStatus] = useState<SyncStatus>('loading')
	const [ai, setAi] = useState(false)
	// Set once the server has answered this page, which it only does for someone logged in.
	const [loggedIn, setLoggedIn] = useState(false)
	// Goes up to load afresh: when the list is deleted or swapped in any tab, or loading failed.
	const [round, setRound] = useState(0)
	const ref = useRef(cache)
	const mark = useRef<string | null | undefined>(undefined)
	const refused = useRef(new Set<string>())
	// Where the stored copy had got to when this tab last wrote it. If that write failed, it's out
	// of date, so it's only taken again once another tab has moved it on.
	const stale = useRef<number | null>(null)
	const flushing = useRef(false)
	const retryTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined)

	const show = useCallback((next: Copy) => {
		ref.current = next
		setCache(next)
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
		const next = {
			seq,
			confirmed,
			pending: unsavedOn(
				confirmed,
				known.filter((e) => !refused.current.has(e.id)),
			),
		}
		// Those from a tab on the first version need keys here, as it may write over them.
		const here = new Set(stored.pending.map((e) => e.id))
		keepUnsaved(next.pending.filter((e) => here.has(e.id)))
		if (!sameCopy(mine, next)) show(next)
		return known
	}, [show])

	/** Takes the server's word for what's saved. Unsaved events that no longer fit are dropped. */
	const settle = useCallback(
		(seq: number, confirmed: NudgeEvent[], pending: NudgeEvent[], known: NudgeEvent[]) => {
			const next = { seq, confirmed, pending: unsavedOn(confirmed, pending) }
			const waiting = new Set(next.pending.map((e) => e.id))
			keepCopy(
				mark.current ?? null,
				next,
				new Set(known.map((e) => e.id).filter((id) => !waiting.has(id))),
			)
			stale.current = readCopy().seq
			show(next)
		},
		[show],
	)

	/** Loads the whole journal and puts unsaved changes on top. */
	const catchUp = useCallback(async () => {
		const server = await loadJournal({ data: { afterSeq: 0 } })
		setLoggedIn(true)
		const known = sync()
		if (known) {
			// Every unsaved event, even ones that didn't fit on the copy here: they may fit on this one.
			const unsaved = known.filter((e) => !refused.current.has(e.id))
			// A fresh server space but a local copy: put the local copy back (say, after clearing
			// cookies). Another tab may have started to, so the server can hold part of it already.
			const { confirmed } = ref.current
			const held = new Set([...confirmed, ...known].map((e) => e.id))
			const lost = server.events.every((e) => held.has(e.id))
			const saved = new Set(server.events.map((e) => e.id))
			const left = lost && confirmed.some((e) => !saved.has(e.id)) ? readLeft() : []
			const pending = lost ? [...confirmed, ...unsaved, ...left] : unsaved
			settle(server.seq, server.events, pending, known)
		}
		return server
	}, [settle, sync])

	/** Sends the next few unsaved changes. Returns false if the server refused them. */
	const sendNext = useCallback(async (): Promise<boolean> => {
		// Another tab may have sent them while this one waited its turn.
		if (!sync() || !ref.current.pending.length) return true
		const { seq, confirmed, pending } = ref.current
		const batch = pending.slice(0, 50)
		const result = await appendEvents({ data: { afterSeq: seq, events: batch } })
		setLoggedIn(true)
		if (!result.ok) {
			// Another device saved first, or this isn't the list this tab knew (cookies cleared, say, and
			// another tab saved to the new one). Catch up, then replay what's left on top.
			const server = await catchUp()
			const same =
				server.events.length === confirmed.length &&
				server.events.every((e, i) => e.id === confirmed[i]?.id)
			if (result.conflict || !same) return true
			// The server refused it. Drop that batch rather than retrying forever.
			console.warn('Nudge could not save a change:', result.reason)
			for (const event of batch) refused.current.add(event.id)
		}
		const known = sync()
		if (known) {
			const now = ref.current
			if (result.ok && now.seq < result.seq) {
				settle(result.seq, [...confirmed, ...batch], now.pending, known)
			} else {
				settle(now.seq, now.confirmed, now.pending, known)
			}
		}
		return result.ok
	}, [catchUp, settle, sync])

	const flush = useCallback(async () => {
		if (flushing.current) return
		flushing.current = true
		try {
			while (ref.current.pending.length) {
				setStatus('saving')
				if (!(await oneTabAtATime(sendNext))) {
					setStatus('problem')
					return
				}
			}
			setStatus('saved')
		} catch (error) {
			// If the change couldn't be kept, this page stays open and goes on trying to save it.
			if (needsLogin(error) && goToLogin()) return
			setStatus('offline')
			clearTimeout(retryTimer.current)
			retryTimer.current = setTimeout(() => void flush(), 10_000)
		} finally {
			flushing.current = false
		}
	}, [sendNext])

	const state = useMemo(() => safeReplay([...cache.confirmed, ...cache.pending]), [cache])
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
		const local = () => {
			const known = sync() ?? ref.current.pending
			return [...ref.current.confirmed, ...known.filter((e) => !refused.current.has(e.id))]
		}
		try {
			while (true) {
				local()
				const before = mark.current
				const signal = AbortSignal.timeout(COPY_WAIT_MS)
				const server = await loadJournal({ data: { afterSeq: 0 }, signal })
				const events = withLocal(server.events, local())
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
		let again: ReturnType<typeof setTimeout> | undefined
		;(async () => {
			try {
				const server = await oneTabAtATime(catchUp)
				if (cancelled) return
				setAi(server.ai)
				if (!server.events.length && !ref.current.pending.length) {
					const drafts = legacyDrafts(new Date())
					if (drafts?.length) dispatch({ type: 'import', drafts })
				}
				setStatus('saved')
				void flush()
			} catch (error) {
				// Even if this page has been left, as the next one shows the same goals.
				if (needsLogin(error)) return goToLogin()
				if (cancelled) return
				setStatus('offline')
				// Opened with no connection: get the list, and let go of kept words, once there is one.
				again = setTimeout(() => setRound((n) => n + 1), RELOAD_EVERY_MS)
			}
		})()
		return () => {
			cancelled = true
			clearTimeout(again)
		}
	}, [catchUp, dispatch, flush, round, sync])

	// Before leaving for the login page: is every unsaved change in this browser's copy?
	useEffect(
		() =>
			keepChanges(() => {
				const { pending } = ref.current
				if (!pending.length) return true
				keepUnsaved(pending)
				const kept = new Set(readCopy().pending.map((e) => e.id))
				return pending.every((e) => kept.has(e.id))
			}),
		[],
	)

	// Other tabs: show their changes here, and send any they were closed too soon to send.
	useEffect(
		() =>
			onOtherTab(() => {
				if (sync() && ref.current.pending.length) void flush()
			}),
		[flush, sync],
	)

	// Deadlines: goals fail by themselves once their date passes.
	useEffect(() => {
		if (status === 'loading') return
		const expire = () => dispatch({ type: 'expire' })
		expire()
		const timer = setInterval(expire, EXPIRE_EVERY_MS)
		const onVisible = () => document.visibilityState === 'visible' && expire()
		document.addEventListener('visibilitychange', onVisible)
		return () => {
			clearInterval(timer)
			document.removeEventListener('visibilitychange', onVisible)
		}
	}, [status, dispatch])

	return { state, events, calibration, dispatch, gatherAll, status, ai, loggedIn }
}
