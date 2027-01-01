import { useEffect, useLayoutEffect, useState } from 'react'
import { flushSync } from 'react-dom'
import type { NoteColour } from '@/components/atoms/NoteSurface'
import { callIt, isNotForAList } from '@/core/distress'
import { doneLine } from '@/core/doneLine'
import { whatHappened } from '@/core/elsewhere'
import { isToDo } from '@/core/journal'
import { mayBeFinished } from '@/core/steps'
import type { NudgeEvent, NudgeState } from '@/core/types'
import { type DoingScreen, keep, keptNow } from './keptHere'
import { isDoingAt, type Step, useBackSteps } from './useBackSteps'
import type { useJournal } from './useJournal'
import { useKept } from './useKept'
import type { useUndo } from './useUndo'

interface Options {
	journal: ReturnType<typeof useJournal>
	undoing: ReturnType<typeof useUndo>
	/** True until there's a list to show. */
	isOpening: boolean
	swapScreen: (change: () => void) => void
	goToTop: () => void
	announce: (words: string) => void
	/** Says something on the screen itself. */
	tell: (words: string) => void
	/** Moves the keyboard to something in the full list. */
	focusOnName: (goalId: string) => void
}

/** Outside the page, so that a look at Progress isn't a fresh visit. */
let hasOpened = false

/** Less than this, and they've only been looking something up. */
const A_BREAK_MS = 10 * 60_000

/** What's being done, unless its name isn't for a list. */
function doingIn(state: NudgeState) {
	const goal = state.agreedId ? state.goals[state.agreedId] : undefined
	return goal && !isNotForAList(goal, state) ? goal : undefined
}

const mayBeAll = (goalId: string | null, { goals }: NudgeState) => {
	const goal = goalId ? goals[goalId] : undefined
	return goal && mayBeFinished(goal) ? goal : undefined
}

/** Whether there's anything to show there. */
function isThere(screen: DoingScreen, goalId: string | null, state: NudgeState) {
	if (screen === 'enough') return true
	if (screen === 'isThatAll') return mayBeAll(goalId, state) !== undefined
	if (screen === 'done') return goalId !== null && state.goals[goalId]?.status === 'succeeded'
	return goalId !== null && doingIn(state)?.id === goalId
}

/** When this was last started, as it can be put back and picked up again. */
const startedAt = (goalId: string | undefined, events: NudgeEvent[]) =>
	events.filter((event) => event.type === 'agreed' && event.goalId === goalId).at(-1)?.at

/** Whether they've come back to this after a while. It never changes while they look at it. */
function useCameBack(goalId: string | undefined, events: NudgeEvent[]) {
	const isLongAgo = () => {
		const at = startedAt(goalId, events)
		return at !== undefined && Date.now() - Date.parse(at) > A_BREAK_MS
	}
	const [cameBack, setCameBack] = useState<{ to?: string; is: boolean }>({ is: false })
	if (cameBack.to !== goalId) setCameBack({ to: goalId, is: isLongAgo() })
	useEffect(() => {
		const look = () => {
			if (document.visibilityState === 'visible') setCameBack({ to: goalId, is: isLongAgo() })
		}
		document.addEventListener('visibilitychange', look)
		return () => document.removeEventListener('visibilitychange', look)
	})
	return cameBack.is
}

/** Starting something, doing it, and what comes after. Everything but the notes themselves. */
export function useDoing(options: Options) {
	const { journal, undoing, isOpening, swapScreen, goToTop, announce, tell, focusOnName } = options
	const { state, stateNow, events } = journal
	const { screen: shown, about } = useKept()
	const screen = shown === 'typing' || shown === 'checking' ? null : shown
	const doing = doingIn(state)
	const cameBack = useCameBack(doing?.id, events)

	const steps = useBackSteps((at: Step) => {
		if (!isDoingAt(at)) return
		// What's being done may have changed since, and it's always the one that's shown.
		const goalId = at.doing === 'doing' ? (doingIn(stateNow())?.id ?? null) : at.goalId
		tell('')
		if (isThere(at.doing, goalId, stateNow()))
			swapScreen(() => keep(() => ({ screen: at.doing, about: goalId })))
		else {
			if (keptNow().screen) swapScreen(() => keep(() => ({ screen: null })))
			steps.leave()
		}
	})

	const show = (screen: DoingScreen, goalId: string | null) => {
		keep(() => ({ screen, about: goalId }))
		steps.showDoing({ doing: screen, goalId })
	}
	const goHome = (change: () => void = () => {}) => {
		tell('')
		swapScreen(() => {
			change()
			keep(() => ({ screen: null }))
		})
		steps.leave()
	}

	// Straight back to what they were in the middle of, before anything else is drawn. Only as Nudge
	// opens: something that arrives later never takes the screen from them.
	// biome-ignore lint/correctness/useExhaustiveDependencies: only once, as the list opens
	useLayoutEffect(() => {
		if (isOpening) return
		const isFirst = !hasOpened
		hasOpened = true
		const { screen, about } = keptNow()
		const isOnNotes = !screen || (screen === 'doing' && doing && about !== doing.id)
		if (isFirst && doing && isOnNotes) keep(() => ({ screen: 'doing', about: doing.id }))
		const now = keptNow()
		if (now.screen === 'typing' || now.screen === 'checking' || !now.screen) return
		if (!steps.isOnOne()) steps.push({ doing: now.screen, goalId: now.about })
	}, [isOpening])

	// It was finished, taken off or swapped somewhere else while this was on the screen.
	const isGone = screen !== null && !isOpening && !isThere(screen, about, state)
	// biome-ignore lint/correctness/useExhaustiveDependencies: only when it goes
	useLayoutEffect(() => {
		if (!isGone) return
		keep(() => ({ screen: null }))
		tell((about && whatHappened(about, state)) ?? '')
		steps.leave()
		// What had the keyboard has gone with it. This comes after the notes are there.
		setTimeout(goToTop)
	}, [isGone])

	const finish = (outcome: 'succeeded' | 'failed') => {
		if (!doing) return
		const { id } = doing
		const finished = () =>
			undoing.undoably(id, () => journal.dispatch({ type: 'finish', goalId: id, outcome }))
		tell('')
		if (outcome === 'failed') return goHome(finished)
		swapScreen(() => {
			if (finished().ok) show('done', id)
		})
	}

	const complete = (goalId: string, work: () => { ok: boolean }) => {
		tell('')
		swapScreen(() => {
			if (undoing.undoably(goalId, work).ok) show('done', goalId)
		})
	}

	const finished = screen === 'done' && about ? state.goals[about] : undefined
	const asked = screen === 'isThatAll' ? mayBeAll(about, state) : undefined
	const nextToAsk = (finished?.parentId && mayBeAll(finished.parentId, state)) || undefined

	return {
		screen: isGone ? null : screen,
		/** What's being done, whether or not it's on the screen. */
		doing,
		cameBack,
		finished,
		/** What to say about that, with how many they've done today. */
		lineFor: (doneToday: number) => (finished ? doneLine(finished, state, doneToday) : ''),
		/** The bigger thing that may be finished too, now that its last known step is. */
		nextToAsk,
		asked,

		start: (goalId: string, colour: NoteColour = 'yellow') => {
			tell('')
			const result = flushSync(() => {
				const result = journal.dispatch({ type: 'agree', goalId })
				if (result.ok) {
					keep(() => ({ colour }))
					show('doing', goalId)
				}
				return result
			})
			if (!result.ok) tell(result.message)
			goToTop()
		},
		/** Back to what they were in the middle of. */
		carryOn: () => doing && swapScreen(() => show('doing', doing.id)),
		done: () => finish('succeeded'),
		failed: () => finish('failed'),
		notThisTime: () => {
			if (!doing) return
			goHome(() => journal.dispatch({ type: 'putBack', goalId: doing.id }))
			announce('That’s back with the rest. No harm done.')
		},
		/** To the notes, where the smallest comes first. */
		another: () => goHome(),
		enough: () => swapScreen(() => show('enough', null)),

		complete: (goalId: string) =>
			complete(goalId, () => journal.dispatch({ type: 'complete', goalId })),
		askIfAll: (goalId: string) => swapScreen(() => show('isThatAll', goalId)),
		answerIfAll: (isAll: boolean) => {
			if (!asked) return
			const { id: goalId, card } = asked
			if (isAll) return complete(goalId, () => journal.dispatch({ type: 'complete', goalId }))
			const more = card?.options.find(({ effect }) => effect.kind === 'step')
			// Without the question, there's a next step already.
			goHome(() => more && journal.dispatch({ type: 'answer', goalId, optionId: more.id }))
			announce(`There’s a next step for ${callIt(asked, state)} on your list.`)
		},

		/** Takes back the last slip, and goes back to it. */
		undo: () => {
			const wasDone = keptNow().screen === 'done'
			const takeBack = () => {
				const result = undoing.undo()
				if (!result.ok) return result
				const isDoing = doingIn(stateNow())?.id === result.goalId
				if (isDoing) show('doing', result.goalId)
				else if (wasDone) keep(() => ({ screen: null }))
				return { ...result, isDoing }
			}
			let result: ReturnType<typeof takeBack> | undefined
			const { slip } = undoing
			const mayMove = slip?.what === 'done' || slip?.what === 'failed'
			if (mayMove)
				swapScreen(() => {
					result = takeBack()
				})
			else result = flushSync(takeBack)
			if (!result) return
			if (!result.ok) return tell(result.message)
			tell('')
			announce(`${result.name} is back, just as it was.`)
			if (result.isDoing) return
			if (wasDone) steps.leave()
			const back = stateNow().goals[result.goalId]
			if (back && (isToDo(back) || back.status === 'split')) focusOnName(result.goalId)
		},
	}
}
