import { useEffect, useRef, useState } from 'react'
import { asItIsNow, firstIds, isUnchecked, planChecks, uncheckedGoals } from '@/core/checking'
import { CHANGED_MEANWHILE } from '@/core/decide'
import { isOpen } from '@/core/journal'
import { shortName } from '@/core/shortName'
import type { Goal, NudgeState } from '@/core/types'
import { type Checking, keep, keptNow } from './keptHere'
import { isDoingAt, type Step, useBackSteps } from './useBackSteps'
import type { useChangingGoals } from './useChangingGoals'
import { useFixing } from './useFixing'
import type { useJournal } from './useJournal'
import { useKept } from './useKept'
import type { useUndo } from './useUndo'

interface Options {
	journal: ReturnType<typeof useJournal>
	undoing: ReturnType<typeof useUndo>
	changing: ReturnType<typeof useChangingGoals>
	isSetAside: (boxes: (string | undefined)[]) => boolean
	swapScreen: (change: () => void) => void
	announce: (words: string) => void
	now: Date
}

/** Where someone was when they did something that could be undone. */
interface Slipped {
	goalId: string
	checking: Checking
	/** How many steps back home was from there. */
	depth: number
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
	const { journal, undoing, changing, isSetAside, swapScreen, announce, now } = options
	const { state, stateNow, dispatch } = journal
	const { checking, screen: shownScreen } = useKept()
	const [news, setNews] = useState('')
	/** Where they were when they took something off here, or made it a quick task, to go back to. */
	const [slipped, setSlipped] = useState<Slipped | null>(null)
	const slip = undoing.slip?.goalId === slipped?.goalId ? undoing.slip : null
	/** Why "Yes" to what they typed led back to the form. */
	const [problem, setProblem] = useState<string | null>(null)
	const isChecking = shownScreen === 'checking'
	const goalId = (isChecking && checking?.fixing) || null
	const fixing = useFixing({ journal, changing, isSetAside, now, goalId })
	const screen = isChecking ? screenIn(checking, state) : null

	/** Shows this screen of checking, or home if there's nothing on it. */
	const show = (next: Checking | null) => {
		const found = next && screenIn(next, stateNow())
		const isShown = found || next?.fixing
		swapScreen(() =>
			keep(() =>
				isShown ? { screen: 'checking', checking: next } : { screen: null, checking: null },
			),
		)
		return found
	}

	/** Back and Forward in the browser. What's typed and what's on the list stay as they are. */
	const steps = useBackSteps((at: Step) => {
		if (isDoingAt(at)) return
		const { checking, screen } = keptNow()
		const state = stateNow()
		setNews('')
		setProblem(null)
		if (!at || at === 'typing') {
			const next = at ?? null
			// What was being checked stays too, and what's in the box, so that Forward can come back to it.
			if (screen !== next) swapScreen(() => keep(() => ({ screen: next })))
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

	// They've come here from another page by a link, so Back has no steps to follow yet.
	const isOpening = journal.status === 'loading'
	// biome-ignore lint/correctness/useExhaustiveDependencies: only once, as the list opens
	useEffect(() => {
		if (isOpening || steps.isOnOne()) return
		if (shownScreen === 'typing' && state.order.length) steps.push('typing')
		if (!isChecking || !checking) return
		const place = screenIn(checking, state)?.place ?? 0
		steps.replace({ place, fixing: null })
		if (checking.fixing) steps.push({ place, fixing: checking.fixing })
	}, [isOpening])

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
	const changeChecking = (change: (before: Checking) => Partial<Checking>) =>
		keep(({ checking }) => (checking ? { checking: { ...checking, ...change(checking) } } : {}))
	const addAnswered = (...ids: string[]) =>
		changeChecking(({ answered }) => ({ answered: [...new Set([...answered, ...ids])] }))
	const shownGoal = screen?.goals.length === 1 && !fixing.goal ? screen.goals[0] : undefined
	const before = useRef<Goal | undefined>(undefined)
	useEffect(() => {
		const was = before.current
		before.current = shownGoal
		if (!was || was.id === shownGoal?.id) return
		// Under any id it has had, as another kind of thing has a new one.
		const firstId = firstIds(state)
		if (checking?.answered.some((id) => firstId(id) === firstId(was.id))) return
		const is = asItIsNow(was.id, state)
		if (!isChecking || !is || isUnchecked(is) || checking?.again.includes(is.id)) return
		const name = `“${shortName(was.title)}”`
		const what = isOpen(is) ? `${name} was checked` : `${name} came off your list`
		setNews(`${what} on another device or tab.`)
	}, [shownGoal, state, isChecking, checking])

	/** Shows what's next, or the notes if that was the last. */
	const moveOn = (done: readonly string[]) => {
		addAnswered(...done)
		setNews('')
		setProblem(null)
		const { checking } = keptNow()
		const wasFixing = checking?.fixing != null
		const from = steps.at()?.place
		const next = show(checking && { ...checking, fixing: null, again: [] })
		if (!next) return steps.leave()
		const at = { place: next.place, fixing: null }
		if (!wasFixing) steps.push(at)
		// The screen they opened it from is the step before this one.
		else if (next.place === from) steps.closeForm(at)
		else steps.replace(at)
	}

	const slippedAt = (goalId: string, checking: Checking | null, depth: number) =>
		setSlipped(checking && { goalId, checking, depth })

	const start = (screens: string[][]) => {
		setNews('')
		const next = show({ screens, fixing: null, again: [], answered: [] })
		if (next) steps.start({ place: next.place, fixing: null })
	}

	const openForm = (goalId: string, problem: string | null = null) => {
		const { checking } = keptNow()
		if (!checking || !screen) return
		setNews('')
		setProblem(problem)
		swapScreen(() => keep(() => ({ checking: { ...checking, fixing: goalId } })))
		steps.push({ place: screen.place, fixing: goalId })
	}

	/** Shows this one again, as it has guesses on it that they haven't seen. */
	const showAgain = (was: string, goalId: string) => {
		addAnswered(was)
		const { checking } = keptNow()
		const next = show(checking && { ...checking, fixing: null, again: [goalId] })
		if (next && steps.at()?.fixing) steps.closeForm({ place: next.place, fixing: null })
	}

	const cards = screen?.goals.map(fixing.cardOf) ?? []
	const isMoreAfter =
		checking !== null &&
		screen !== null &&
		screenIn({ ...checking, screens: checking.screens.slice(screen.place + 1), again: [] }, state)

	return {
		news,
		place: screen?.place ?? 0,
		/** There were others, and this is the last. */
		isLast: !isMoreAfter && (checking?.screens.length ?? 0) > 1,
		isMoreAfter: Boolean(isMoreAfter),
		cards,
		fixing,
		problem,
		/** What can be undone, if it was done here. */
		slip,

		start,
		startAgain: () => start(planChecks(uncheckedGoals(stateNow()), new Date())),

		/** "Yes", with everything Nudge has about it in view or not. */
		yes: (isMoreOpen: boolean) => {
			if (!screen) return
			const isAlone = screen.goals.length === 1
			const view = isAlone ? (isMoreOpen ? 'all' : 'card') : 'row'
			const isTyped = screen.goals.map(fixing.isStarted)
			// What they typed is saved first, as any of it may need another look.
			// This screen stays until it's all in.
			const again = checking?.again ?? []
			if (isTyped.includes(true))
				changeChecking(({ screens }) => ({ again: screens[screen.place] ?? [] }))
			for (const [i, goal] of screen.goals.entries()) {
				const card = cards[i]
				if (!card || !isTyped[i]) continue
				const saved = undoing.undoably(goal.id, () => fixing.saveCard(goal, card, view))
				slippedAt(goal.id, checking, steps.cardDepth())
				if ('isAgreed' in saved && saved.isAgreed) continue
				if ('isAgreed' in saved) return showAgain(goal.id, saved.goalId)
				changeChecking(() => ({ again }))
				return 'isStale' in saved ? setNews(CHANGED_MEANWHILE) : openForm(goal.id, saved.problem)
			}
			const each = cards.flatMap((card, i) => (isTyped[i] ? [] : card.seen(view)))
			const result = dispatch({ type: 'confirm', each })
			if (!result.ok) return setNews(result.message)
			const latest = stateNow()
			const isLeft = screen.goals.some(({ id }) => {
				const goal = asItIsNow(id, latest)
				return goal && isUnchecked(goal)
			})
			if (isLeft) return setNews(CHANGED_MEANWHILE)
			moveOn(screen.goals.map(({ id }) => id))
		},

		fix: (goalId: string) => openForm(goalId),

		/** Saves what they put right, and returns a problem to show, or null. */
		fixed: (isAllShown: boolean): string | null => {
			const { goal } = fixing
			const isInAList = (screen?.goals.length ?? 0) > 1
			const save = () => fixing.save(isAllShown ? 'all' : isInAList ? 'row' : 'card')
			const before = keptNow().checking
			const fixed = goal ? undoing.undoably(goal.id, save) : save()
			if (fixed.problem !== null || !goal) return fixed.problem
			slippedAt(goal.id, before, steps.cardDepth())
			if (!fixed.isGuessedAgain) {
				moveOn([goal.id, fixed.goalId])
				return null
			}
			showAgain(goal.id, fixed.goalId)
			return null
		},

		/** Closes the form. What's typed in it stays there, unless it's for something that has gone. */
		leaveForm: () => {
			const { goal, isGone } = fixing
			if (goal && isGone) {
				fixing.close(goal)
				return moveOn([goal.id])
			}
			const { checking } = keptNow()
			if (!checking) return
			setProblem(null)
			const next = show({ ...checking, fixing: null })
			if (next) steps.closeForm({ place: next.place, fixing: null })
			else steps.leave()
		},

		forget: () => {
			const { goal } = fixing
			const { checking } = keptNow()
			if (!goal || !checking) return
			undoing.undoably(goal.id, () => dispatch({ type: 'remove', goalId: goal.id }))
			fixing.close(goal)
			announce(`“${shortName(goal.title)}” is off your list.`)
			slippedAt(goal.id, checking, steps.cardDepth())
			moveOn([goal.id])
		},
		undo: () => {
			if (!slipped) return
			const result = undoing.undo()
			if (!result.ok) return setNews(result.message)
			announce(result.words)
			const next = show({ ...slipped.checking, fixing: null, again: [result.goalId] })
			setSlipped(null)
			if (next) steps.returnTo({ place: next.place, fixing: null }, slipped.depth)
		},

		/** The box for new thoughts, with Back leading home from it. */
		openBox: () => {
			swapScreen(() => keep(() => ({ screen: 'typing' })))
			steps.push('typing')
		},
		leaveBox: steps.leave,
		closeBox: () => {
			swapScreen(() => keep(() => ({ screen: null })))
			steps.leave()
		},

		later: () => {
			announce('That’s fine. It’s all on your list.')
			setNews('')
			show(null)
			steps.leave()
		},
	}
}
