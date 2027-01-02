import { useId } from 'react'
import { Choice } from '@/components/molecules/Choice'
import type { Goal, Reflection } from '@/core/types'

export const FEEDBACK_ID = 'feedback'

interface Props {
	goal: Goal
	waiting: number
	/** The answers so far. They're kept outside, so that they outlast this page. */
	reflection: Reflection
	onAnswer: (reflection: Reflection) => void
	onSave: (reflection: Reflection) => void
}

/** How something that's done went, for anyone who wants to say. Nudge learns from it either way. */
export function Feedback({ goal, waiting, reflection, onAnswer, onSave }: Props) {
	/** From another device or tab, while this one had a note half written. */
	const isAnswered = goal.reflection !== null
	const noteId = useId()
	const set = (patch: Partial<Reflection>) => onAnswer({ ...reflection, ...patch })

	return (
		<section aria-labelledby={FEEDBACK_ID} className="panel space-y-5 p-6" data-testid="feedback">
			<div>
				<p className="eyebrow text-accent">Done</p>
				<h2 id={FEEDBACK_ID} className="mt-1 text-2xl font-bold">
					{goal.title}
				</h2>
				<p className="mt-2 text-muted">
					Nice work. A couple of quick questions help Nudge pitch the next one.
				</p>
			</div>

			<YesNo
				label="Did it push you outside your comfort zone?"
				value={reflection.stretched}
				onChange={(v) => set({ stretched: v })}
			/>
			<Choice
				label="How long did it take?"
				value={reflection.took}
				options={[
					['less', 'Less than I thought'],
					['about-right', 'About right'],
					['more', 'Longer than I thought'],
				]}
				onChange={(v) => set({ took: v })}
			/>

			<div className="space-y-2">
				<label htmlFor={noteId} className="font-bold">
					Anything to remember for next time?{' '}
					<span className="font-normal text-muted">(optional)</span>
				</label>
				<textarea
					id={noteId}
					rows={2}
					maxLength={1000}
					value={reflection.note ?? ''}
					onChange={(e) => set({ note: e.target.value || undefined })}
					className="w-full rounded-2xl border border-edge bg-paper p-3"
				/>
			</div>

			{isAnswered && (
				<p>
					You’ve answered this on another device or tab. Saving keeps what you’ve written here too.
				</p>
			)}

			<div className="flex flex-wrap gap-3">
				<button type="button" className="btn-primary" onClick={() => onSave(reflection)}>
					Save
				</button>
				<button type="button" className="btn-ghost" onClick={() => onSave({})}>
					Skip the questions
				</button>
				{waiting > 0 && <p className="self-center text-sm text-muted">{waiting} more after this</p>}
			</div>
		</section>
	)
}

function YesNo({
	label,
	value,
	onChange,
}: {
	label: string
	value?: boolean
	onChange: (v: boolean) => void
}) {
	return (
		<Choice
			label={label}
			value={value === undefined ? undefined : value ? 'yes' : 'no'}
			options={[
				['yes', 'Yes'],
				['no', 'No'],
			]}
			onChange={(v) => onChange(v === 'yes')}
		/>
	)
}
