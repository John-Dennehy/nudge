import { useCallback, useEffect, useRef } from 'react'
import { firstIds } from '@/core/checking'
import { refusedAtOnce } from '@/core/crossed'
import type { Command } from '@/core/decide'
import { callIt } from '@/core/distress'
import { openSteps, replay } from '@/core/journal'
import { type GoneWith, goneWith } from '@/core/slip'
import type { NudgeEvent, NudgeState } from '@/core/types'
import { howItFailed, whyNotUndone } from '@/core/undo'
import { type JustDid, type Kept, keep, keptNow } from './keptHere'
import type { useJournal } from './useJournal'
import { useKept } from './useKept'

/** Long enough to notice a slip. An undo from days ago would only be a puzzle (ADR 13). */
const UNDO_MS = 60 * 60_000

const openOnly = (forms: Kept['forms']): Kept['forms'] =>
	Object.fromEntries(Object.entries(forms).filter(([, form]) => form))

export interface Slip {
	goalId: string
	/** What to call it, with its quotation marks. */
	name: string
	what: GoneWith
	/** With others that went the same way. */
	isSeveral: boolean
}

/**
 * One undo, for the last thing that could have been a slip. It stays until they do something else,
 * and for an hour at most. Everything the page does goes through `dispatch` here, so that it knows.
 */
export function useUndo(
	journal: ReturnType<typeof useJournal>,
	now: Date,
	/** Says why an undo from before hasn't held, once that's known. */
	onLost: (words: string) => void,
) {
	const { state, stateNow, eventsNow, status, dispatch: change, tell } = journal
	const { justDid, undid } = useKept()
	/** What's been done so far, while something that could be a slip is under way. */
	const during = useRef<NudgeEvent[] | null>(null)
	/** How everything was before the last slip, until the page is closed. */
	const then = useRef<NudgeState['goals']>({})

	const dispatch = useCallback(
		(command: Command) => {
			const result = change(command)
			if (!result.ok || !result.events.length) return result
			if (during.current) during.current.push(...result.events)
			else if (keptNow().justDid) keep(() => ({ justDid: null }))
			return result
		},
		[change],
	)

	/** Does something that can be undone, in one go, however many changes it makes. */
	const undoably = useCallback(
		<T>(goalId: string, work: () => T): T => {
			const before = stateNow()
			// What's said about something that failed is part of that: one undo takes back all of it.
			const failing =
				before.goals[goalId]?.status === 'failed' ? howItFailed(goalId, eventsNow()) : null
			const last = failing && keptNow().justDid?.goalId === goalId ? keptNow().justDid : null
			const firstId = firstIds(before)
			const about = new Set(
				Object.values(before.goals)
					.filter(({ id, parentId }) => id === goalId || parentId === goalId)
					.map(({ id }) => firstId(id)),
			)
			const forms = Object.fromEntries(
				Object.entries(keptNow().forms).filter(([id, form]) => form && about.has(id)),
			)
			const did: NudgeEvent[] = []
			during.current = did
			try {
				return work()
			} finally {
				during.current = null
				const what = goneWith(goalId, stateNow(), before)
				// What was typed to make it a quick task isn't lost: it's what they're taking back.
				if (what === 'becameATask') delete forms[firstId(goalId)]
				const steps = openSteps(before.goals, goalId).map(({ id }) => id)
				const ids = did.map(({ id }) => id)
				// For something that failed, how it was before that is further back, if that's still known.
				const justDid: JustDid = {
					goalId,
					did: [...(failing ?? []).map(({ id }) => id), ...ids],
					at: Date.now(),
					steps: last?.steps ?? steps,
					forms: last?.forms ?? forms,
				}
				if (ids.length) {
					if (!last) then.current = before.goals
					// Without knowing how it failed, there's nothing to go back to.
					keep(() => ({ justDid: what && failing?.length !== 0 ? justDid : null }))
				}
			}
		},
		[stateNow, eventsNow],
	)

	/** The same thing for several, with one undo for them all. */
	const undoablyAll = useCallback(
		(goalIds: readonly string[], work: (goalId: string) => void) => {
			const each: JustDid[] = []
			for (const goalId of goalIds) {
				undoably(goalId, () => work(goalId))
				const { justDid } = keptNow()
				if (justDid?.goalId === goalId) each.push(justDid)
			}
			const [first, ...others] = each
			if (first) keep(() => ({ justDid: { ...first, others } }))
		},
		[undoably],
	)

	/** Takes it back. What it is now, or why it can't be. */
	const undo = (): { ok: true; goalId: string; name: string } | { ok: false; message: string } => {
		const { justDid } = keptNow()
		if (!justDid) return { ok: false, message: '' }
		const { others = [] } = justDid
		// Whichever of them can't be taken back stays as it is, and it's on Progress.
		for (const { goalId, did } of others)
			takeBack({ ...justDid, goalId, did, steps: [], forms: {} })
		const first = takeBack(justDid)
		return first.ok && others.length ? { ...first, name: 'Everything' } : first
	}
	const takeBack = (
		justDid: JustDid,
	): { ok: true; goalId: string; name: string } | { ok: false; message: string } => {
		const goal = stateNow().goals[justDid.goalId]
		if (!goal) return { ok: false, message: '' }
		const events = eventsNow()
		const ids = new Set(justDid.did)
		const did = events.filter(({ id }) => ids.has(id))
		const from = events.findIndex(({ id }) => ids.has(id))
		keep(() => ({ justDid: null }))
		/** Nothing they'd typed about it goes with it: what was half typed, and what was saved. */
		const refused = (message: string) => {
			keep(({ forms }) => ({ forms: { ...justDid.forms, ...openOnly(forms) } }))
			// One from before a release may not say which steps it had.
			tell(refusedAtOnce(justDid.goalId, justDid.steps ?? [], stateNow(), then.current))
			return { ok: false, message } as const
		}
		// Another device got there first, so some of it never went in.
		if (did.length < ids.size) return refused(whyNotUndone(goal, stateNow()))
		const result = change({ type: 'undo', before: replay(events.slice(0, from)), did })
		if (!result.ok) return refused(result.message)
		const back = result.events.flatMap((event) =>
			event.type === 'dumped' ? (event.undoes?.back ?? []) : [],
		)
		const goalId = back.find(({ was }) => was === justDid.goalId)?.now ?? justDid.goalId
		keep(({ forms }) => ({
			forms: { ...justDid.forms, ...openOnly(forms) },
			undid: { was: justDid.goalId, now: goalId },
		}))
		const after = stateNow()
		const is = after.goals[goalId]
		return { ok: true, goalId, name: is ? callIt(is, after) : 'That' }
	}

	// An undo made with no connection can find, once there is one, that the thing had changed. What
	// they'd have had back is offered as the two lists are put together (core/crossed.ts).
	useEffect(() => {
		if (!undid || status === 'loading') return
		if (state.goals[undid.now]) {
			if (status === 'saved') keep(() => ({ undid: null }))
			return
		}
		keep(() => ({ undid: null }))
		const was = state.goals[undid.was]
		if (was) onLost(whyNotUndone(was, state))
	}, [undid, state, status, onLost])

	const goal = justDid && state.goals[justDid.goalId]
	const what = goal && goneWith(goal.id, state)
	const isInTime = justDid !== null && now.getTime() - justDid.at < UNDO_MS
	const slip: Slip | null =
		goal && what && isInTime
			? {
					goalId: goal.id,
					name: callIt(goal, state),
					what,
					isSeveral: Boolean(justDid?.others?.length),
				}
			: null

	return { dispatch, undoably, undoablyAll, undo, slip }
}
