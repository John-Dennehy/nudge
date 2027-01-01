import { type LeftOut, withWhatTheyGave } from './crossed'
import { fromDateInput, toDateInput } from './dates'
import type { Change } from './decide'
import { kindOf } from './kinds'
import { MAX_TEXT } from './limits'
import type { EditPatch, Goal, GoalKind, Part } from './types'

/**
 * What's in the form for changing a goal, and what it would change. Checking a goal and changing it
 * later both use this (components/GoalFields.tsx).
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

/** Whether a box has words that the goal doesn't have now. */
export const isTypedIn = (goal: Goal, { typed }: Form, field: Field) =>
	!['', inBoxes(goal)[field]].includes((typed[field] ?? '').trim())

export const hasTyped = (goal: Goal, form: Form) =>
	(Object.keys(form.typed) as Field[]).some((field) => isTypedIn(goal, form, field))

/** What's typed in a form, as a change to save, and what's wrong with any of it. */
export function changeIn(goal: Goal, form: Form): { change: Change; problem: string | null } {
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
