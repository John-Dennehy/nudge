import { type FormEvent, useEffect, useRef, useState } from 'react'
import { GoalFields } from '@/components/GoalFields'
import type { Change } from '@/core/decide'
import { changeIn, type Form } from '@/core/goalForm'
import { kindOf } from '@/core/kinds'
import { shortName } from '@/core/shortName'
import type { Goal } from '@/core/types'

interface Props {
	goal: Goal
	form: Form
	onForm: (form: Form) => void
	/** How it went, if it isn't on the list any more. */
	gone: 'removed' | 'finished' | null
	/** Puts the keyboard straight in the name. */
	startsInName: boolean
	/** Saves a change and returns a problem to show, or null when it worked. */
	onSave: (change: Change) => string | null
	onCancel: () => void
}

const hasWords = ({ title, pace, patch }: Change) =>
	Boolean(title || pace || Object.keys(patch).length)

/** Changes a goal from the full list. If the goal goes, this stays until they've chosen. */
export function EditGoal({ goal, form, onForm, gone, startsInName, onSave, onCancel }: Props) {
	const boxes = useRef<HTMLFormElement>(null)
	useEffect(() => {
		if (startsInName) boxes.current?.querySelector<HTMLElement>('[data-starts-here]')?.focus()
	}, [startsInName])
	const [problem, setProblem] = useState<string | null>(null)
	const isAnotherKind = (form.picked ?? kindOf(goal)) !== kindOf(goal)

	const save = (e: FormEvent) => {
		e.preventDefault()
		const { change, problem } = changeIn(goal, form)
		if (problem) return setProblem(problem)
		if (!gone && !isAnotherKind && !hasWords(change)) return onCancel()
		setProblem(onSave(change))
	}

	return (
		<form
			ref={boxes}
			onSubmit={save}
			className="mt-3 grid grid-cols-1 items-start gap-4 wrap-anywhere sm:grid-cols-2"
			aria-label={`Change this goal: “${shortName(goal.title)}”`}
		>
			<GoalFields goal={goal} form={form} onForm={onForm} gone={gone} />
			{problem && (
				<p role="alert" className="text-sm font-bold text-ink sm:col-span-2">
					{problem}
				</p>
			)}
			<div className="flex flex-wrap gap-2 sm:col-span-2">
				<button type="submit" className="btn-primary">
					{gone ? 'Add it again' : 'Save'}
				</button>
				<button type="button" className="btn-ghost" onClick={onCancel}>
					{gone ? 'Leave it out' : 'Cancel'}
				</button>
			</div>
		</form>
	)
}
