import { type FormEvent, useId, useState } from 'react'
import { fromDateInput, toDateInput } from '@/core/dates'
import { goalLine } from '@/core/guess'
import { listGoals } from '@/core/journal'
import { MAX_TEXT } from '@/core/limits'
import type { EditPatch, Goal, NudgeState } from '@/core/types'

/** Links to this go straight to the full list. */
export const FULL_LIST_ID = 'everything'

interface Props {
	state: NudgeState
	now: Date
	onPick: (goalId: string) => void
	onRemove: (goalId: string) => void
	/** Saves a change and returns a problem to show, or null when it worked. */
	onEdit: (goalId: string, title: string | undefined, patch: EditPatch) => string | null
}

/** The full list, open below the focus cards: scroll past them to see everything. */
export function Everything({ state, now, onPick, onRemove, onEdit }: Props) {
	const open = listGoals(state, (g) => ['shaping', 'ready', 'split', 'agreed'].includes(g.status))
	if (!open.length) return null
	const children = (id: string) => open.filter((g) => g.parentId === id)
	const top = open.filter(
		(g) => !g.parentId || !state.goals[g.parentId] || state.goals[g.parentId]?.status === 'removed',
	)
	const row = (goal: Goal) => (
		<Row goal={goal} now={now} onPick={onPick} onRemove={onRemove} onEdit={onEdit} />
	)

	return (
		<section aria-labelledby={FULL_LIST_ID} className="panel p-5">
			<h2 id={FULL_LIST_ID} tabIndex={-1} className="scroll-mt-4 text-xl font-bold">
				Everything ({open.length})
			</h2>
			<p className="mt-2 text-sm text-muted">
				Nudge guessed the details. Tap a goal to change them.
			</p>
			<ul className="mt-4 space-y-2">
				{top.map((goal) => (
					<li key={goal.id}>
						{row(goal)}
						{children(goal.id).length > 0 && (
							<ul className="mt-2 ml-1 space-y-2 border-l-2 border-edge pl-1 sm:ml-5 sm:pl-4">
								{children(goal.id).map((step) => (
									<li key={step.id}>{row(step)}</li>
								))}
							</ul>
						)}
					</li>
				))}
			</ul>
		</section>
	)
}

/**
 * Laying out a list of names longer than this holds up the whole page. Only a pasted address or a
 * very long thought gets there, and tapping it still shows all of it.
 */
const MOST_SHOWN = 500

const startOf = (title: string) =>
	title.length > MOST_SHOWN ? `${title.slice(0, MOST_SHOWN)}…` : title

const STATUS: Record<string, string> = {
	shaping: 'Has a question waiting',
	split: 'Bigger goal, worked through in steps',
	ready: '',
	agreed: 'Doing now',
}

function Row({
	goal,
	now,
	onPick,
	onRemove,
	onEdit,
}: {
	goal: Goal
	now: Date
	onPick: (id: string) => void
	onRemove: (id: string) => void
	onEdit: Props['onEdit']
}) {
	const [editing, setEditing] = useState(false)
	const canEdit = goal.status !== 'split'
	const line = goalLine({ ...goal, title: startOf(goal.title) }, now)
	const status = STATUS[goal.status]

	return (
		<div className="rounded-2xl bg-paper px-4 py-3">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="min-w-0">
					{canEdit ? (
						<button
							type="button"
							className="max-w-full text-left font-bold underline-offset-4 hover:underline"
							aria-expanded={editing}
							onClick={() => setEditing((e) => !e)}
						>
							{line}
						</button>
					) : (
						<p className="font-bold">{line}</p>
					)}
					{status && <p className="text-sm text-muted">{status}</p>}
				</div>
				<div className="flex flex-wrap gap-1">
					{goal.status === 'ready' && (
						<button type="button" className="btn-ghost text-sm" onClick={() => onPick(goal.id)}>
							Do this
						</button>
					)}
					<button
						type="button"
						className="btn-ghost text-sm"
						onClick={() => onRemove(goal.id)}
						aria-label={`Remove “${goal.title}”`}
					>
						Remove
					</button>
				</div>
			</div>
			{editing && (
				<EditGoal
					goal={goal}
					onSave={(title, patch) => {
						const problem = onEdit(goal.id, title, patch)
						if (!problem) setEditing(false)
						return problem
					}}
					onCancel={() => setEditing(false)}
				/>
			)}
		</div>
	)
}

const FIELD = 'min-h-11 w-full rounded-2xl border border-edge bg-surface px-4'

/** The most letters a part of a goal usually has. */
const USUAL_LONGEST = 200

/** A part longer than usual came from a long thought, and has to stay possible to change. */
const room = (was: string | null) => ((was?.length ?? 0) > USUAL_LONGEST ? MAX_TEXT : USUAL_LONGEST)

/** Every part of a goal, pre-filled with Nudge's guesses, to change any of them. */
function EditGoal({
	goal,
	onSave,
	onCancel,
}: {
	goal: Goal
	onSave: (title: string | undefined, patch: EditPatch) => string | null
	onCancel: () => void
}) {
	const id = useId()
	const { smart } = goal
	const [title, setTitle] = useState(goal.title)
	const [specific, setSpecific] = useState(smart.specific ?? '')
	const [measurable, setMeasurable] = useState(smart.measurable ?? '')
	const [minutes, setMinutes] = useState(smart.minutes ? String(smart.minutes) : '')
	const [due, setDue] = useState(smart.dueAt ? toDateInput(smart.dueAt) : '')
	const [relevant, setRelevant] = useState(smart.relevant ?? '')
	const [problem, setProblem] = useState<string | null>(null)

	const save = (e: FormEvent) => {
		e.preventDefault()
		const patch: EditPatch = {}
		const text = (value: string, was: string | null) =>
			value.trim() && value.trim() !== was ? value.trim() : undefined
		patch.specific = text(specific, smart.specific)
		patch.measurable = text(measurable, smart.measurable)
		patch.relevant = text(relevant, smart.relevant)
		if (minutes.trim()) {
			const count = Math.round(Number(minutes))
			if (!Number.isFinite(count) || count < 1) return setProblem('Minutes needs to be a number.')
			if (count !== smart.minutes) patch.minutes = count
		}
		if (due && due !== (smart.dueAt ? toDateInput(smart.dueAt) : '')) {
			const day = fromDateInput(due)
			if (!day) return setProblem('Pick a day from the calendar.')
			patch.dueAt = day.toISOString()
		}
		for (const key of Object.keys(patch) as (keyof EditPatch)[]) {
			if (patch[key] === undefined) delete patch[key]
		}
		const newTitle = text(title, goal.title)
		if (!newTitle && Object.keys(patch).length === 0) return onCancel()
		setProblem(onSave(newTitle, patch))
	}

	const field = (label: string, key: string, input: React.ReactNode) => (
		<div className="space-y-1">
			<label htmlFor={`${id}-${key}`} className="eyebrow">
				{label}
			</label>
			{input}
		</div>
	)

	return (
		<form onSubmit={save} className="mt-3 grid gap-3 sm:grid-cols-2" aria-label="Change this goal">
			{field(
				'What it is',
				'title',
				<input
					id={`${id}-title`}
					className={FIELD}
					value={title}
					maxLength={room(goal.title)}
					onChange={(e) => setTitle(e.target.value)}
				/>,
			)}
			{field(
				'First thing to do',
				'specific',
				<input
					id={`${id}-specific`}
					className={FIELD}
					value={specific}
					maxLength={room(smart.specific)}
					onChange={(e) => setSpecific(e.target.value)}
				/>,
			)}
			{field(
				'Done when',
				'measurable',
				<input
					id={`${id}-measurable`}
					className={FIELD}
					value={measurable}
					maxLength={room(smart.measurable)}
					onChange={(e) => setMeasurable(e.target.value)}
				/>,
			)}
			{field(
				'Minutes',
				'minutes',
				<input
					id={`${id}-minutes`}
					className={FIELD}
					type="number"
					inputMode="numeric"
					min={1}
					max={Math.max(600, smart.minutes ?? 0)}
					value={minutes}
					onChange={(e) => setMinutes(e.target.value)}
				/>,
			)}
			{field(
				'Done by',
				'due',
				<input
					id={`${id}-due`}
					className={FIELD}
					type="date"
					value={due}
					onChange={(e) => setDue(e.target.value)}
				/>,
			)}
			{field(
				'Why it matters',
				'relevant',
				<input
					id={`${id}-relevant`}
					className={FIELD}
					value={relevant}
					maxLength={room(smart.relevant)}
					onChange={(e) => setRelevant(e.target.value)}
				/>,
			)}
			{problem && (
				<p role="alert" className="text-sm font-bold text-ink sm:col-span-2">
					{problem}
				</p>
			)}
			<div className="flex gap-2 sm:col-span-2">
				<button type="submit" className="btn-primary">
					Save
				</button>
				<button type="button" className="btn-ghost" onClick={onCancel}>
					Cancel
				</button>
			</div>
		</form>
	)
}
