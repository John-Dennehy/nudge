import { type FormEvent, type ReactNode, useEffect, useId, useState } from 'react'
import { Choice } from '@/components/molecules/Choice'
import { type LeftOut, withWhatTheyGave } from '@/core/crossed'
import { describeDue, fromDateInput, toDateInput } from '@/core/dates'
import type { Change } from '@/core/decide'
import { KIND_NAMES, kindOf } from '@/core/kinds'
import { MAX_TEXT } from '@/core/limits'
import { shortName } from '@/core/shortName'
import type { EditPatch, Goal, GoalKind, Part } from '@/core/types'

interface Props {
	goal: Goal
	/** What's been typed and picked. It's kept outside, so that it outlasts the goal. */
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

const FIELD =
	'min-h-11 w-full min-w-0 rounded-2xl border border-edge bg-surface px-4 @max-[14rem]:px-2'

/** The most letters a part of a goal usually has. */
const USUAL_LONGEST = 200
const MOST_MINUTES = 600

/** A part longer than usual came from a long thought, and has to stay possible to change. */
const room = (was: string) => (was.length > USUAL_LONGEST ? MAX_TEXT : USUAL_LONGEST)

type Field = Exclude<Part, 'kind'> | 'title'
const FIELDS: Field[] = ['specific', 'measurable', 'pace', 'minutes', 'dueAt', 'relevant']

/** What each part is called, for each kind of thing. A part that isn't here doesn't apply to it. */
export const LABELS: Record<GoalKind, Partial<Record<Field, string>>> = {
	task: {
		title: 'What it is',
		specific: 'First thing to do',
		measurable: 'Done when',
		minutes: 'Minutes',
		dueAt: 'Done by',
		relevant: 'Why it matters',
	},
	job: {
		title: 'What it is',
		measurable: 'Done when',
		dueAt: 'Done by, or look at it again',
		relevant: 'Why it matters',
	},
	goal: {
		title: 'Where you want to get to',
		measurable: 'You’ll know you’re there when',
		pace: 'A pace that suits you',
		dueAt: 'Get there by, or look at it again',
		relevant: 'Why it matters',
	},
}

export interface Form {
	/** Only the boxes someone has typed in. */
	typed: Partial<Record<Field, string>>
	picked: GoalKind | null
	/** What it said when the form was opened. */
	atFirst: Record<Field | 'kind', string>
}

const inBoxes = ({ title, pace, smart }: Goal): Record<Field, string> => ({
	title,
	specific: smart.specific ?? '',
	measurable: smart.measurable ?? '',
	minutes: smart.minutes ? String(smart.minutes) : '',
	dueAt: smart.dueAt ? toDateInput(smart.dueAt) : '',
	relevant: smart.relevant ?? '',
	pace: pace ?? '',
})

export const newForm = (goal: Goal): Form => ({
	typed: {},
	picked: null,
	atFirst: { ...inBoxes(goal), kind: kindOf(goal) },
})

/** Whether a box has words that the goal doesn't have now. */
const isTypedIn = (goal: Goal, { typed }: Form, field: Field) =>
	!['', inBoxes(goal)[field]].includes((typed[field] ?? '').trim())

export const hasTyped = (goal: Goal, form: Form) =>
	(Object.keys(form.typed) as Field[]).some((field) => isTypedIn(goal, form, field))

/** What's typed in a form, as a change to save, and what's wrong with any of it. */
function changeIn(goal: Goal, form: Form): { change: Change; problem: string | null } {
	const kind = form.picked ?? kindOf(goal)
	const typed = (field: Field) =>
		LABELS[kind][field] && isTypedIn(goal, form, field) ? form.typed[field]?.trim() : undefined
	const patch: EditPatch = {}
	let problem: string | null = null
	for (const part of ['specific', 'measurable', 'relevant'] as const) {
		const words = typed(part)
		if (words) patch[part] = words
	}
	const minutes = typed('minutes')
	if (minutes) {
		const count = Math.round(Number(minutes))
		if (Number.isFinite(count) && count >= 1) patch.minutes = count
		else problem = 'Minutes needs to be a number.'
	}
	const day = typed('dueAt')
	if (day) {
		const dueAt = fromDateInput(day)
		if (dueAt) patch.dueAt = dueAt.toISOString()
		else problem ??= 'Pick a day from the calendar.'
	}
	const isAnotherKind = kind !== kindOf(goal)
	const change = { title: typed('title'), pace: typed('pace'), patch }
	return { change: isAnotherKind ? { ...change, kind } : change, problem }
}

/** What's typed in the form of something that's gone, for the box that outlasts the page. */
export function leftIn(goal: Goal, form: Form): LeftOut[] {
	if (!hasTyped(goal, form)) return []
	const left = withWhatTheyGave(goal, changeIn(goal, form).change)
	// The kind it is now may have no box for some of it.
	const labels = LABELS[form.picked ?? kindOf(goal)]
	const note = (['specific', 'pace'] as const)
		.filter((field) => !labels[field] && isTypedIn(goal, form, field))
		.map((field) => form.typed[field])
		.join('\n')
	const noRoom = { ...left, change: { patch: {} }, note, nowhere: 'noRoom' as const }
	return note ? [left, noRoom] : [left]
}

/** How sure Nudge is of a part it filled in. */
const GUESS = { fair: 'Nudge’s guess', unsure: 'Nudge isn’t sure' }

/** "A bigger job", without how it's done. */
const shortKind = (kind: GoalKind) => KIND_NAMES[kind].replace(/,.*/, '')

const GONE = {
	removed: 'This has come off your list.',
	finished: 'This has finished.',
}

const KIND_CHOICES = Object.entries(KIND_NAMES) as [GoalKind, string][]

/**
 * Every part of a goal, pre-filled with Nudge's guesses, to change any of them. Another device or
 * tab can change the goal while this is open. Boxes nobody has typed in follow along, and only
 * those the person did type in are saved. If the goal goes, this stays until they've chosen.
 */
export function EditGoal({ goal, form, onForm, gone, startsInName, onSave, onCancel }: Props) {
	const id = useId()
	useEffect(() => {
		if (startsInName) document.getElementById(`${id}-title`)?.focus()
	}, [id, startsInName])
	const { smart } = goal
	const was = inBoxes(goal)
	const { typed, picked, atFirst } = form
	const now = { ...was, ...typed }
	const kind = picked ?? kindOf(goal)
	const [problem, setProblem] = useState<string | null>(null)
	const isAnotherKind = kind !== kindOf(goal)
	const labels = LABELS[kind]

	const isTyped = (field: Field) => isTypedIn(goal, form, field)
	/** Given by the person, now or before. The first thing to do is often only the name again. */
	const isTheirs = (field: Field) =>
		isTyped(field) ||
		(goal.guesses !== null &&
			was[field] !== '' &&
			was[field] !== was.title &&
			field !== 'title' &&
			!goal.guesses[field])
	/** What won't come along to the new kind. It's said before saving, so it's never a surprise. */
	const leftBehind = isAnotherKind
		? FIELDS.filter((field) => !labels[field] && isTheirs(field)).map(
				(field) => `“${LABELS[kindOf(goal)][field]}”`,
			)
		: []

	const hasWords = ({ title, pace, patch }: Change) =>
		Boolean(title || pace || Object.keys(patch).length)

	const save = (e: FormEvent) => {
		e.preventDefault()
		const { change: toSave, problem } = changeIn(goal, form)
		if (problem) return setProblem(problem)
		if (!gone && !isAnotherKind && !hasWords(toSave)) return onCancel()
		setProblem(onSave(toSave))
	}

	const hasChangedKind = kindOf(goal) !== atFirst.kind
	/** What was typed for the kind it was before, and has no box now. */
	const noPlaceFor = ['title' as const, ...FIELDS].filter((name) => !labels[name] && isTyped(name))
	/** What someone said in the same place, on another device or tab, since this was opened. */
	const saidSince = (name: Field) => {
		if (!isTyped(name) || was[name] === atFirst[name]) return null
		if (name !== 'title' && goal.guesses?.[name]) return null
		return name === 'dueAt' && smart.dueAt ? describeDue(smart.dueAt, new Date()) : `“${was[name]}”`
	}

	const field = (name: Field, more?: React.ComponentProps<'input'>): ReactNode => {
		const label = labels[name]
		const trust = name === 'title' || isTyped(name) ? undefined : goal.guesses?.[name]
		// With another kind picked, the rest is about to be guessed afresh. What was typed stays on show.
		if (!label || (isAnotherKind && name !== 'title' && typed[name] === undefined)) return null
		const since = saidSince(name)
		return (
			<div className="space-y-1">
				<div className="flex flex-wrap justify-between gap-x-3">
					<label htmlFor={`${id}-${name}`} className="eyebrow">
						{label}
					</label>
					{trust && (
						<span id={`${id}-${name}-guess`} className="text-sm text-muted">
							{GUESS[trust]}
						</span>
					)}
				</div>
				<input
					id={`${id}-${name}`}
					className={FIELD}
					value={now[name]}
					maxLength={room(was[name])}
					aria-describedby={
						trust ? `${id}-${name}-guess` : since ? `${id}-${name}-since` : undefined
					}
					onChange={(e) => onForm({ ...form, typed: { ...typed, [name]: e.target.value } })}
					{...more}
				/>
				{since && (
					<p id={`${id}-${name}-since`} className="text-sm text-muted">
						This changed to {since} while you were typing. Saving puts yours there instead.
					</p>
				)}
			</div>
		)
	}

	return (
		<form
			onSubmit={save}
			className="mt-3 grid grid-cols-1 items-end gap-3 wrap-anywhere sm:grid-cols-2"
			aria-label={`Change this goal: “${shortName(goal.title)}”`}
		>
			{/* Always here, as screen readers only read out words that turn up in a place they know. */}
			<p role="status" className="empty:absolute sm:col-span-2">
				{gone && `${GONE[gone]} What you typed is still here. `}
				{hasChangedKind &&
					`This became ${shortKind(kindOf(goal)).toLowerCase()} on another device or tab.${
						Object.keys(typed).length ? ' What you typed is still here.' : ''
					}`}
				{hasChangedKind &&
					noPlaceFor.map(
						(name) =>
							` ${shortKind(kind)} has no place for “${typed[name]}” (${LABELS[atFirst.kind as GoalKind][name]}).`,
					)}
			</p>
			{/* A step belongs to something bigger, so it's always a quick one. */}
			{!goal.parentId && (
				<div className="sm:col-span-2">
					<Choice
						label={`What kind of thing is it?${goal.guesses?.kind === 'unsure' ? ` ${GUESS.unsure}.` : ''}`}
						value={kind}
						options={KIND_CHOICES}
						onChange={(kind) => onForm({ ...form, picked: kind })}
					/>
				</div>
			)}
			{field('title')}
			{isAnotherKind && (
				<p className="self-end text-muted">
					Nudge will guess the rest again. Anything you told it yourself stays
					{leftBehind.length > 0 &&
						`, apart from ${leftBehind.join(' and ')}, which ${shortKind(kind).toLowerCase()} doesn’t have`}
					.
				</p>
			)}
			{field('specific')}
			{field('measurable')}
			{field('pace')}
			{field('minutes', {
				type: 'number',
				inputMode: 'numeric',
				min: 1,
				max: Math.max(MOST_MINUTES, smart.minutes ?? 0),
			})}
			{field('dueAt', { type: 'date' })}
			{field('relevant')}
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
