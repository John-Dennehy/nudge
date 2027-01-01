import type { DecideContext, EventBody } from './decide'
import { callIt } from './distress'
import { guessDue } from './guess'
import { apply, isOpen, listGoals } from './journal'
import { kindOf, minutesOf } from './kinds'
import { makeStep } from './steps'
import type { Goal, NewGoal, NudgeEvent, NudgeState } from './types'

/**
 * Takes back a slip: done, failed, all done, taken off, or made into a quick task (ADR 13). What was
 * there comes back just as it was. It's worked out from what was done, so the same rules cover all
 * of them.
 *
 * Nothing newer is ever undone along with it. If someone has changed the thing itself since, it
 * stays as it is, and they're told. If they've changed only the step that Nudge brought up after it,
 * that step stays too.
 */
export function undo(
	state: NudgeState,
	{ before, did }: { before: NudgeState; did: readonly NudgeEvent[] },
	ctx: DecideContext,
): { events: NudgeEvent[] } | { message: string } {
	const after = afterAll(before, did)
	const wentToo = new Set(
		listGoals(before, isOpen)
			.filter(({ id }) => !isStillOpen(after, id))
			.map(({ id }) => id),
	)
	const gone = listGoals(before, ({ id }) => wentToo.has(id))
	const main = gone.find(({ parentId }) => !parentId || !wentToo.has(parentId))
	if (!main) return { message: 'There’s nothing left to undo.' }

	const isAsLeft = (id: string) =>
		JSON.stringify(state.goals[id]) === JSON.stringify(after.goals[id])
	const swappedFor = after.goals[main.id]?.replacedBy
	const parent = main.parentId ? state.goals[main.parentId] : undefined
	const isParentDone = main.parentId !== null && parent?.status !== 'split'
	if (isParentDone || ![...wentToo, ...(swappedFor ? [swappedFor] : [])].every(isAsLeft))
		return { message: changedSince(main, state) }

	const at = ctx.now.toISOString()
	const event = (body: EventBody) => ({ id: ctx.newId(), at, ...body }) as NudgeEvent
	const copyIds = new Map(gone.map(({ id }) => [id, ctx.newId()]))
	const copyId = (id: string) => copyIds.get(id) ?? id
	// Nothing that's been started since is pushed aside.
	const isDoing = ({ id }: Goal) => before.agreedId === id && state.agreedId === null

	const takeOff = (id: string, only: { ifOpen?: true; ifThere?: string } = {}) =>
		event({ type: 'removed', goalId: id, asOf: after.goals[id]?.updatedAt, ...only })
	const copies = gone.map((goal) => ({
		...asCopy(goal, isDoing(goal) ? null : ctx),
		id: copyId(goal.id),
		parentId: goal.parentId && copyId(goal.parentId),
	}))
	const mainCopy = copyId(main.id)

	// Something bigger only counts as that if it arrives with a step, so this one comes and goes.
	const isBetweenSteps = main.status === 'split' && gone.length === 1
	const latest = listGoals(before, ({ parentId }) => parentId === main.id).at(-1)
	const passing = isBetweenSteps
		? makeStep(
				{ ...main, id: mainCopy, kind: kindOf(main) },
				{ title: latest?.title ?? main.title, minutes: minutesOf(latest ?? main) },
				ctx,
			)
		: null

	const broughtUp = listGoals(
		after,
		({ id }) => !before.goals[id] && id !== swappedFor && isAsLeft(id),
	)
	const wasParent = main.parentId ? before.goals[main.parentId] : undefined
	const isParentAsLeft = after.goals[main.parentId ?? '']?.card?.id === parent?.card?.id
	const isUsedIdea = ({ title }: { title: string }) =>
		broughtUp.some((step) => step.title === title)

	return {
		events: [
			...(after.goals[main.id]?.status === 'removed' ? [] : [takeOff(main.id)]),
			...(swappedFor ? [takeOff(swappedFor, { ifOpen: true })] : []),
			event({
				type: 'dumped',
				text: '',
				goals: [...copies, ...(passing ? [passing] : [])],
				restores: main.id,
			}),
			...(passing ? [event({ type: 'removed', goalId: passing.id, ifOpen: true })] : []),
			...(passing && main.card
				? [event({ type: 'asked', goalId: mainCopy, card: main.card })]
				: []),
			...broughtUp.map(({ id }) => takeOff(id, { ifOpen: true, ifThere: mainCopy })),
			...gone.flatMap((goal) => startAgain(goal, copyId(goal.id), isDoing(goal), state).map(event)),
			event({
				type: 'undone',
				back: gone.map(({ id }) => ({ was: id, now: copyId(id) })),
				never: [...broughtUp.map(({ id }) => id), ...(passing ? [passing.id] : [])],
				...(parent
					? {
							parent: {
								goalId: parent.id,
								cardId: isParentAsLeft ? (parent.card?.id ?? null) : null,
								ideas: (wasParent?.ideas ?? []).filter(isUsedIdea),
							},
						}
					: {}),
			}),
		],
	}
}

/** What to say when an undo would take someone's newer change with it. */
export const changedSince = (goal: Goal, state: NudgeState) =>
	`${callIt(goal, state)} has changed on another device or tab since, so Nudge left it as it is.`

function afterAll(before: NudgeState, did: readonly NudgeEvent[]): NudgeState {
	return did.reduce((state, event) => {
		const result = apply(state, event)
		return result.ok ? result.state : state
	}, before)
}

const isStillOpen = ({ goals }: NudgeState, id: string) =>
	goals[id] !== undefined && isOpen(goals[id])

/** The same again. With `ctx`, a day that has been is guessed afresh, as it would fail at once. */
function asCopy(goal: Goal, ctx: DecideContext | null): Omit<NewGoal, 'id' | 'parentId'> {
	const { dueAt } = goal.smart
	const isPast = dueAt !== null && goal.status !== 'split' && Date.parse(dueAt) <= Number(ctx?.now)
	const day = isPast && ctx ? guessDue(minutesOf(goal), ctx.now, ctx.calibration) : dueAt
	const guesses = isPast ? { ...goal.guesses, dueAt: 'unsure' as const } : goal.guesses
	return {
		title: goal.title,
		smart: { ...goal.smart, dueAt: day },
		// Something bigger is asked its question again once it's there.
		card: goal.status === 'split' ? null : goal.card,
		...(goal.kind ? { kind: goal.kind } : {}),
		...(guesses ? { guesses } : {}),
		...(goal.pace ? { pace: goal.pace } : {}),
		...(goal.ideas.length ? { ideas: goal.ideas } : {}),
		...(goal.isOrdinary ? { isOrdinary: true } : {}),
	}
}

/**
 * Something that had been started is again, as a miss has to say whether it ever was. Whatever is
 * being done now still is after this.
 */
function startAgain(goal: Goal, copyId: string, isDoing: boolean, state: NudgeState): EventBody[] {
	if (!goal.startedAt) return []
	const started: EventBody = { type: 'agreed', goalId: copyId }
	if (isDoing) return [started]
	return [
		started,
		{ type: 'putBack', goalId: copyId },
		...(state.agreedId ? [{ type: 'agreed' as const, goalId: state.agreedId }] : []),
	]
}
