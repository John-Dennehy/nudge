import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { calibrate } from '@/core/calibration'
import { type Command, type Decision, decide } from '@/core/decide'
import { apply, emptyState, replay } from '@/core/journal'
import type { NudgeEvent, NudgeState } from '@/core/types'
import { appendEvents, loadJournal, wentQuiet } from './askServer'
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

/**
 * Keeps the journal in sync. Changes apply instantly in the browser, are cached locally so the
 * app opens straight away, and are sent to the server in order. If another device saved
 * first, this catches up and replays its own unsaved changes on top, dropping any that no
 * longer make sense. Tabs share one local copy (browserCopy.ts) and pick up each other's changes.
 */

const RETRY_MS = 10_000
const EXPIRE_EVERY_MS = 60_000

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
	// Goes up when the list is deleted or swapped in any tab, to load afresh.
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
		if (!sync() || !ref.current.pending.length) return true
		const { seq, confirmed, pending } = ref.current
		const batch = pending.slice(0, 50)
		const result = await appendEvents({ data: { afterSeq: seq, events: batch } })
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
		} catch {
			setStatus('offline')
			clearTimeout(retryTimer.current)
			retryTimer.current = setTimeout(() => void flush(), RETRY_MS)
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
					const drafts = legacyDrafts(new Date())
					if (drafts?.length) dispatch({ type: 'import', drafts })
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

	return { state, events, calibration, dispatch, status, ai }
}
