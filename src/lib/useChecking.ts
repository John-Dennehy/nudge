import { useEffect, useRef, useState } from 'react'
import { asItIsNow, isUnchecked, planChecks, toCheck, uncheckedGoals } from '@/core/checking'
import { CHANGED_MEANWHILE } from '@/core/decide'
import { isOpen } from '@/core/journal'
import { shortName } from '@/core/shortName'
import type { Goal, NudgeState } from '@/core/types'
import { type Checking, keep, keptNow } from './keptHere'
import { type CheckingAt, useBackSteps } from './useBackSteps'
import type { useChangingGoals } from './useChangingGoals'
import { useFixing } from './useFixing'
import type { useJournal } from './useJournal'
import { useKept } from './useKept'

interface Options {
	journal: ReturnType<typeof useJournal>
	changing: ReturnType<typeof useChangingGoals>
	isSetAside: (boxes: (string | undefined)[]) => boolean
	swapScreen: (change: () => void) => void
	announce: (words: string) => void
	now: Date
}

/** The first screen with anything to show on it, leaving out what has gone or been checked. */
function screenIn(checking: Checking | null, state: NudgeState) {
	for (const [place, ids] of (checking?.screens ?? []).entries()) {
		const goals = ids.flatMap((id) => {
			const goal = asItIsNow(id, state)
			const isAgain = [id, goal?.id].some((each) => each && checking?.again.includes(each))
			return goal && (isUnchecked(goal) || (isAgain && isOpen(goal))) ? [goal] : []
		})
		if (goals.length) return { place, goals }
	}
	return null
}

/** Going through what Nudge understood. It can stop at any point, as it's all on the list already. */
export function useChecking(options: Options) {
	const { journal, changing, isSetAside, swapScreen, announce, now } = options
	const { state, stateNow, dispatch } = journal
	const { checking, screen: shownScreen } = useKept()
	const [news, setNews] = useState('')
	const [hasJustFinished, setHasJustFinished] = useState(false)
	/** The one they last took off, until they do something else. */
	const [forgotten, setForgotten] = useState<{ goal: Goal; checking: Checking } | null>(null)
	const isChecking = shownScreen === 'checking'
	const goalId = (isChecking && checking?.fixing) || null
	const fixing = useFixing({ journal, changing, isSetAside, now, goalId })
	const screen = isChecking ? screenIn(checking, state) : null

	/** Shows this screen of checking, or home if there's nothing on it. */
	const show = (next: Checking | null) => {
		const found = next && screenIn(next, stateNow())
		const isShown = found || next?.fixing
		swapScreen(() => {
			keep(() =>
				isShown ? { screen: 'checking', checking: next } : { screen: null, checking: null },
			)
			if (!isShown) setHasJustFinished(true)
		})
		return found
	}

	/** Back and Forward in the browser. What's typed and what's on the list stay as they are. */
	const steps = useBackSteps((at: CheckingAt | null) => {
		const { checking, screen } = keptNow()
		const state = stateNow()
		setNews('')
		if (!at) {
			// What was being checked stays too, so that Forward can come back to it.
			if (screen === 'checking') swapScreen(() => keep(() => ({ screen: null })))
			return
		}
		if (!checking) return
		const isThere = screen === 'checking' && screenIn(checking, state)?.place === at.place
		if (isThere && checking.fixing === at.fixing) return
		const isStillHere = (id: string) => {
			const goal = asItIsNow(id, state)
			return goal !== undefined && isOpen(goal)
		}
		// Anything that has gone since has no screen to go back to, so it's the one before that.
		const before = checking.screens.slice(0, at.place + 1).reverse()
		const again = before.find((ids) => ids.some(isStillHere))?.filter(isStillHere) ?? []
		const isFixing = at.fixing !== null && isStillHere(at.fixing)
		if (!show({ ...checking, fixing: isFixing ? at.fixing : null, again }) && !isFixing)
			steps.leave()
	})

	// An empty list may only be catching up, and shows the box for new thoughts meanwhile.
	const isOver = isChecking && !screen && !fixing.goal && state.order.length > 0
	// Everything left was checked, finished or taken off on another device or tab.
	// biome-ignore lint/correctness/useExhaustiveDependencies: only when it's over
	useEffect(() => {
		if (!isOver || journal.status === 'loading') return
		keep(() => ({ screen: null, checking: null }))
		steps.leave()
	}, [isOver, journal.status])

	// One that goes while they're looking at it mustn't just be swapped for the next.
	const answered = useRef(new Set<string>())
	const shownGoal = screen?.goals.length === 1 && !fixing.goal ? screen.goals[0] : undefined
	const before = useRef<Goal | undefined>(undefined)
	useEffect(() => {
		const was = before.current
		before.current = shownGoal
		if (!was || was.id === shownGoal?.id || answered.current.has(was.id)) return
		const is = asItIsNow(was.id, state)
		if (!isChecking || !is || isUnchecked(is) || checking?.again.includes(is.id)) return
		const name = `“${shortName(was.title)}”`
		const what = isOpen(is) ? `${name} was checked` : `${name} came off your list`
		setNews(`${what} on another device or tab.`)
	}, [shownGoal, state, isChecking, checking])

	/** Shows what's next, or the notes if that was the last. */
	const moveOn = (done: readonly string[]) => {
		for (const id of done) answered.current.add(id)
		setNews('')
		const { checking } = keptNow()
		const wasFixing = checking?.fixing != null
		const from = steps.at()?.place
		const next = show(checking && { ...checking, fixing: null, again: [] })
		if (!next) return steps.leave()
		const at = { place: next.place, fixing: null }
		if (!wasFixing) steps.push(at)
		// The screen they opened it from is the step before this one.
		else if (next.place === from) steps.back()
		else steps.replace(at)
	}

	const start = (screens: string[][]) => {
		answered.current.clear()
		setNews('')
		setForgotten(null)
		const next = show({ screens, fixing: null, again: [] })
		if (next) steps.push({ place: next.place, fixing: null })
	}

	const cards = screen?.goals.map((goal) => toCheck(goal, state, now)) ?? []
	const isMoreAfter =
		checking !== null &&
		screen !== null &&
		screenIn({ ...checking, screens: checking.screens.slice(screen.place + 1), again: [] }, state)

	return {
		news,
		/** True from the first yes, for catching the second tap of a double tap on the last one. */
		hasJustFinished,
		place: screen?.place ?? 0,
		/** There were others, and this is the last. */
		isLast: !isMoreAfter && (checking?.screens.length ?? 0) > 1,
		cards,
		/** They went back from the form with something typed in it. */
		isStarted: screen?.goals.length === 1 && screen.goals.some(fixing.isStarted),
		fixing,
		forgotten: forgotten && shortName(forgotten.goal.title),

		start,
		startAgain: () => start(planChecks(uncheckedGoals(stateNow()), new Date())),

		/** "Yes", with everything Nudge has about it in view or not. */
		yes: (isMoreOpen: boolean) => {
			if (!screen) return
			const isAlone = screen.goals.length === 1
			const view = isAlone ? (isMoreOpen ? 'all' : 'card') : 'row'
			const each = cards.flatMap((card) => card.seen(view))
			const result = dispatch({ type: 'confirm', each })
			if (!result.ok) return setNews(result.message)
			const latest = stateNow()
			const isLeft = screen.goals.some(({ id }) => {
				const goal = asItIsNow(id, latest)
				return goal && isUnchecked(goal)
			})
			if (isLeft) return setNews(CHANGED_MEANWHILE)
			// They chose what's on the card over what they had started to type.
			if (isAlone) screen.goals.forEach(fixing.close)
			setForgotten(null)
			moveOn(screen.goals.map(({ id }) => id))
		},

		fix: (goalId: string) => {
			const { checking } = keptNow()
			if (!checking || !screen) return
			setNews('')
			swapScreen(() => keep(() => ({ checking: { ...checking, fixing: goalId } })))
			steps.push({ place: screen.place, fixing: goalId })
		},

		/** Saves what they put right, and returns a problem to show, or null. */
		fixed: (isAllShown: boolean): string | null => {
			const { goal } = fixing
			const isInAList = (screen?.goals.length ?? 0) > 1
			const fixed = fixing.save(isAllShown ? 'all' : isInAList ? 'row' : 'card')
			if (fixed.problem !== null || !goal) return fixed.problem
			setForgotten(null)
			if (!fixed.isGuessedAgain) {
				moveOn([goal.id, fixed.goalId])
				return null
			}
			// It has new guesses now, so it comes up again.
			answered.current.add(goal.id)
			const { checking } = keptNow()
			show(checking && { ...checking, fixing: null, again: [fixed.goalId] })
			steps.back()
			return null
		},

		/** Closes the form. What's typed in it stays there, unless it's for something that has gone. */
		leaveForm: () => {
			const { goal, isGone } = fixing
			if (goal && isGone) {
				fixing.close(goal)
				return moveOn([goal.id])
			}
			if (steps.at()?.fixing) return steps.back()
			const { checking } = keptNow()
			show(checking && { ...checking, fixing: null })
		},

		forget: () => {
			const { goal } = fixing
			const { checking } = keptNow()
			if (!goal || !checking) return
			dispatch({ type: 'remove', goalId: goal.id })
			fixing.close(goal)
			announce(`“${shortName(goal.title)}” is off your list.`)
			setForgotten({ goal, checking })
			moveOn([goal.id])
		},
		undoForget: () => {
			if (!forgotten) return
			const { goal, checking } = forgotten
			const result = dispatch({ type: 'restore', goalId: goal.id })
			if (!result.ok) return setNews(result.message)
			announce(`“${shortName(goal.title)}” is back on your list.`)
			setForgotten(null)
			const next = show({ ...checking, fixing: null, again: [goal.id] })
			if (next) steps.push({ place: next.place, fixing: null })
		},
		/** They've moved on to something else. */
		letGo: () => setForgotten(null),

		later: () => {
			announce('That’s fine. It’s all on your list.')
			setNews('')
			setForgotten(null)
			show(null)
			steps.leave()
		},
	}
}
