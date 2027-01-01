import { GoalForm } from '@/components/organisms/GoalForm'
import type { Change } from '@/core/decide'
import { changeIn, type Form, goneFrom, viewForm } from '@/core/goalForm'
import { kindOf } from '@/core/kinds'
import { shortName } from '@/core/shortName'
import type { Goal } from '@/core/types'

interface Props {
	goal: Goal
	form: Form
	now: Date
	onForm: (form: Form) => void
	/** Puts the keyboard straight in the name. */
	startsInName: boolean
	/** Saves a change and returns a problem to show, or null when it worked. */
	onSave: (change: Change) => string | null
	onCancel: () => void
}

const hasWords = ({ title, pace, patch }: Change) =>
	Boolean(title || pace || Object.keys(patch).length)

/** Changes a goal from the full list. If the goal goes, this stays until they've chosen. */
export function EditGoal({ goal, form, now, onForm, startsInName, onSave, onCancel }: Props) {
	const isGone = goneFrom(goal) !== null
	const isAnotherKind = (form.picked ?? kindOf(goal)) !== kindOf(goal)
	return (
		<GoalForm
			name={`Change this goal: “${shortName(goal.title)}”`}
			{...viewForm(goal, form, now)}
			onAnswer={({ name }, words) => onForm({ ...form, typed: { ...form.typed, [name]: words } })}
			onKind={(kind) => onForm({ ...form, picked: kind })}
			saveWords={isGone ? 'Add it again' : 'Save'}
			onSave={() => {
				const { change, problem } = changeIn(goal, form)
				if (problem) return problem
				if (isGone || isAnotherKind || hasWords(change)) return onSave(change)
				onCancel()
				return null
			}}
			leaveWords={isGone ? 'Leave it out' : 'Cancel'}
			onLeave={onCancel}
			startsInName={startsInName}
		/>
	)
}
