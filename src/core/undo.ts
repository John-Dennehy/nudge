import type { DecideContext, EventBody } from './decide'
import { callIt } from './distress'
import { whatHappened } from './elsewhere'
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
	// A fresh try that's been done, started or changed since is newer, and never undone with the rest.
	const freshTries = listGoals(after, ({ id, retryOf }) => !before.goals[id] && retryOf === main.id)
	const wentOrCame = [
		...wentToo,
		...(swappedFor ? [swappedFor] : []),
		...freshTries.map(({ id }) => id),
	]
	if (!isBiggerThere(main, state) || !wentOrCame.every(isAsLeft))
		return { message: whyNotUndone(main, state) }

	const at = ctx.now.toISOString()
	const event = (body: EventBody) => ({ id: ctx.newId(), at, ...body }) as NudgeEvent
	const copyIds = new Map(gone.map(({ id }) => [id, ctx.newId()]))
	const copyId = (id: string) => copyIds.get(id) ?? id
	const leftAt = (goalId: string) => ({ goalId, at: after.goals[goalId]?.updatedAt ?? at })
	// Nothing that's been started since is pushed aside.
	// A fresh try that was started straight away goes, so it isn't that.
	const doingId = freshTries.some(({ id }) => id === state.agreedId) ? null : state.agreedId
	const isDoing = ({ id }: Goal) => before.agreedId === id && doingId === null
	/** For older versions, once it's in. */
	const takeOff = (id: string) => event({ type: 'removed', goalId: id, ifUndone: true })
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
	const parentAfter = main.parentId ? after.goals[main.parentId] : undefined
	const broughtCard = parentAfter?.card?.id !== wasParent?.card?.id && parentAfter?.card?.id
	/** Steps before what they're for. On older versions that goes with everything in it. */
	const isInside = (id: string) => Number(wentOrCame.includes(after.goals[id]?.parentId ?? ''))
	const neverWas = broughtUp.map(({ id, title }) => {
		const idea = wasParent?.ideas.find((each) => each.title === title)
		return { ...leftAt(id), ...(idea ? { idea } : {}) }
	})

	return {
		events: [
			event({
				type: 'dumped',
				text: '',
				goals: [...copies, ...(passing ? [passing] : [])],
				undoes: {
					back: gone.map(({ id }) => ({ was: id, now: copyId(id) })),
					ifSince: wentOrCame.map((id) => ({
						...leftAt(id),
						finishedAt: after.goals[id]?.finishedAt ?? null,
					})),
					never: neverWas,
					...(swappedFor ? { swappedFor } : {}),
					...(broughtCard ? { cardId: broughtCard } : {}),
				},
			}),
			...(passing && main.card
				? [event({ type: 'asked', goalId: mainCopy, card: main.card })]
				: []),
			...[
				...(after.goals[main.id]?.status === 'removed' ? [] : [main.id]),
				...(swappedFor ? [swappedFor] : []),
				...(passing ? [passing.id] : []),
				...broughtUp.filter(({ status }) => status !== 'removed').map(({ id }) => id),
			]
				.sort((a, b) => isInside(b) - isInside(a))
				.map(takeOff),
			// The one being done comes last, so that it still is.
			...[...gone]
				.sort((a, b) => Number(isDoing(a)) - Number(isDoing(b)))
				.flatMap((goal) => startAgain(goal, copyId(goal.id), isDoing(goal), doingId))
				.map(event),
		],
	}
}

/**
 * The changes that failed something, and brought up the next step of what it was for. What someone
 * says next about it is part of the same slip, however long ago it failed, so undoing that takes
 * these back too. Empty if it isn't known, and then there's no undo.
 */
export function howItFailed(goalId: string, events: readonly NudgeEvent[]): NudgeEvent[] {
	const at = events.map((e) => e.type === 'finished' && e.goalId === goalId).lastIndexOf(true)
	const finished = events[at]
	if (!finished) return []
	const broughtUp = events.slice(at + 1, at + 3)
	const [asked, answered] = broughtUp
	const isNext = (event?: NudgeEvent) =>
		event !== undefined && 'auto' in event && event.auto && event.at === finished.at
	if (asked?.type !== 'asked' || !isNext(asked)) return [finished]
	if (answered?.type !== 'answered' || !isNext(answered) || answered.goalId !== asked.goalId)
		return [finished, asked]
	return [finished, asked, answered]
}

const isBiggerThere = ({ parentId }: Goal, { goals }: NudgeState) =>
	!parentId || goals[parentId]?.status === 'split'

/** What it has become since, as another kind of thing. */
function nowKnownAs(goal: Goal, state: NudgeState): Goal {
	const now = state.goals[goal.id] ?? goal
	const next = now.replacedBy ? state.goals[now.replacedBy] : undefined
	return next ? nowKnownAs(next, state) : now
}

/** What to say when an undo would take someone's newer change with it. */
export function whyNotUndone(goal: Goal, state: NudgeState): string {
	const bigger = goal.parentId && !isBiggerThere(goal, state) && whatHappened(goal.parentId, state)
	const name = callIt(goal, state)
	if (bigger) return `${bigger} So Nudge left ${name === 'That' ? 'that' : name} as it is.`
	const fresh = listGoals(
		state,
		({ retryOf, createdAt, updatedAt }) => retryOf === goal.id && updatedAt !== createdAt,
	).at(-1)
	const isOnlyChanged = fresh?.status === 'ready' && !fresh.replacedBy
	const then =
		fresh &&
		(isOnlyChanged
			? `${callIt(fresh, state)} was changed on another device or tab.`
			: whatHappened(fresh.id, state))
	if (then) return `${then} So Nudge left ${name === 'That' ? 'that' : name} as it is.`
	const since = `${name} has changed on another device or tab since, so`
	const now = nowKnownAs(goal, state)
	const nowCalled = callIt(now, state)
	// It's there under the new name they'd wanted to take back.
	if (now.id !== goal.id && isOpen(now) && nowCalled !== 'That')
		return `${since} it stays as ${nowCalled}.`
	return `${since} ${now.status === 'removed' ? 'it’s still off your list' : 'Nudge left it as it is'}.`
}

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
function startAgain(
	goal: Goal,
	goalId: string,
	isDoing: boolean,
	doingId: string | null,
): EventBody[] {
	if (!goal.startedAt) return []
	const ifDoing = isDoing ? null : doingId
	const started = { type: 'agreed', goalId, again: { since: goal.startedAt, ifDoing } } as const
	if (isDoing) return [started]
	return [
		started,
		{ type: 'putBack', goalId, again: true },
		...(ifDoing ? [{ type: 'agreed', goalId: ifDoing, ifStarted: goalId } as const] : []),
	]
}
