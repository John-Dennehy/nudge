import { calibrate } from './calibration'
import { draftToGoals } from './decide'
import { emptyState } from './journal'
import { kindOf, templateFor } from './templates'
import type { ClarificationCard, NewGoal, NudgeEvent } from './types'
import { cutText } from './untangle'

/**
 * Makes a change fit what the server takes (core/events.ts). It refuses anything bigger every
 * time, which used to hold up every later change. Nothing the person wrote is dropped: a long
 * thought becomes several goals, and a long dump several changes.
 *
 * It also mends changes made before this existed, still waiting in someone's browser. So the same
 * change always comes out the same, ids included, whichever tab does it and however often. Goals
 * and the change itself keep their ids, as later changes may depend on them.
 */

const MAX_TEXT = 200
const MAX_MINUTES = 600
const MAX_GOALS = { dumped: 30, imported: 200 }
/** As in untangle.ts: leaves room to use a title inside a suggestion. */
const MAX_TITLE = 160

/** The nth part made from a goal or change that was too big. */
const partId = (id: string, n: number) => `${id}:${n}`

/** For Nudge's own words around a title. The person's words are still in the title itself. */
function short(text: string): string {
	if (text.length <= MAX_TEXT) return text
	return cutText(text.replace(/^Just start: /, ''), MAX_TEXT)[0] ?? ''
}

function fitParts(goal: NewGoal): NewGoal {
	const { specific, measurable, minutes, relevant } = goal.smart
	return {
		...goal,
		title: short(goal.title),
		smart: {
			...goal.smart,
			specific: specific && short(specific),
			measurable: measurable && short(measurable),
			minutes: minutes && Math.min(minutes, MAX_MINUTES),
			relevant: relevant && short(relevant),
		},
		card: goal.card && fitCard(goal.card),
	}
}

function fitCard(card: ClarificationCard): ClarificationCard {
	return {
		...card,
		question: short(card.question),
		options: card.options.map((option) => ({
			...option,
			label: short(option.label),
			effect:
				option.effect.kind === 'step'
					? { ...option.effect, title: short(option.effect.title) }
					: option.effect,
		})),
	}
}

/** The rest of a long thought, as goals of their own. */
function restAsGoals(goal: NewGoal, rest: string[], at: string): NewGoal[] {
	let n = 1
	const ctx = {
		now: new Date(at),
		newId: () => partId(goal.id, ++n),
		calibration: calibrate(emptyState()),
	}
	return rest.flatMap((title) => {
		const kind = kindOf(title)
		const draft = {
			title,
			kind,
			big: goal.smart.specific === null,
			minutes: goal.smart.minutes ?? 30,
			specific: title,
			measurable: null,
			relevant: goal.smart.relevant,
			dueAt: goal.smart.dueAt,
			starters: templateFor(kind).starters(title),
		}
		return draftToGoals(draft, ctx)
	})
}

/** Goals from a dump, with any long thought cut into several, as untangle() now does. */
function fitGoals(goals: NewGoal[], at: string): NewGoal[] {
	const fitted: NewGoal[] = []
	let title = ''
	let rest: NewGoal[] = []
	for (const goal of goals) {
		// A step comes straight after its bigger goal, and has to stay there.
		if (goal.parentId) {
			const relevant = rest.length ? `Part of “${title}”` : goal.smart.relevant
			fitted.push({ ...goal, smart: { ...goal.smart, relevant } })
			continue
		}
		fitted.push(...rest)
		rest = []
		if (goal.title.length <= MAX_TEXT) {
			fitted.push(goal)
			continue
		}
		const pieces = cutText(goal.title, MAX_TITLE)
		title = pieces[0] ?? ''
		rest = restAsGoals(goal, pieces.slice(1), at)
		const specific = goal.smart.specific === goal.title ? title : goal.smart.specific
		fitted.push({ ...goal, title, smart: { ...goal.smart, specific } })
	}
	return [...fitted, ...rest].map(fitParts)
}

/** Splits goals into lists of up to `max`, keeping a step with its bigger goal. */
function inLists(goals: NewGoal[], max: number): NewGoal[][] {
	if (goals.length <= max) return [goals]
	let list: NewGoal[] = []
	const lists = [list]
	for (const goal of goals) {
		if (list.length >= max - 1 && !goal.parentId) {
			list = []
			lists.push(list)
		}
		list.push(goal)
	}
	return lists
}

/** The change as one the server takes, or as several. One that already fits is left as it is. */
export function fitEvent(made: NudgeEvent): NudgeEvent[] {
	// The database can't hold this invisible character, so one pasted in would block every save.
	const event: NudgeEvent = JSON.stringify(made).includes('\\u0000')
		? JSON.parse(JSON.stringify(made), (_, value) =>
				typeof value === 'string' ? value.replaceAll('\0', '') : value,
			)
		: made
	switch (event.type) {
		case 'dumped':
		case 'imported':
			return inLists(fitGoals(event.goals, event.at), MAX_GOALS[event.type]).map((goals, i) => ({
				...event,
				...(i ? { id: partId(event.id, i + 1), ...('text' in event ? { text: '' } : {}) } : {}),
				goals,
			}))
		case 'asked':
			return [{ ...event, card: event.card && fitCard(event.card) }]
		case 'answered':
			return event.effect.kind === 'step'
				? [{ ...event, effect: { ...event.effect, step: fitParts(event.effect.step) } }]
				: [event]
		case 'reflected':
			return [{ ...event, retry: event.retry && fitParts(event.retry) }]
		default:
			return [event]
	}
}
