import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { withRealDates } from '@/core/arranging'
import { calibrate } from '@/core/calibration'
import type { LeftOut } from '@/core/crossed'
import { type Command, type Decision, decide } from '@/core/decide'
import { goalsIn } from '@/core/journal'
import { CLOCK_SLACK_MS } from '@/core/limits'
import { withoutNeverSaved } from '@/core/neverSaved'
import { failedChecks, isWhyRefused, type WhyRefused } from '@/core/refusals'
import type { NudgeEvent } from '@/core/types'
import type { Draft } from '@/core/untangle'
import { appendEvents, loadJournal } from './askServer'
import {
	type Copy,
	dropLeftOutHere,
	emptyCopy,
	isLeftOutOnlyHere,
	keepCopy,
	keepForOld,
	keepLeftOut,
	keepSaved,
	keepUnsaved,
	letGoOf,
	noticeOldTabs,
	oneTabAtATime,
	onLeftOutElsewhere,
	onOtherTab,
	readCopy,
	readLeft,
	readLeftOut,
	readLetGo,
	readMark,
	without,
} from './browserCopy'
import { legacyDrafts } from './legacy'
import { goToLogin, needsLogin } from './needsLogin'
import { tryingAgain } from './tryingAgain'
import {
	canSend,
	dropOldPicks,
	inOrder,
	lengthHad,
	mend,
	mendTabs,
	oneSave,
	type Refusal,
	safeReplay,
	sameCopy,
	unsavedOn,
	whyWaiting,
	withLocal,
} from './unsaved'

/**
 * Keeps the journal in sync. Changes apply instantly in the browser, are cached locally so the
 * app opens straight away, and are sent to the server in order. If another device saved
 * first, this catches up and replays its own unsaved changes on top. If any no longer make sense,
 * what was typed in them is put back another way, or shown (core/crossed.ts). Tabs share one local
 * copy (browserCopy.ts) and pick up each other's changes.
 *
 * If the server can't be reached, it's tried again by itself (tryingAgain.ts). What it refuses stays
 * here, with the reason (core/refusals.ts).
 */

const EXPIRE_EVERY_MS = 60_000
const COPY_WAIT_MS = 15_000

export type SyncStatus = 'loading' | 'saved' | 'saving' | 'offline' | 'problem'

/**
 * Something else can answer in the server's place, such as a Wi-Fi sign-in page. Fails the call
 * then, as if there had been no connection. Thrown as it came, so a refusal still looks like one.
 */
function ours<T>(answer: T, isOurs: (answer: T) => boolean): T {
	if (!isOurs(answer)) throw answer
	return answer
}

export function useJournal() {
	const [cache, setCache] = useState<Copy>(emptyCopy)
	const [status, setStatus] = useState<SyncStatus>('loading')
	/** Null until the server says. Nothing is sent to an AI before that. */
	const [ai, setAi] = useState<boolean | null>(null)
	// What was still waiting when the server last refused something. It stays through another try.
	const [couldNotSave, setCouldNotSave] = useState<NudgeEvent[]>([])
	const [whyRefused, setWhyRefused] = useState<ReadonlyMap<string, WhyRefused>>(new Map())
	const [leftOut, setLeftOut] = useState<LeftOut[]>(readLeftOut)
	/** Whether some of what isn't saved had no room in storage, and so goes if this page is closed. */
	const [isOnlyOnPage, setIsOnlyOnPage] = useState(false)
	/** The same for what was left out. */
	const [isLeftOutOnPage, setIsLeftOutOnPage] = useState(false)
	const [notBroughtOver, setNotBroughtOver] = useState<Draft[]>([])
	// Goes up when the list is deleted or swapped in any tab, to load afresh.
	const [round, setRound] = useState(0)
	const ref = useRef(cache)
	const mark = useRef<string | null | undefined>(undefined)
	// Changes the server wouldn't take. They stay on the list here, and are tried again next time
	// Nudge is opened or come back to, and once any that are dated ahead are due.
	const refused = useRef(new Map<string, Refusal>())
	// Let go of by this tab. It's in storage for the others too, but that can be full, and something
	// the server refuses would then come back from the copy kept for older versions, again and again.
	const letGoHere = useRef(new Set<string>())
	// Unsaved changes there was no room to store, so no other tab can have put right what crossed with
	// them. Even once they're stored, one may have saved its own before that. So they're in here until
	// this tab has compared them with everything on the server.
	const unseen = useRef(new Set<string>())
	const oneAtATime = useRef(false)
	const sent = useRef<NudgeEvent[]>([])
	// Where the stored copy had got to when this tab last wrote it. If that write failed, it's out
	// of date, so it's only taken again once another tab has moved it on.
	const stale = useRef<number | null>(null)
	const flushing = useRef(false)
	/** Whether the whole list has been loaded, since this opened or the list was swapped. */
	const isLoaded = useRef(false)
	/** Whether the page this is for has gone. Another has most likely taken over. */
	const isClosed = useRef(false)
	const flushNow = useRef(() => {})
	const bringOver = useRef((_: Draft[]) => {})
	const [again] = useState(() => tryingAgain(() => flushNow.current()))

	const show = useCallback((next: Copy) => {
		ref.current = next
		// Another tab may have got something saved after all. Then it's here to stay, even if the server
		// loses the list and this has to send it again.
		if (letGoHere.current.size || refused.current.size)
			for (const { id } of next.confirmed) {
				letGoHere.current.delete(id)
				refused.current.delete(id)
			}
		setCache(next)
	}, [])

	/** Which of these no other tab can have put right, now that `confirmed` is saved. */
	const aloneIn = useCallback((events: NudgeEvent[], confirmed: NudgeEvent[]) => {
		const saved = new Set(confirmed.map(({ id }) => id))
		return new Set(
			events.flatMap(({ id }) => (unseen.current.has(id) && !saved.has(id) ? [id] : [])),
		)
	}, [])

	/** Notes which changes there was no room to store. They go if this page does. */
	const noteUnseen = useCallback((noRoom: string[]) => {
		for (const id of noRoom) unseen.current.add(id)
		setIsOnlyOnPage(noRoom.length > 0)
	}, [])

	/** Has the person told what couldn't be put back, once, however many tabs find it. */
	const tell = useCallback((more: LeftOut[]) => {
		const all = [...readLeftOut(), ...more].map((each) => JSON.stringify(each))
		const once = [...new Set(all)].map((each) => JSON.parse(each) as LeftOut)
		keepLeftOut(once)
		setIsLeftOutOnPage(isLeftOutOnlyHere())
		// With any from a page here that has gone, which there may have been no room to store.
		setLeftOut((before) =>
			before.length === once.length && !without(once, before).length ? before : once,
		)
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
			isLoaded.current = false
			dropLeftOutHere()
			setLeftOut([])
			setStatus('loading')
			setRound((n) => n + 1)
			return null
		}
		const mine = ref.current
		const stored = readCopy()
		// This tab's own list may not have fitted when it was saved. Later changes need it to sit on.
		if (stored.seq < mine.seq && stored.seq === stale.current) {
			keepSaved(mark.current ?? null, mine)
			stale.current = readCopy().seq
		}
		// A tab with nothing saved takes a list that has some, even from a copy that says it's at the
		// start. Otherwise an empty server could wipe the only copy.
		const ahead = stored.seq > mine.seq || (!mine.confirmed.length && stored.confirmed.length > 0)
		const newer = ahead && stored.seq !== stale.current
		const { seq, confirmed } = newer ? stored : mine
		const letGo = readLetGo()
		const isKept = ({ id }: NudgeEvent) => letGo.get(id) !== 'never' && !letGoHere.current.has(id)
		const inStorage = stored.pending.filter(isKept)
		const own = mine.pending.filter(isKept)
		const known = [...own, ...inStorage]
		const fits = (events: NudgeEvent[]) =>
			unsavedOn(confirmed, dropOldPicks(confirmed, events, refused.current))

		// The tab that wrote the stored copy put right whatever crossed, for every change it could see.
		// One on the version before this put nothing right.
		const isPutRight = !newer || stored.isPutRight
		const alone = isPutRight ? aloneIn(own, confirmed) : new Set(own.map(({ id }) => id))
		const isStored = new Set(inStorage.map(({ id }) => id))
		const isOwn = new Set([...mine.confirmed, ...own].map(({ id }) => id))
		const others = inStorage.filter(({ id }) => !isOwn.has(id))
		// Other tabs may have made these without seeing some of what this one has: changes there was no
		// room to store, or a list that there was none for.
		const all = mine.confirmed.length
		const theirs = others.map((e) => lengthHad(e, confirmed, stored.had.get(e.id) ?? all))
		const seen = Math.min(all, ...theirs)
		const isCrossed =
			others.length > 0 &&
			(seen < all || own.some(({ id }) => unseen.current.has(id) && !isStored.has(id)))

		const merged = { seq, confirmed, pending: fits(isCrossed ? own : known) }
		let { next, leftOut } = alone.size
			? mend(mine, mine.pending, merged, alone)
			: { next: merged, leftOut: [] }
		if (isCrossed) {
			const both = mendTabs(next, fits(inOrder(next.pending, inStorage)), inStorage, {
				seen,
				length: Math.max(...theirs),
			})
			next = both.next
			leftOut = [...leftOut, ...both.leftOut]
			// Any that didn't fit has just been dealt with, so no tab need do it again. Unless it's about
			// something this one hasn't heard of yet.
			const { goals } = safeReplay([...next.confirmed, ...next.pending])
			const isWaiting = new Set(next.pending.map(({ id }) => id))
			const done = others.filter(
				(event) => !isWaiting.has(event.id) && goalsIn(event).every((id) => goals[id]),
			)
			for (const { id } of done) letGoHere.current.add(id)
			letGoOf(done.map(({ id }) => id))
		}
		tell(leftOut)
		const isKnown = new Set(known.map(({ id }) => id))
		const mended = next.pending.filter(({ id }) => !isKnown.has(id))
		// Those from a tab on the first version need keys here, as it may write over them. So do any of
		// this tab's that there was no room for before.
		noteUnseen(keepUnsaved(next.pending, next.confirmed.length))
		if (!sameCopy(mine, next)) show(next)
		// Another tab got it saved after all, or the list was deleted: there's no trouble left to tell of.
		if (!next.pending.length) {
			setCouldNotSave((before) => (before.length ? [] : before))
			setStatus((before) => (before === 'problem' ? 'saved' : before))
		}
		return [...known, ...mended]
	}, [aloneIn, noteUnseen, show, tell])

	/** Takes the server's word for what's saved. Unsaved events that no longer fit are dropped. */
	const settle = useCallback(
		(seq: number, confirmed: NudgeEvent[], pending: NudgeEvent[], known: NudgeEvent[]) => {
			// Any from other tabs that this one hasn't taken in yet stay in storage for now. They're next.
			const isOurs = new Set(
				[...ref.current.confirmed, ...ref.current.pending, ...confirmed].map(({ id }) => id),
			)
			const theirs = readCopy().pending.filter(({ id }) => !isOurs.has(id))
			const isTheirs = new Set(theirs.map(({ id }) => id))
			const mine = pending.filter(({ id }) => !isTheirs.has(id))
			const kept = dropOldPicks(confirmed, mine, refused.current)
			const merged = { seq, confirmed, pending: unsavedOn(confirmed, kept) }
			const { next, leftOut } = mend(ref.current, mine, merged, aloneIn(mine, confirmed))
			tell(leftOut)
			const waiting = new Set([...next.pending, ...theirs].map((e) => e.id))
			const done = new Set(known.map((e) => e.id).filter((id) => !waiting.has(id)))
			unseen.current.clear()
			noteUnseen(keepCopy(mark.current ?? null, next, done))
			stale.current = readCopy().seq
			show(next)
			if (theirs.length) sync()
		},
		[aloneIn, noteUnseen, show, sync, tell],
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

	/** Keeps only `pending` of what's unsaved. Every tab lets go of the rest. */
	const swapPending = useCallback(
		(pending: NudgeEvent[]) => {
			const staying = new Set(pending.map(({ id }) => id))
			const gone = ref.current.pending.filter(({ id }) => !staying.has(id))
			if (!gone.length) return
			const next = { ...ref.current, pending: unsavedOn(ref.current.confirmed, pending) }
			for (const { id } of gone) letGoHere.current.add(id)
			noteUnseen(keepUnsaved(next.pending, next.confirmed.length))
			letGoOf(gone.map(({ id }) => id))
			keepForOld(next)
			show(next)
		},
		[noteUnseen, show],
	)

	/**
	 * Sets aside everything from a clock that was ahead, all at once. The order of the notes needn't
	 * wait for its date: it gets a real one instead.
	 */
	const setAsideAhead = useCallback(
		(latest: number) => {
			const { confirmed, pending } = ref.current
			const serverNow = latest - CLOCK_SLACK_MS
			swapPending(withRealDates(pending, safeReplay(confirmed).arranged, serverNow, latest))
			for (const { id, at } of ref.current.pending) {
				const ahead = Date.parse(at) - latest
				if (ahead > 0) refused.current.set(id, { why: 'clockAhead', fineAt: Date.now() + ahead })
			}
		},
		[swapPending],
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
			const { latest, at, why } = result
			// A fast clock dates every change too far ahead. Set them all aside now, not one by one.
			if (latest !== undefined) {
				setAsideAhead(latest)
				return true
			}
			// A server from before it gave reasons doesn't say which of them was the problem, either.
			const wrong = batch[at]
			if (!wrong || !isWhyRefused(why)) return false
			// Once the list is full, nothing else will fit.
			const fine = new Set(batch.slice(0, at).map(({ id }) => id))
			const all = why === 'full' ? ref.current.pending.filter(({ id }) => !fine.has(id)) : [wrong]
			for (const { id } of all) refused.current.set(id, { why })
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
	}, [catchUp, setAsideAhead, settle, sync])

	/** Sends the next few. Any the server refuses are set aside, so that the rest can go. */
	const sendWhatFits = useCallback(async () => {
		try {
			if (await sendNext()) return
			if (sent.current.length > 1) oneAtATime.current = true
			else for (const { id } of sent.current) refused.current.set(id, { why: null })
		} catch (error) {
			const failed = [...failedChecks(error)].flatMap(([at, why]) => {
				const event = sent.current[at]
				return event ? [[event.id, { why }] as const] : []
			})
			if (!failed.length) throw error
			console.warn('Nudge could not save a change:', error)
			for (const [id, refusal] of failed) refused.current.set(id, refusal)
		}
	}, [sendNext])

	/** Loads the whole list, in turn with other tabs, and whatever the first version left here. */
	const load = useCallback(async () => {
		const before = mark.current
		const server = await oneTabAtATime(catchUp)
		// Deleted or swapped meanwhile, so this was the one before it.
		if (mark.current !== before) return
		isLoaded.current = true
		setAi(server.ai)
		if (server.events.length || ref.current.pending.length) return
		const all = legacyDrafts(new Date()) ?? []
		const drafts = all.filter(({ distress }) => !distress)
		if (drafts.length) bringOver.current(drafts)
		setNotBroughtOver(all.filter(({ distress }) => distress))
	}, [catchUp])

	/** Says how it stands once everything that can go has gone. */
	const wrapUp = useCallback(() => {
		const { confirmed, pending } = ref.current
		if (pending.length) swapPending(withoutNeverSaved(safeReplay(confirmed), pending, Date.now()))
		const left = ref.current.pending
		const held = whyWaiting(ref.current, refused.current)
		const reasons = left.flatMap(({ id, type }) => {
			const why = held.get(id)?.why
			return why && type !== 'arranged' ? [[id, why] as const] : []
		})
		setWhyRefused((before) => (before.size || reasons.length ? new Map(reasons) : before))
		setCouldNotSave((before) => (before.length || left.length ? left : before))
		setStatus(left.length ? 'problem' : 'saved')
		const due = left.flatMap(({ id }) => refused.current.get(id)?.fineAt ?? [])
		if (due.length) again.at(Math.min(...due) - Date.now())
	}, [again, swapPending])

	/**
	 * Loads the list if it hasn't been yet, then sends whatever is waiting. If the server can't be
	 * reached, this starts again by itself later on.
	 */
	const flush = useCallback(async () => {
		if (flushing.current) return
		flushing.current = true
		again.trying()
		try {
			for (let isReached = false; ; isReached = true) {
				const isToLoad = !isLoaded.current && !isClosed.current
				if (isToLoad) await load()
				else if (canSend(ref.current, refused.current).length) {
					// It says it's offline until something gets through, or that would come and go with each try.
					setStatus((now) => (now === 'offline' && !isReached ? now : 'saving'))
					await oneTabAtATime(sendWhatFits)
				} else break
			}
			again.reached()
			wrapUp()
		} catch {
			setStatus('offline')
			// With the page gone, only what may be nowhere else is worth another try from here.
			if (!isClosed.current || ref.current.pending.length) again.failed()
		} finally {
			flushing.current = false
			oneAtATime.current = false
		}
	}, [again, load, sendWhatFits, wrapUp])
	useEffect(() => {
		flushNow.current = () => {
			for (const [id, { fineAt }] of refused.current)
				if (fineAt !== undefined && fineAt <= Date.now()) refused.current.delete(id)
			void flush()
		}
	}, [flush])

	/** Whether a change with this id would never come back (core/addedAgain.ts). */
	const hasLetGo = useCallback((id: string) => letGoHere.current.has(id) || readLetGo().has(id), [])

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
	/** That, with what other tabs have done by now too. */
	const latest = useCallback(() => {
		sync()
		return stateNow()
	}, [stateNow, sync])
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
				noteUnseen(keepUnsaved(next.pending, next.confirmed.length))
				keepForOld(next)
				show(next)
				void flush()
			}
			return decision
		},
		[flush, noteUnseen, show, sync],
	)

	useEffect(() => {
		bringOver.current = (drafts) => void dispatch({ type: 'import', drafts })
	}, [dispatch])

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
		isClosed.current = false
		sync()
		void flush()
		return () => {
			isClosed.current = true
		}
	}, [flush, round, sync])

	// Other tabs: show their changes here, and send any they were closed too soon to send.
	useEffect(
		() =>
			onOtherTab(() => {
				if (sync() && ref.current.pending.length) void flush()
				// That tab may have got through.
				else again.maybeBack()
			}),
		[again, flush, sync],
	)
	useEffect(
		() =>
			onLeftOutElsewhere((gone, more) =>
				setLeftOut((before) => [...without(before, gone), ...without(more, before)]),
			),
		[],
	)

	// Coming back to Nudge tries again what was refused: a change from a fast clock is fine by then.
	// That and a new connection are signs that the server may be back, too.
	useEffect(() => {
		const onVisible = () => {
			if (document.visibilityState !== 'visible') return
			if (refused.current.size) tryAgain()
			else again.maybeBack()
		}
		document.addEventListener('visibilitychange', onVisible)
		window.addEventListener('online', again.maybeBack)
		return () => {
			document.removeEventListener('visibilitychange', onVisible)
			window.removeEventListener('online', again.maybeBack)
		}
	}, [again, tryAgain])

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
		latest,
		events,
		eventsNow,
		calibration,
		dispatch,
		gatherAll,
		status,
		couldNotSave,
		whyRefused,
		isOnlyOnPage,
		hasLetGo,
		tryAgain,
		leftOut,
		isLeftOutOnPage,
		tell,
		putAway,
		notBroughtOver,
		ai,
	}
}
