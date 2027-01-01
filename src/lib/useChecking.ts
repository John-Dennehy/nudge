import { useEffect, useRef, useState } from 'react'
import {
	asItIsNow,
	firstIds,
	isOpen,
	isUnchecked,
	planChecks,
	toCheck,
	uncheckedGoals,
} from '@/core/checking'
import { CHANGED_MEANWHILE } from '@/core/decide'
import { changeIn, type Form, hasTyped, leftIn, newForm } from '@/core/goalForm'
import { openSteps } from '@/core/journal'
import { kindOf } from '@/core/kinds'
import { shortName } from '@/core/shortName'
import type { Goal, NudgeState } from '@/core/types'
import { type Checking, keep } from './keptHere'
import type { useChangingGoals } from './useChangingGoals'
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

/** The first screen with anything still to check on it, leaving out what has gone or been checked. */
function screenIn(checking: Checking | null, state: NudgeState) {
	for (const [place, ids] of (checking?.screens ?? []).entries()) {
		const goals = ids.flatMap((id) => {
			const goal = asItIsNow(id, state)
			const isToCheck = goal && (isUnchecked(goal) || (goal.id === checking?.again && isOpen(goal)))
			return isToCheck ? [goal] : []
		})
		if (goals.length) return { place, goals }
	}
	return null
}

/** Going through what Nudge understood. It can stop at any point, as it's all on the list already. */
export function useChecking(options: Options) {
	const { journal, changing, isSetAside, swapScreen, announce, now } = options
	const { state, stateNow, dispatch } = journal
	const { checking, forms, screen: shownScreen } = useKept()
	const [news, setNews] = useState('')
	const [hasJustFinished, setHasJustFinished] = useState(false)
	const isChecking = shownScreen === 'checking'
	const firstId = firstIds(state)

	const fixing = isChecking && checking?.fixing ? asItIsNow(checking.fixing, state) : undefined
	const formOf = (goal: Goal) => forms[firstId(goal.id)]
	const setForm = (goal: Goal, form?: Form) =>
		keep((before) => ({ forms: { ...before.forms, [firstIds(stateNow())(goal.id)]: form } }), {
			isTyping: Boolean(form),
		})
	/** It went on another device or tab. With words typed about it, the form stays until they choose. */
	const isHeldOpen =
		fixing && !isOpen(fixing) && hasTyped(fixing, formOf(fixing) ?? newForm(fixing))
	const toFix = fixing && (isOpen(fixing) || isHeldOpen) ? fixing : undefined
	/** Its first step, or one they've typed about that has finished elsewhere since. */
	const isTypedStep = (goal: Goal) => {
		const form = formOf(goal)
		return goal.parentId === toFix?.id && form !== undefined && hasTyped(goal, form)
	}
	const step =
		toFix && (Object.values(state.goals).find(isTypedStep) ?? openSteps(state.goals, toFix.id)[0])

	const screen = isChecking ? screenIn(checking, state) : null
	// An empty list may only be catching up, and shows the box for new thoughts meanwhile.
	const isOver = isChecking && !screen && !toFix && state.order.length > 0

	// Everything left was checked, finished or taken off on another device or tab.
	useEffect(() => {
		if (isOver && journal.status !== 'loading') keep(() => ({ screen: null, checking: null }))
	}, [isOver, journal.status])

	// One that goes while they're looking at it mustn't just be swapped for the next.
	const answered = useRef(new Set<string>())
	const shownGoal = screen?.goals.length === 1 && !toFix ? screen.goals[0] : undefined
	const before = useRef<Goal | undefined>(undefined)
	useEffect(() => {
		const was = before.current
		before.current = shownGoal
		if (!was || was.id === shownGoal?.id || answered.current.has(was.id)) return
		const is = asItIsNow(was.id, state)
		if (!isChecking || !is || isUnchecked(is) || is.id === checking?.again) return
		const name = `“${shortName(was.title)}”`
		const what = isOpen(is) ? `${name} was checked` : `${name} came off your list`
		setNews(`${what} on another device or tab.`)
	}, [shownGoal, state, isChecking, checking])

	/** Takes these out and shows what's next, or the notes if that was the last. */
	const moveOn = (done: readonly string[], change: Partial<Checking> = {}) => {
		for (const id of done) answered.current.add(id)
		setNews('')
		const latest = stateNow()
		const isDone = (id: string) =>
			done.includes(id) || done.includes(asItIsNow(id, latest)?.id ?? '')
		swapScreen(() => {
			keep(({ checking }) => {
				if (!checking) return { screen: null }
				const screens = checking.screens.map((ids) => ids.filter((id) => !isDone(id)))
				const next = { ...checking, screens, fixing: null, ...change }
				return screenIn(next, latest) ? { checking: next } : { screen: null, checking: null }
			})
			setHasJustFinished(true)
		})
	}

	return {
		news,
		/** True from the first yes, for catching the second tap of a double tap on the last one. */
		hasJustFinished,
		place: (screen?.place ?? 0) + 1,
		howMany: checking?.screens.length ?? 0,
		cards: screen?.goals.map((goal) => toCheck(goal, state, now)) ?? [],
		toFix: toFix && {
			goal: toFix,
			form: formOf(toFix) ?? newForm(toFix),
			step,
			stepForm: step && (formOf(step) ?? newForm(step)),
		},
		setForm,

		start: () => {
			const screens = planChecks(uncheckedGoals(stateNow()), new Date())
			answered.current.clear()
			swapScreen(() =>
				keep(() => ({
					screen: 'checking',
					checking: { screens, fixing: null, again: null },
				})),
			)
		},

		/** What was on the screen when they said yes, with "the rest" in view or not. */
		yes: (isRestOpen: boolean) => {
			if (!screen) return
			const each = screen.goals.flatMap((goal) => toCheck(goal, state, now).seen(isRestOpen))
			const result = dispatch({ type: 'confirm', each })
			if (!result.ok) return setNews(result.message)
			const latest = stateNow()
			const done = screen.goals.filter(({ id }) => {
				const goal = asItIsNow(id, latest)
				return !goal || !isUnchecked(goal)
			})
			const isAll = done.length === screen.goals.length
			if (isAll) return moveOn(done.map(({ id }) => id))
			setNews(CHANGED_MEANWHILE)
		},

		fix: (goalId: string) => {
			setNews('')
			swapScreen(() =>
				keep(({ checking }) => ({ checking: checking && { ...checking, fixing: goalId } })),
			)
		},

		/** Saves what they put right. Everything in the form was in front of them, so it's all theirs. */
		fixed: (): string | null => {
			if (!toFix) return null
			const form = formOf(toFix) ?? newForm(toFix)
			const isAnotherKind = (form.picked ?? kindOf(toFix)) !== kindOf(toFix)
			const stepForm = step && !isAnotherKind ? formOf(step) : undefined
			const own = changeIn(toFix, form)
			const first = step && stepForm ? changeIn(step, stepForm) : null
			const problem = own.problem ?? first?.problem
			if (problem) return problem
			if (isSetAside([first?.change.title])) return ''

			const changed = changing.change(toFix.id, own.change)
			if (!changed.ok) return changed.problem
			if (step && first) {
				const isThere = stateNow().goals[step.id]
				if (isThere && ['ready', 'agreed'].includes(isThere.status)) {
					const problem = changing.change(step.id, first.change)
					if (!problem.ok) return problem.problem
				} else if (stepForm) journal.tell(leftIn(step, stepForm))
				setForm(step)
			}
			setForm(toFix)
			if (isAnotherKind && isOpen(toFix)) {
				// It has new guesses now, so it comes up again.
				answered.current.add(toFix.id)
				swapScreen(() =>
					keep(({ checking }) => ({
						checking: checking && { ...checking, fixing: null, again: changed.goalId },
					})),
				)
				return null
			}
			const latest = stateNow()
			const goal = latest.goals[changed.goalId]
			if (goal) dispatch({ type: 'confirm', each: toCheck(goal, latest, now).seen(true) })
			moveOn([toFix.id, changed.goalId])
			return null
		},

		/** Closes the form without what was typed in it. */
		leaveAsItWas: () => {
			if (!toFix) return
			setForm(toFix)
			if (step) setForm(step)
			if (!isOpen(toFix)) return moveOn([toFix.id])
			swapScreen(() =>
				keep(({ checking }) => ({ checking: checking && { ...checking, fixing: null } })),
			)
		},

		forget: () => {
			if (!toFix) return
			dispatch({ type: 'remove', goalId: toFix.id })
			setForm(toFix)
			if (step) setForm(step)
			announce(`“${shortName(toFix.title)}” is off your list.`)
			moveOn([toFix.id])
		},

		later: () => {
			announce('That’s fine. It’s all on your list.')
			setNews('')
			swapScreen(() => {
				keep(() => ({ screen: null, checking: null }))
				setHasJustFinished(true)
			})
		},
	}
}
