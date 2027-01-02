import { useEffect, useRef } from 'react'
import { flushSync } from 'react-dom'
import { mainIdOf } from '@/core/addedAgain'
import { asMeant, wordsIn as wordsInChange } from '@/core/asTyped'
import {
	addAgain,
	goesWithAdding,
	type LeftOut,
	makesASecond,
	notOnList,
	restOfIt,
	saidInstead,
	withWhatTheyGave,
	wordsIn,
} from '@/core/crossed'
import { type Change, PASSED_DAY } from '@/core/decide'
import type { NudgeEvent, NudgeState } from '@/core/types'
import { GONE_MS, giveBack, keep } from './keptHere'
import type { useAside } from './useAside'
import type { useJournal } from './useJournal'
import { useKept } from './useKept'

interface Options {
	journal: ReturnType<typeof useJournal>
	aside: ReturnType<typeof useAside>
	announce: (words: string) => void
}

/** What came of a change: where the goal is now, or why it didn't go in. */
export type Changed = { ok: true; goalId: string } | { ok: false; problem: string }

/** Another kind of thing, or something added again, is a new goal. */
const newGoalIn = (events: NudgeEvent[]) =>
	events.flatMap((event) => (event.type === 'dumped' ? event.goals : []))[0]

/** What the person is told adding it again would replace, take away or make a second one of. */
const whatItDoes = (left: LeftOut, state: NudgeState) =>
	JSON.stringify([
		saidInstead(left, state),
		goesWithAdding(left, state, new Date()),
		makesASecond(left, state),
	])

/** Changes to what's on the list, wherever they're typed, and words that lost their place there. */
export function useChangingGoals({ journal, aside, announce }: Options) {
	const { state, status, dispatch, leftOut, putAway } = journal
	const { forms } = useKept()

	/** Puts words that lost their place back on the list. Null if there's nowhere for them. */
	const putBack = (left: LeftOut): string | null => {
		const command = addAgain(left, journal.stateNow(), new Date(), {
			has: journal.hasLetGo,
		})
		const result = command && flushSync(() => dispatch(command))
		if (!command || !result?.ok) return null
		const added = newGoalIn(result.events)
		for (const more of restOfIt(left, result.events, new Date())) dispatch(more)
		announce('That’s back on your list.')
		// Another tab may have put the very same thing back just before.
		const isThere = command.type === 'dump' && command.again && mainIdOf(command.again)
		return added?.id ?? (command.type === 'edit' ? command.goalId : isThere || null)
	}

	/** Saves a change. An empty problem means it wasn't saved, and that's explained elsewhere. */
	const change = (goalId: string, asked: Change): Changed => {
		if (aside.isSetAside(wordsInChange(asked))) return { ok: false, problem: '' }
		const named = asMeant(asked)
		const goal = journal.stateNow().goals[goalId]
		if (goal && ['succeeded', 'failed', 'removed'].includes(goal.status)) {
			const again = withWhatTheyGave(goal, named)
			const { dueAt } = again.change.patch
			if (dueAt && Date.parse(dueAt) <= Date.now()) return { ok: false, problem: PASSED_DAY }
			const added = putBack(again)
			return added
				? { ok: true, goalId: added }
				: { ok: false, problem: 'Nudge couldn’t add that. What you typed is still here.' }
		}
		const result = flushSync(() => dispatch({ type: 'edit', goalId, ...named }))
		if (!result.ok) return { ok: false, problem: result.message }
		return { ok: true, goalId: newGoalIn(result.events)?.id ?? goalId }
	}

	// Once it's on the list after all, from here or another tab, there's nothing left to tell. Only if
	// it has been missing here, though. Otherwise this tab just hasn't heard yet that it went.
	const missed = useRef(new Set<string>())
	useEffect(() => {
		for (const left of leftOut) {
			const about = left.was ?? left.goalId
			if (about && !state.goals[about]) continue
			if (notOnList(left, state).length) missed.current.add(JSON.stringify(left))
			else if (missed.current.delete(JSON.stringify(left))) putAway(left)
		}
	}, [leftOut, state, putAway])

	// Open forms for things on a list this browser has since left.
	useEffect(() => {
		if (status !== 'saved') return
		const here = Object.entries(forms).filter(([id, form]) => form && state.goals[id])
		if (here.length === Object.values(forms).filter(Boolean).length) return
		const timer = setTimeout(() => keep(() => ({ forms: Object.fromEntries(here) })), GONE_MS)
		return () => clearTimeout(timer)
	}, [forms, state, status])

	return {
		change,
		stillOut: leftOut.filter((left) => notOnList(left, state).length),
		/**
		 * Returns the goal it's on now, or null if its words went back in the box. Undefined if nothing
		 * was done, as another tab has changed what this would replace since it was last shown.
		 */
		addLeftOut: (left: LeftOut) => {
			if (whatItDoes(left, journal.latest()) !== whatItDoes(left, state)) return undefined
			const goalId = putBack(left)
			if (!goalId) giveBack(wordsIn(left))
			putAway(left)
			return goalId
		},
	}
}
