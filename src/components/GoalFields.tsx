import { Answer } from '@/components/molecules/Answer'
import { Choice } from '@/components/molecules/Choice'
import { describeDue } from '@/core/dates'
import {
	FIELDS,
	type Field,
	type Form,
	inBoxes,
	isTypedIn,
	LABELS,
	MOST_MINUTES,
	room,
} from '@/core/goalForm'
import { KIND_NAMES, kindOf } from '@/core/kinds'
import type { Goal, GoalKind } from '@/core/types'

interface Props {
	goal: Goal
	/** What's been typed and picked. It's kept outside, so that it outlasts the goal. */
	form: Form
	onForm: (form: Form) => void
	/** How it went, if it isn't on the list any more. */
	gone: 'removed' | 'finished' | null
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
const QUICK_MINUTES = [2, 5, 15, 30].map((minutes) => ({
	value: String(minutes),
	label: `${minutes} min`,
}))

/** What someone said in the same place, on another device or tab, since this was opened. */
function saidSince(goal: Goal, form: Form, name: Field): string | null {
	const was = inBoxes(goal)
	if (!isTypedIn(goal, form, name) || was[name] === form.atFirst[name]) return null
	if (name !== 'title' && goal.guesses?.[name]) return null
	const { dueAt } = goal.smart
	const words = name === 'dueAt' && dueAt ? describeDue(dueAt, new Date()) : `“${was[name]}”`
	return `This changed to ${words} while you were typing. Saving puts yours there instead.`
}

/** One part of a goal, pre-filled with what it says now. */
function GoalField({
	goal,
	form,
	onForm,
	name,
	label,
}: Omit<Props, 'gone'> & { name: Field; label: string }) {
	const was = inBoxes(goal)
	const trust = name === 'title' || isTypedIn(goal, form, name) ? undefined : goal.guesses?.[name]
	const type = name === 'minutes' ? 'number' : name === 'dueAt' ? 'date' : undefined
	return (
		<Answer
			label={label}
			value={form.typed[name] ?? was[name]}
			onAnswer={(words) => onForm({ ...form, typed: { ...form.typed, [name]: words } })}
			trust={trust && GUESS[trust]}
			news={saidSince(goal, form, name)}
			type={type}
			maxLength={room(was[name])}
			range={
				type === 'number'
					? { min: 1, max: Math.max(MOST_MINUTES, goal.smart.minutes ?? 0) }
					: undefined
			}
			quickAnswers={type === 'number' ? QUICK_MINUTES : undefined}
			startsHere={name === 'title'}
		/>
	)
}

/**
 * Every part of a goal, pre-filled with Nudge's guesses, to change any of them. Another device or
 * tab can change the goal while this is open. Boxes nobody has typed in follow along.
 */
export function GoalFields({ goal, form, onForm, gone }: Props) {
	const { typed, picked, atFirst } = form
	const kind = picked ?? kindOf(goal)
	const isAnotherKind = kind !== kindOf(goal)
	const labels = LABELS[kind]
	const was = inBoxes(goal)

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
	const hasChangedKind = kindOf(goal) !== atFirst.kind
	/** What was typed for the kind it was before, and has no box now. */
	const noPlaceFor = ['title' as const, ...FIELDS].filter((name) => !labels[name] && isTyped(name))

	const field = (name: Field) => {
		const label = labels[name]
		// With another kind picked, the rest is about to be guessed afresh. What was typed stays on show.
		if (!label || (isAnotherKind && name !== 'title' && typed[name] === undefined)) return null
		return <GoalField goal={goal} form={form} onForm={onForm} name={name} label={label} />
	}

	return (
		<>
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
			<div className="sm:col-span-2">{field('title')}</div>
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
			{isAnotherKind && (
				<p className="text-muted sm:col-span-2">
					Nudge will guess the rest again. Anything you told it yourself stays
					{leftBehind.length > 0 &&
						`, apart from ${leftBehind.join(' and ')}, which ${shortKind(kind).toLowerCase()} doesn’t have`}
					.
				</p>
			)}
			{field('specific')}
			{field('minutes')}
			{field('pace')}
			{field('dueAt')}
			{field('measurable')}
			{field('relevant')}
		</>
	)
}

/** The first small step of something bigger, to change along with it. */
export function StepFields({ goal, form, onForm }: Omit<Props, 'gone'>) {
	return (
		<>
			<GoalField goal={goal} form={form} onForm={onForm} name="title" label="First small step" />
			<GoalField
				goal={goal}
				form={form}
				onForm={onForm}
				name="minutes"
				label="Minutes for that step"
			/>
		</>
	)
}
