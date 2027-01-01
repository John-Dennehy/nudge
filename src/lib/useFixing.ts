import { asItIsNow, firstIds, toCheck, type View } from '@/core/checking'
import { changeIn, type Form, goneFrom, hasTyped, leftIn, newForm, viewForm } from '@/core/goalForm'
import { isOpen, openSteps } from '@/core/journal'
import { kindOf } from '@/core/kinds'
import type { Goal } from '@/core/types'
import { keep } from './keptHere'
import type { useChangingGoals } from './useChangingGoals'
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

/** Putting right what Nudge got wrong about one thing, along with the first step for it. */
export function useFixing({ journal, changing, isSetAside, now, goalId }: Options) {
	const { state, stateNow, dispatch } = journal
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
	const stepOf = (parent: Goal) =>
		// One they've typed about that has finished elsewhere since comes first.
		Object.values(state.goals).find((each) => each.parentId === parent.id && isTyped(each)) ??
		openSteps(state.goals, parent.id)[0]
	const step = goal && stepOf(goal)

	const close = (each: Goal) => {
		for (const one of [each, stepOf(each)]) if (one && forms[firstId(one.id)]) setForm(one)
	}

	return {
		goal,
		isGone: goal !== undefined && goneFrom(goal) !== null,
		view: goal && viewForm(goal, formOf(goal), now, step && { step, stepForm: formOf(step) }),
		/** Whether they've started changing it, and it isn't saved. */
		isStarted: (each: Goal) => [each, stepOf(each)].some((one) => one && isTyped(one)),
		/** Lets go of what's typed about it. */
		close,

		answer: ({ name, isStep }: { name: string; isStep: boolean }, words: string) => {
			const about = isStep ? step : goal
			if (!about) return
			const form = formOf(about)
			setForm(about, { ...form, typed: { ...form.typed, [name]: words } })
		},
		pickKind: (picked: Form['picked']) => goal && setForm(goal, { ...formOf(goal), picked }),

		/** Saves it. What they had in front of them is theirs now, apart from a day they left alone. */
		save: (view: View): Fixed => {
			if (!goal) return { problem: '' }
			const form = formOf(goal)
			const own = changeIn(goal, form)
			const first = step && isTyped(step) ? changeIn(step, formOf(step)) : null
			const problem = own.problem ?? first?.problem
			if (problem) return { problem }
			if (isSetAside([first?.change.title])) return { problem: '' }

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
			if (!changed.ok) return changed
			setForm(goal)
			const isGuessedAgain = isOpen(goal) && (form.picked ?? kindOf(goal)) !== kindOf(goal)
			const latest = stateNow()
			const is = latest.goals[changed.goalId]
			if (is && !isGuessedAgain)
				dispatch({ type: 'confirm', each: toCheck(is, latest, now).seen(view) })
			return { problem: null, goalId: changed.goalId, isGuessedAgain }
		},
	}
}
