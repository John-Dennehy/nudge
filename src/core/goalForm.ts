import { type LeftOut, withWhatTheyGave } from './crossed'
import { describeDue, fromDateInput, toDateInput } from './dates'
import type { Change } from './decide'
import { FROM_ITS_NAME, isOpen } from './journal'
import { isGuess, KIND_NAMES, kindOf } from './kinds'
import { MAX_TEXT } from './limits'
import type { EditPatch, Goal, GoalKind, Part } from './types'

/**
 * What's in the form for changing a goal, and what it would change. Checking a goal and changing it
 * later both use this (components/organisms/GoalForm.tsx).
 */

/** The most letters a part of a goal usually has. */
const USUAL_LONGEST = 200
export const MOST_MINUTES = 600

/** A part longer than usual came from a long thought, and has to stay possible to change. */
export const room = (was: string) => (was.length > USUAL_LONGEST ? MAX_TEXT : USUAL_LONGEST)

export type Field = Exclude<Part, 'kind'> | 'title'
export const FIELDS: Field[] = ['specific', 'measurable', 'pace', 'minutes', 'dueAt', 'relevant']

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
		dueAt: 'By when, roughly?',
		relevant: 'Why it matters',
	},
	goal: {
		title: 'Where you want to get to',
		measurable: 'You’ll know you’re there when',
		pace: 'A pace that suits you',
		dueAt: 'By when, roughly?',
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

export const inBoxes = ({ title, pace, smart }: Goal): Record<Field, string> => ({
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

/** Picking the very day that Nudge had guessed makes it theirs, so that's a change too. */
const isOwnPick = (goal: Goal, field: Field) => field === 'dueAt' && isGuess(goal, field)

/** Whether a box has words that the goal doesn't have now. */
export const isTypedIn = (goal: Goal, { typed }: Form, field: Field) =>
	!['', isOwnPick(goal, field) ? '' : inBoxes(goal)[field]].includes((typed[field] ?? '').trim())

export const hasTyped = (goal: Goal, form: Form) =>
	(Object.keys(form.typed) as Field[]).some((field) => isTypedIn(goal, form, field))

/**
 * Whether what's typed there has somewhere to go. The first thing to do for a quick task becomes the
 * first step of something bigger, along with how long that takes.
 */
function hasPlace(goal: Goal, form: Form, field: Field): boolean {
	const kind = form.picked ?? kindOf(goal)
	if (LABELS[kind][field]) return true
	if (kindOf(goal) !== 'task' || !isTypedIn(goal, form, 'specific')) return false
	return field === 'specific' || field === 'minutes'
}

/** What's typed in a form, as a change to save, and what's wrong with any of it. */
export function changeIn(goal: Goal, form: Form): { change: Change; problem: string | null } {
	const kind = form.picked ?? kindOf(goal)
	const typed = (field: Field) =>
		hasPlace(goal, form, field) && isTypedIn(goal, form, field)
			? form.typed[field]?.trim()
			: undefined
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
	const note = (['specific', 'pace'] as const)
		.filter((field) => !hasPlace(goal, form, field) && isTypedIn(goal, form, field))
		.map((field) => form.typed[field])
		.join('\n')
	const noRoom = { ...left, change: { patch: {} }, note, nowhere: 'noRoom' as const }
	return note ? [left, noRoom] : [left]
}

/** One box of the form, ready to show. */
export interface Box {
	name: Field
	/** For the first step of something bigger, rather than the thing itself. */
	isStep: boolean
	label: string
	value: string
	isTyped: boolean
	/** How sure Nudge is, if it filled this in. */
	trust?: string
	/** What someone said in the same place, on another device or tab, since this was opened. */
	news: string | null
	type?: 'number' | 'date'
	maxLength: number
	range?: { min: number; max: number }
	/** It's a day that Nudge guessed, for one tap to agree to. */
	isGuessedDay?: boolean
}

export interface FormView {
	title: Box
	/** How long it takes, or its first step does. */
	minutes?: Box
	rest: Box[]
	/** Null while a new name is about to decide it. */
	kind: { value: GoalKind | null; options: [GoalKind, string][]; isUnsure: boolean } | null
	/** What picking another kind would do. Said before saving, so it's never a surprise. */
	aboutKind: string
	/** What happened to it on another device or tab. */
	status: string
}

export const FIRST_STEP = 'First small step'
const TO_BEGIN = 'Minutes to begin'

const FROM_THE_NEW_NAME = 'Nudge will guess the rest again'
const GUESS = { fair: 'Nudge’s guess', unsure: 'Nudge isn’t sure' }
const GONE = { removed: 'This has come off your list.', finished: 'This has finished.' }
/** How it went, if it isn't on the list any more. */
export type Gone = keyof typeof GONE | null

export const goneFrom = ({ status }: Goal): Gone =>
	isOpen({ status }) ? null : status === 'removed' ? 'removed' : 'finished'

/** "A bigger job", without how it's done. */
export const shortKind = (kind: GoalKind) => KIND_NAMES[kind].replace(/,.*/, '')

function saidSince(goal: Goal, form: Form, name: Field, now: Date): string | null {
	const was = inBoxes(goal)
	if (!isTypedIn(goal, form, name) || was[name] === form.atFirst[name]) return null
	if (name !== 'title' && goal.guesses?.[name]) return null
	const { dueAt } = goal.smart
	const words = name === 'dueAt' && dueAt ? describeDue(dueAt, now) : `“${was[name]}”`
	return `This changed to ${words} while you were typing. Saving puts yours there instead.`
}

/**
 * What a new name in the form will have Nudge guess again. Those are left empty, as what it guessed
 * from the old name would look like something they'd picked. Nothing changes once it's under way.
 */
function guessedAgain(goal: Goal, form: Form): (part: Part) => boolean {
	const isRenamed = isTypedIn(goal, form, 'title') && !goal.startedAt
	return (part) => {
		if (!isRenamed || !isGuess(goal, part)) return false
		if (part === 'kind') return !form.picked && !goal.parentId && !goal.stepsDone.length
		return FROM_ITS_NAME.some((each) => each === part) && !isTypedIn(goal, form, part)
	}
}

/**
 * Everything in the form for a goal, filled in with what it says now. Another device or tab can
 * change the goal while this is open. Boxes nobody has typed in follow along.
 */
export function viewForm(
	goal: Goal,
	form: Form,
	now: Date,
	first?: { step: Goal; stepForm: Form },
): FormView {
	const isAgain = guessedAgain(goal, form)
	/** A step that Nudge thought of goes by the name of what it's for. */
	const isStepAgain =
		first !== undefined &&
		isTypedIn(goal, form, 'title') &&
		!first.step.startedAt &&
		isGuess(first.step, 'specific') &&
		isGuess(first.step, 'measurable') &&
		!hasTyped(first.step, first.stepForm)
	const box = (of: Goal, its: Form, name: Field, label: string): Box => {
		const was = inBoxes(of)
		const isLeft = name !== 'title' && !isTypedIn(of, its, name)
		const isToCome =
			of === goal
				? isLeft && isAgain(name)
				: isStepAgain && (name !== 'minutes' || isGuess(of, name))
		const guess = isLeft && !isToCome ? of.guesses?.[name] : undefined
		const isNewName = of === goal && name === 'title' && (isAgain('kind') || isAgain('measurable'))
		const trust = isNewName ? FROM_THE_NEW_NAME : guess && GUESS[guess]
		const most = Math.max(MOST_MINUTES, of.smart.minutes ?? 0)
		return {
			name,
			isStep: of !== goal,
			label,
			value: isToCome ? '' : (its.typed[name] ?? was[name]),
			isTyped: its.typed[name] !== undefined,
			...(trust ? { trust } : {}),
			news: saidSince(of, its, name, now),
			...(name === 'minutes' ? { type: 'number', range: { min: 1, max: most } } : {}),
			...(name === 'dueAt' ? { type: 'date' } : {}),
			...(isOwnPick(of, name) && [undefined, was[name]].includes(its.typed[name])
				? { isGuessedDay: true }
				: {}),
			maxLength: room(was[name]),
		}
	}
	const { typed, picked, atFirst } = form
	const before = kindOf(goal)
	const kind = picked ?? before
	const isAnotherKind = kind !== before
	const labels = LABELS[kind]
	const isTyped = (name: Field) => isTypedIn(goal, form, name)
	const own = (name: Field) => {
		const asStep = name === 'specific' ? FIRST_STEP : TO_BEGIN
		const label = labels[name] ?? (hasPlace(goal, form, name) ? asStep : '')
		// With another kind picked, the rest is about to be guessed afresh. What was typed stays on show.
		return label && (!isAnotherKind || typed[name] !== undefined)
			? [box(goal, form, name, label)]
			: []
	}
	const ofStep = (name: 'title' | 'minutes', label: string) =>
		first && (!isAnotherKind || isTypedIn(first.step, first.stepForm, name))
			? [box(first.step, first.stepForm, name, label)]
			: []
	const [minutes] = [...own('minutes'), ...ofStep('minutes', TO_BEGIN)]

	const was = inBoxes(goal)
	/** Given by the person, now or before. The first thing to do is often only the name again. */
	const isTheirs = (name: Exclude<Field, 'title'>) =>
		isTyped(name) ||
		(goal.guesses !== null && !['', was.title].includes(was[name]) && !goal.guesses[name])
	/** The first thing to do always goes along, as the first step of something bigger. */
	const leftBehind = (['measurable', 'pace', 'minutes', 'dueAt', 'relevant'] as const)
		.filter((name) => !labels[name] && !hasPlace(goal, form, name) && isTheirs(name))
		.map((name) => `“${LABELS[before][name]}”`)
	const isGone = goneFrom(goal)
	const hasChangedKind = before !== atFirst.kind
	const noPlaceFor = ['title' as const, ...FIELDS].filter(
		(name) => !labels[name] && !hasPlace(goal, form, name) && isTyped(name),
	)
	const isStillHere = ' What you typed is still here.'
	return {
		title: box(goal, form, 'title', labels.title ?? ''),
		...(minutes ? { minutes } : {}),
		rest: [
			...own('specific'),
			...ofStep('title', FIRST_STEP),
			...(['pace', 'dueAt', 'measurable', 'relevant'] as const).flatMap(own),
		],
		// A step belongs to something bigger, so it's always a quick one.
		kind: goal.parentId
			? null
			: {
					value: isAgain('kind') ? null : kind,
					options: Object.entries(KIND_NAMES) as [GoalKind, string][],
					isUnsure: goal.guesses?.kind === 'unsure',
				},
		aboutKind: isAnotherKind
			? `Nudge will guess the rest again. Anything you told it yourself stays${
					leftBehind.length
						? `, apart from ${leftBehind.join(' and ')}, which ${shortKind(kind).toLowerCase()} doesn’t have`
						: ''
				}.`
			: '',
		status: [
			isGone ? GONE[isGone] + isStillHere : '',
			hasChangedKind
				? `This became ${shortKind(before).toLowerCase()} on another device or tab.${
						Object.keys(typed).length ? isStillHere : ''
					}`
				: '',
			...(hasChangedKind
				? noPlaceFor.map(
						(name) =>
							`${shortKind(kind)} has no place for “${typed[name]}” (${LABELS[atFirst.kind as GoalKind][name]}).`,
					)
				: []),
		]
			.filter(Boolean)
			.join(' '),
	}
}
