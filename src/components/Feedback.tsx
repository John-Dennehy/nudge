import { useId, useState } from 'react'
import { Button } from '@/components/atoms/Button'
import { Choice } from '@/components/molecules/Choice'
import type { Goal, Reflection } from '@/core/types'

interface Props {
	goal: Goal
	waiting: number
	/** How many others' days went by at the same time as this one's. */
	wentBy: number
	onPutBackAll: () => void
	/** The step Nudge has already picked instead, when this one was for something bigger. */
	anotherWayIn: string | null
	/** True when Nudge has stopped bringing up steps for a while. */
	isResting: boolean
	onSave: (reflection: Reflection, retry: boolean) => void
}

const CAUSE: Record<string, string> = {
	'never-started': 'It never got started, so getting going may have been the hard part.',
	'ran-out-of-time':
		'It was started but ran out of time, so it may have been bigger than it looked.',
}

/**
 * Reflecting is optional: Nudge learns from the pattern either way. These questions add detail
 * when there's time for them.
 */
export function Feedback({
	goal,
	waiting,
	wentBy,
	onPutBackAll,
	anotherWayIn,
	isResting,
	onSave,
}: Props) {
	const failed = goal.status === 'failed'
	const [reflection, setReflection] = useState<Reflection>({})
	const [wantsRetry, setWantsRetry] = useState(true)
	const retry = failed && wantsRetry && !anotherWayIn && !isResting
	const noteId = useId()
	const set = (patch: Partial<Reflection>) => setReflection((r) => ({ ...r, ...patch }))

	return (
		<section aria-labelledby="feedback" className="panel space-y-5 p-6" data-testid="feedback">
			<div>
				<p className={failed ? 'eyebrow text-ink' : 'eyebrow text-accent'}>
					{failed ? (goal.auto ? 'Failed: its date passed' : 'Failed') : 'Done'}
				</p>
				<h2 id="feedback" className="mt-1 text-2xl font-bold">
					{goal.title}
				</h2>
				<p className="mt-2 text-muted">
					{failed
						? `That’s feedback, not a verdict. ${goal.cause ? CAUSE[goal.cause] : ''}`
						: 'Nice work. A couple of quick questions help Nudge pitch the next one.'}
				</p>
			</div>

			{failed ? (
				<>
					<YesNo
						label="Was it a reasonable goal?"
						value={reflection.reasonable}
						onChange={(v) => set({ reasonable: v })}
					/>
					<YesNo
						label="Did you feel overwhelmed?"
						value={reflection.overwhelmed}
						onChange={(v) => set({ overwhelmed: v })}
					/>
				</>
			) : (
				<>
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
				</>
			)}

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

			{failed && anotherWayIn && (
				<p className="font-bold">There’s another way in, if you fancy it: “{anotherWayIn}”.</p>
			)}
			{failed && isResting && (
				<p>Nudge will leave this be for now, and ask another day if you still want it.</p>
			)}
			{failed && !anotherWayIn && !isResting && (
				<label className="flex items-center gap-3">
					<input
						type="checkbox"
						checked={wantsRetry}
						onChange={(e) => setWantsRetry(e.target.checked)}
						className="size-5 accent-accent"
					/>
					Try again with a better-sized goal
				</label>
			)}

			<div className="flex flex-wrap gap-3">
				<button type="button" className="btn-primary" onClick={() => onSave(reflection, retry)}>
					Save
				</button>
				<button type="button" className="btn-ghost" onClick={() => onSave({}, retry)}>
					Skip the questions
				</button>
				{wentBy > 0 && (
					<p className="self-center">
						{wentBy === 1 ? 'Another day' : `${wentBy} other days`} went by too. That’s fine.{' '}
						<Button look="link" onClick={onPutBackAll}>
							Put {wentBy === 1 ? 'it' : 'them'} back on my list
						</Button>
					</p>
				)}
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
