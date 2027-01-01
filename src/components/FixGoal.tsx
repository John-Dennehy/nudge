import { type FormEvent, useState } from 'react'
import { Button } from '@/components/atoms/Button'
import { GoalFields, StepFields } from '@/components/GoalFields'
import type { Form } from '@/core/goalForm'
import { shortName } from '@/core/shortName'
import type { Goal } from '@/core/types'
import { useJustAppeared } from '@/lib/useJustAppeared'

interface Props {
	goal: Goal
	form: Form
	/** The first step, when it's something bigger. */
	step?: Goal
	stepForm?: Form
	onForm: (goal: Goal, form: Form) => void
	/** Saves it and returns a problem to show, or null when it worked. */
	onSave: () => string | null
	onLeave: () => void
	onForget: () => void
}

/** Puts right what Nudge got wrong, with the same boxes as changing it later. */
export function FixGoal({ goal, form, step, stepForm, onForm, onSave, onLeave, onForget }: Props) {
	const [problem, setProblem] = useState<string | null>(null)
	const justAppeared = useJustAppeared()
	const isOpen = ['ready', 'agreed', 'split'].includes(goal.status)
	const gone = isOpen ? null : goal.status === 'removed' ? 'removed' : 'finished'
	const save = (event: FormEvent) => {
		event.preventDefault()
		setProblem(onSave())
	}
	const isAnotherKind = form.picked !== null && form.picked !== form.atFirst.kind
	return (
		<form
			onSubmit={save}
			aria-label={`Put this right: “${shortName(goal.title)}”`}
			className="one-screen @container"
		>
			<h1 data-part className="text-headline font-bold motion-safe:animate-rise">
				What should it be?
			</h1>
			<div data-part className="grid grid-cols-1 gap-4 wrap-anywhere sm:grid-cols-2 *:min-w-0">
				<GoalFields goal={goal} form={form} onForm={(form) => onForm(goal, form)} gone={gone} />
				{step && stepForm && !isAnotherKind && !gone && (
					<StepFields goal={step} form={stepForm} onForm={(form) => onForm(step, form)} />
				)}
			</div>
			{problem && (
				<p role="alert" className="font-bold">
					{problem}
				</p>
			)}
			<div data-part className={`grid gap-3 ${justAppeared ? 'pointer-events-none' : ''}`}>
				<Button type="submit" look="primary" className="text-xl">
					{gone ? 'Add it again' : 'That’s better'}
				</Button>
				<Button look="quiet" onClick={onLeave}>
					{gone ? 'Leave it out' : 'Leave it as it was'}
				</Button>
				{!gone && (
					<Button look="link" onClick={onForget}>
						Forget this one
					</Button>
				)}
			</div>
		</form>
	)
}
