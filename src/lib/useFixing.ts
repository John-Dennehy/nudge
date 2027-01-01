import { asTyped, wordsIn } from '@/core/asTyped'
import { asItIsNow, firstIds, type ToCheck, toCheck, type View } from '@/core/checking'
import { setAside } from '@/core/distress'
import { changeIn, type Form, goneFrom, hasTyped, leftIn, newForm, viewForm } from '@/core/goalForm'
import { isOpen, openSteps } from '@/core/journal'
import { kindOf, partOf, type Typed } from '@/core/kinds'
import type { Goal, NudgeState } from '@/core/types'
import { keep, keptNow } from './keptHere'
import type { Changed, useChangingGoals } from './useChangingGoals'
import type { useJournal } from './useJournal'
import { useKept } from './useKept'

interface Options {
	journal: ReturnType<typeof useJournal>
	changing: ReturnType<typeof useChangingGoals>
	isSetAside: (boxes: (string | undefined)[]) => boolean
	now: Date
	/** Which one they're putting right, if any. */
	goalId: string | null
}

/** What came of saving it: what to say, or the goal it is now and if that has new guesses. */
type Fixed = { problem: string } | { problem: null; goalId: string; isGuessedAgain: boolean }

/** The same after a "Yes". Stale is when it isn't what the card said any more. */
type CardSaved = { isStale: true } | { problem: string } | { goalId: string; isAgreed: boolean }

/** Whether two cards say the same. */
const isSame = (one: ToCheck, other: ToCheck) => {
	const said = ({ name, lines, more, minutes }: ToCheck) =>
		JSON.stringify([name, lines, more, minutes])
	return said(one) === said(other)
}

/** Putting right what Nudge got wrong about one thing, along with the first step for it. */
export function useFixing({ journal, changing, isSetAside, now, goalId }: Options) {
	const { state, stateNow, dispatch, calibration } = journal
	const { forms } = useKept()
	const firstId = firstIds(state)
	const formOf = (goal: Goal) => forms[firstId(goal.id)] ?? newForm(goal)
	const setForm = (goal: Goal, form?: Form) =>
		keep((before) => ({ forms: { ...before.forms, [firstIds(stateNow())(goal.id)]: form } }), {
			isTyping: Boolean(form),
		})

	const asked = goalId ? asItIsNow(goalId, state) : undefined
	// It may have gone on another device or tab. With words typed about it, the form stays until they
	// choose.
	const isHere = asked && (isOpen(asked) || hasTyped(asked, formOf(asked)))
	const goal = isHere ? asked : undefined
	const isTyped = (each: Goal) => hasTyped(each, formOf(each))
	const stepOf = (parent: Goal, { goals }: NudgeState = state) =>
		// One they've typed about that has finished elsewhere since comes first.
		Object.values(goals).find((each) => each.parentId === parent.id && isTyped(each)) ??
		openSteps(goals, parent.id)[0]
	const isStarted = (each: Goal) =>
		formOf(each).picked !== null || [each, stepOf(each)].some((one) => one && isTyped(one))
	const step = goal && stepOf(goal)

	const close = (each: Goal) => {
		for (const one of [each, stepOf(each)]) if (one && forms[firstId(one.id)]) setForm(one)
	}

	/** A card for it, with what they've typed about it already on there. */
	const cardOf = (each: Goal, state: NudgeState): ToCheck => {
		if (!isStarted(each)) return toCheck(each, state, now)
		const step = stepOf(each, state)
		const typed = [...(step && isOpen(step) && isTyped(step) ? [step] : []), each]
		let ids = 0
		const ctx = { now, newId: () => `typed ${++ids}`, calibration }
		const notMeant = new Set(keptNow().notMeant)
		const is = asTyped(
			each,
			typed.map((goal) => ({ goal, form: formOf(goal) })),
			state,
			ctx,
			(words) => words.every((each) => !setAside(each ?? '', notMeant).found.length),
		)
		return { ...toCheck(is.goal, is.state, now), goalId: each.id }
	}

	/** Saves what's typed about it, without saying anything about the rest. */
	const saveTyped = (goal: Goal): Changed => {
		const form = formOf(goal)
		const step = stepOf(goal)
		const own = changeIn(goal, form)
		const first = step && isTyped(step) ? changeIn(step, formOf(step)) : null
		const problem = own.problem ?? first?.problem
		if (problem) return { ok: false, problem }
		if (isSetAside([first?.change.title, ...wordsIn(own.change)])) return { ok: false, problem: '' }

		// The step goes first, so that it's known to be theirs if the whole thing becomes another kind.
		if (step && first) {
			const now = stateNow().goals[step.id]
			if (now && isOpen(now)) {
				const changed = changing.change(step.id, first.change)
				if (!changed.ok) return changed
			} else journal.tell(leftIn(step, formOf(step)))
			setForm(step)
		}
		const changed = changing.change(goal.id, own.change)
		if (changed.ok) setForm(goal)
		return changed
	}

	return {
		goal,
		isGone: goal !== undefined && goneFrom(goal) !== null,
		view: goal && viewForm(goal, formOf(goal), now, step && { step, stepForm: formOf(step) }),
		cardOf: (each: Goal) => cardOf(each, state),
		/** Whether they've started changing it, and it isn't saved. */
		isStarted,
		/** Lets go of what's typed about it. */
		close,

		answer: ({ name, isStep }: { name: string; isStep: boolean }, words: string) => {
			const about = isStep ? step : goal
			if (!about) return
			const form = formOf(about)
			setForm(about, { ...form, typed: { ...form.typed, [name]: words } })
		},
		pickKind: (picked: Form['picked']) => goal && setForm(goal, { ...formOf(goal), picked }),

		/** What's typed about it, for putting back if they undo taking it off. */
		typedAbout: (each: Goal) => {
			const step = stepOf(each)
			return { own: forms[firstId(each.id)], step: step && forms[firstId(step.id)] }
		},
		/** Puts that back, now that it's on the list again as a copy. */
		putBack: (goalId: string, { own, step }: { own?: Form; step?: Form }) => {
			const goal = asItIsNow(goalId, stateNow())
			const first = goal && openSteps(stateNow().goals, goal.id)[0]
			if (goal && own) setForm(goal, own)
			if (first && step) setForm(first, step)
		},

		/** Saves it. What they had in front of them is theirs now, apart from a day they left alone. */
		save: (view: View): Fixed => {
			if (!goal) return { problem: '' }
			const { picked } = formOf(goal)
			const before = stateNow()
			const changed = saveTyped(goal)
			if (!changed.ok) return changed
			const isGuessedAgain = isOpen(goal) && (picked ?? kindOf(goal)) !== kindOf(goal)
			const latest = stateNow()
			const is = latest.goals[changed.goalId]
			if (is && !isGuessedAgain) {
				// Something Nudge guessed again from a new name wasn't in front of them.
				const each = toCheck(is, latest, now)
					.seen(view)
					.flatMap(({ goalId, seen }) => {
						const was = before.goals[goalId]
						const parts = Object.entries(seen).filter(
							([part, value]) => was && partOf(was, part as Typed) === value,
						)
						return parts.length ? [{ goalId, seen: Object.fromEntries(parts) }] : []
					})
				dispatch({ type: 'confirm', each })
			}
			return { problem: null, goalId: changed.goalId, isGuessedAgain }
		},

		/**
		 * "Yes" to a card that has what they typed on it: saves that, and all of what was on the card is
		 * theirs. With something wrong, or something to read first, they need the form again.
		 */
		saveCard: (each: Goal, card: ToCheck, view: View): CardSaved => {
			const latest = stateNow()
			const is = latest.goals[each.id]
			if (!is || !isSame(cardOf(is, latest), card)) return { isStale: true }
			const step = stepOf(each)
			const form = viewForm(each, formOf(each), now, step && { step, stepForm: formOf(step) })
			const boxes = [form.title, ...(form.minutes ? [form.minutes] : []), ...form.rest]
			if (form.status || boxes.some(({ news }) => news)) return { problem: '' }
			const changed = saveTyped(each)
			if (!changed.ok) return { problem: changed.problem }
			const after = stateNow()
			const saved = after.goals[changed.goalId]
			const savedCard = saved && toCheck(saved, after, now)
			// A guess can come out differently as the evening starts. Then they have yet to see it.
			const isAgreed = savedCard !== undefined && isSame(savedCard, card)
			if (isAgreed) dispatch({ type: 'confirm', each: savedCard.seen(view) })
			return { goalId: changed.goalId, isAgreed }
		},
	}
}
