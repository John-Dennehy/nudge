import { joinOrders } from './arranging'
import type {
	Goal,
	GoalSource,
	GoalStatus,
	Guesses,
	NewGoal,
	NudgeEvent,
	NudgeState,
	Part,
	Smart,
} from './types'

/** What Nudge guesses from the name of one thing to do, and guesses again from a new one. */
export const FROM_ITS_NAME = ['specific', 'measurable', 'minutes'] as const

/** The new name still goes in, and keeps what they said: see crossed.ts. */
const KIND_IS_THEIRS = 'They have said what kind of thing it is'

export type ApplyResult = { ok: true; state: NudgeState } | { ok: false; reason: string }

export const emptyState = (): NudgeState => ({ goals: {}, order: [], agreedId: null })

/** A goal is ready to start once all five parts are in place. */
export function isComplete(smart: Smart): boolean {
	return (
		smart.specific !== null &&
		smart.measurable !== null &&
		smart.minutes !== null &&
		smart.relevant !== null &&
		smart.dueAt !== null
	)
}

function createGoal(
	goal: NewGoal,
	source: GoalSource,
	at: string,
	retryOf: string | null,
	hasSteps: boolean,
): Goal {
	return {
		id: goal.id,
		title: goal.title,
		dumpedAs: null,
		status: hasSteps ? 'split' : isComplete(goal.smart) && !goal.card ? 'ready' : 'shaping',
		parentId: goal.parentId,
		smart: goal.smart,
		kind: goal.kind ?? null,
		guesses: goal.guesses ?? null,
		pace: goal.pace ?? null,
		ideas: goal.ideas ?? [],
		isOrdinary: goal.isOrdinary ?? false,
		card: goal.card,
		source,
		createdAt: at,
		updatedAt: at,
		startedAt: null,
		finishedAt: null,
		auto: false,
		cause: null,
		timesPutBack: 0,
		guessedDaysGone: 0,
		stepsDone: [],
		retryOf,
		againOf: null,
		reflection: null,
		replacedBy: null,
		isClosed: false,
		isUndone: false,
		olderHaveIt: false,
	}
}

/** What's still a guess once the person has given some parts themselves. */
export function withoutGuesses(guesses: Guesses | null, given: readonly string[]): Guesses | null {
	if (!guesses) return null
	return Object.fromEntries(Object.entries(guesses).filter(([part]) => !given.includes(part)))
}

const TO_DO: readonly GoalStatus[] = ['shaping', 'ready', 'agreed']

/** One thing that can still be done, rather than something bigger. */
export const isToDo = ({ status }: Pick<Goal, 'status'>) => TO_DO.includes(status)

/** Still on the list: not done, missed or taken off. */
export const isOpen = (goal: Pick<Goal, 'status'>) => isToDo(goal) || goal.status === 'split'

/** Steps of a bigger job or goal that haven't finished yet. */
export const openSteps = (goals: NudgeState['goals'], parentId: string): Goal[] =>
	Object.values(goals).filter((g) => g.parentId === parentId && isToDo(g))

/** Every goal a change is about, counting one that it takes the place of. */
export function goalsIn(event: NudgeEvent): string[] {
	if (event.type === 'removed' && event.replacedBy) return [event.goalId, event.replacedBy]
	if (!('goals' in event)) return [event.goalId]
	const undone = event.type === 'dumped' ? (event.undoes?.back ?? []) : []
	const before = event.type === 'dumped' ? [event.replaces, ...undone.map(({ was }) => was)] : []
	return [...event.goals.map(({ id }) => id), ...before.filter((id) => id !== undefined)]
}

/** Every goal that's only there because of this change. */
export function goalsMadeBy(event: NudgeEvent): string[] {
	if ('goals' in event) return event.goals.map(({ id }) => id)
	if (event.type === 'answered') return event.effect.kind === 'step' ? [event.effect.step.id] : []
	return event.type === 'reflected' && event.retry ? [event.retry.id] : []
}

/** Those, and every other goal it makes, goes by or takes away. */
export function everyGoalIn(event: NudgeEvent): string[] {
	const more = {
		dumped: (e) => [
			...(e.undoes?.ifSince ?? []).map(({ goalId }) => goalId),
			...(e.undoes?.never ?? []).map(({ goalId }) => goalId),
			...(e.undoes?.swappedFor ? [e.undoes.swappedFor] : []),
		],
		answered: (e) => (e.effect.kind === 'step' ? [e.effect.step.id] : []),
		reflected: (e) => (e.retry ? [e.retry.id] : []),
		agreed: (e) => [e.again?.ifDoing, e.ifStarted].filter((id) => typeof id === 'string'),
	} satisfies {
		[T in NudgeEvent['type']]?: (event: Extract<NudgeEvent, { type: T }>) => string[]
	}
	const find = (more as Record<string, ((event: NudgeEvent) => string[]) | undefined>)[event.type]
	return [...goalsIn(event), ...(find?.(event) ?? [])]
}

/**
 * How something went, whatever has happened to it since. Null if it never finished, or if that was
 * undone.
 */
const resultOf = ({ finishedAt, cause, isUndone }: Goal) =>
	finishedAt && !isUndone ? (cause ? 'failed' : 'succeeded') : null

/** A list without the last one that's called this. */
function withoutLast(titles: string[], title: string): string[] {
	const at = titles.lastIndexOf(title)
	return titles.filter((_, i) => i !== at)
}

type Undoes = NonNullable<Extract<NudgeEvent, { type: 'dumped' }>['undoes']>

/** What arrives with an undo without having been there before. */
const incomingOnly = (event: NudgeEvent, isBack: ReadonlySet<string>): NewGoal[] =>
	event.type === 'dumped' ? event.goals.filter(({ id }) => !isBack.has(id)) : []

const fail = (reason: string): ApplyResult => ({ ok: false, reason })

/**
 * Applies one event to the state, or explains why it can't happen. Both the browser and the
 * server use this, so a change the server accepts is exactly a change this function accepts.
 * It never mutates the state passed in.
 */
export function apply(state: NudgeState, event: NudgeEvent): ApplyResult {
	const goals = { ...state.goals }
	const order = [...state.order]
	let agreedId = state.agreedId
	let arranged = state.arranged
	const update = (id: string, change: Partial<Goal>) => {
		const goal = goals[id]
		if (goal) goals[id] = { ...goal, ...change, updatedAt: event.at }
	}

	const addGoals = (incoming: NewGoal[], source: GoalSource, retryOf: string | null = null) => {
		// A bigger goal arriving with its first step in the same change is split straight away.
		const parentIds = new Set(incoming.flatMap((g) => (g.parentId ? [g.parentId] : [])))
		for (const goal of incoming) {
			if (goals[goal.id]) return `A goal with id ${goal.id} already exists`
			if (goal.parentId && !goals[goal.parentId]) return `Unknown bigger goal ${goal.parentId}`
			const hasSteps = parentIds.has(goal.id) && !goal.card
			if (!isComplete(goal.smart) && !goal.card && !hasSteps)
				return `Goal ${goal.id} isn't ready and has no question`
			goals[goal.id] = createGoal(goal, source, event.at, retryOf, hasSteps)
			order.push(goal.id)
			const same = retryOf ? goals[retryOf] : undefined
			if (same?.dumpedAs) update(goal.id, { dumpedAs: same.dumpedAs })
			else if (event.type === 'dumped' && event.text && !goal.parentId)
				update(goal.id, { dumpedAs: { title: goal.title, text: event.text } })
			if (event.type === 'dumped' && event.againOf && !goal.parentId)
				update(goal.id, { againOf: event.againOf })
		}
		return null
	}

	/** An undo, all of it at once. The copies are on the list already. */
	const bringBack = ({ back, ifSince, swappedFor, never, cardId }: Undoes): string | null => {
		const isBack = new Set(back.flatMap(({ was, now }) => [was, now]))
		if (!back.every(({ was, now }) => goals[was] && goals[now])) return 'It never was on the list'
		const isAsLeft = (each: { goalId: string; at: string }) =>
			goals[each.goalId]?.updatedAt === each.at && !goals[each.goalId]?.isUndone
		const isResultAsLeft = ({ goalId, finishedAt }: (typeof ifSince)[number]) =>
			goals[goalId]?.finishedAt === finishedAt
		if (!ifSince.every((each) => isAsLeft(each) && isResultAsLeft(each)))
			return 'It has changed since'
		const biggerOf = (id: string) => {
			const parentId = goals[id]?.parentId
			return parentId && !isBack.has(parentId) ? goals[parentId] : undefined
		}
		if (back.some(({ now }) => (biggerOf(now)?.status ?? 'split') !== 'split'))
			return 'What it was for is off the list'

		const takeOff = (id: string, replacedBy: string | null) => {
			const olderHaveIt = goals[id]?.status !== 'removed'
			update(id, { status: 'removed', card: null, isUndone: true, olderHaveIt, replacedBy })
			if (agreedId === id) agreedId = null
		}
		for (const { was, now } of back) {
			const old = goals[was] as Goal
			const { source, createdAt, timesPutBack, guessedDaysGone, stepsDone, retryOf, dumpedAs } = old
			const before = { source, createdAt, timesPutBack, guessedDaysGone, stepsDone, retryOf }
			update(now, { ...before, dumpedAs, againOf: old.againOf })
			order.splice(order.indexOf(now), 1)
			order.splice(order.indexOf(was), 0, now)
			if (arranged)
				arranged = { ...arranged, ids: arranged.ids.map((id) => (id === was ? now : id)) }
			// The steps it's had stay with it, as results that nothing more can happen to.
			for (const step of Object.values(goals)) {
				if (step.parentId !== was || isBack.has(step.id)) continue
				const status = resultOf(step)
				update(step.id, { parentId: now, ...(status ? { status, isClosed: true } : {}) })
			}
			const bigger = biggerOf(was)
			if (bigger && resultOf(old) === 'succeeded')
				update(bigger.id, { stepsDone: withoutLast(bigger.stepsDone, old.title) })
			if (bigger?.card && bigger.card.id === cardId) update(bigger.id, { card: null })
			takeOff(was, now)
		}
		if (swappedFor) takeOff(swappedFor, back[0]?.now ?? null)
		for (const step of never) {
			const bigger = biggerOf(step.goalId)
			if (!isAsLeft(step)) continue
			if (bigger && step.idea) update(bigger.id, { ideas: [step.idea, ...bigger.ideas] })
			takeOff(step.goalId, null)
		}
		// Something bigger that was between steps arrives with one, only so that it counts as bigger.
		for (const { id, parentId } of incomingOnly(event, isBack))
			if (parentId && isBack.has(parentId)) takeOff(id, null)
		return null
	}

	if (event.type !== 'kept' && goalsIn(event).some((id) => goals[id]?.isClosed))
		return fail('It is off the list, and only its result is kept')

	switch (event.type) {
		case 'dumped':
		case 'imported': {
			const problem = addGoals(event.goals, event.type === 'dumped' ? 'dump' : 'import')
			if (problem) return fail(problem)
			const replaced = event.type === 'dumped' && event.replaces ? goals[event.replaces] : null
			if (event.type === 'dumped' && event.replaces) {
				// If another device finished the old one first, both stay: one as a result, one still to do.
				if (!replaced || replaced.status === 'removed')
					return fail('The goal to replace is not there')
				if (event.ifKindGuessed && !replaced.guesses?.kind) return fail(KIND_IS_THEIRS)
				// It's the same thing by another name, so it keeps its place and its age.
				const arrived = order.splice(-event.goals.length)
				order.splice(order.indexOf(replaced.id), 0, ...arrived)
				for (const { id, parentId } of event.goals) {
					const goal = goals[id]
					const { createdAt, dumpedAs, againOf } = replaced
					if (goal && !parentId) goals[id] = { ...goal, createdAt, dumpedAs, againOf }
				}
			}
			if (event.type === 'dumped' && event.undoes) {
				const problem = bringBack(event.undoes)
				if (problem) return fail(problem)
			}
			break
		}

		case 'answered': {
			const goal = goals[event.goalId]
			if (!goal) return fail('Unknown goal')
			if (goal.card?.id !== event.cardId) return fail('That question has already been answered')
			const { effect } = event
			if (effect.kind === 'set') {
				const smart = { ...goal.smart, ...effect.patch }
				const guesses = withoutGuesses(goal.guesses, Object.keys(effect.patch))
				update(goal.id, {
					smart,
					guesses,
					card: null,
					status: isComplete(smart) ? 'ready' : 'shaping',
				})
			} else if (effect.kind === 'step') {
				if (effect.step.parentId !== goal.id) return fail('A step must belong to its goal')
				update(goal.id, {
					card: null,
					status: 'split',
					ideas: goal.ideas.filter(({ title }) => title !== effect.step.title),
				})
				const problem = addGoals([effect.step], 'step')
				if (problem) return fail(problem)
			} else {
				if (goal.status !== 'split') return fail('Only a bigger goal can be completed this way')
				// Whoever said so hadn't seen it come back. They can only mean it along with that step.
				const cameBack = new Set(Object.values(goals).map(({ replacedBy }) => replacedBy))
				if (event.auto && openSteps(goals, goal.id).some(({ id }) => cameBack.has(id)))
					return fail('A step came back with an undo since')
				update(goal.id, { card: null, status: 'succeeded', finishedAt: event.at })
			}
			break
		}

		case 'asked': {
			const goal = goals[event.goalId]
			if (!goal) return fail('Unknown goal')
			if (goal.status !== 'shaping' && goal.status !== 'split') return fail('Nothing to ask about')
			if (!event.card && goal.status === 'shaping')
				return fail('A goal being shaped needs a question')
			// Two devices can each finish the same step. Only the first brings up a next one.
			if (event.auto && openSteps(goals, goal.id).length) return fail('It already has a next step')
			update(goal.id, { card: event.card })
			break
		}

		case 'agreed': {
			const goal = goals[event.goalId]
			if (!goal) return fail('Unknown goal')
			if (goal.status !== 'ready') return fail('Only a goal that is ready can be started')
			if (event.again && agreedId !== event.again.ifDoing)
				return fail('Something else was started since')
			if (event.ifStarted && (agreedId || !goals[event.ifStarted]?.startedAt))
				return fail('Nothing had taken its place')
			if (agreedId) update(agreedId, { status: 'ready' })
			const startedAt = goal.startedAt ?? event.again?.since ?? event.at
			update(goal.id, {
				status: 'agreed',
				startedAt,
				...(event.again ? {} : { guessedDaysGone: 0 }),
			})
			agreedId = goal.id
			break
		}

		case 'arranged': {
			const goal = goals[event.goalId]
			if (!goal || !isToDo(goal)) return fail('That note is not there any more')
			if (!event.order.includes(goal.id) || new Set(event.order).size < event.order.length)
				return fail('An order has each note once')
			arranged = joinOrders(arranged, { ids: event.order, at: event.at })
			break
		}

		case 'putBack': {
			const goal = goals[event.goalId]
			if (goal?.status !== 'agreed') return fail('That goal is not being worked on')
			const timesPutBack = goal.timesPutBack + (event.again ? 0 : 1)
			update(goal.id, { status: 'ready', timesPutBack })
			agreedId = null
			break
		}

		case 'finished': {
			const goal = goals[event.goalId]
			if (!goal) return fail('Unknown goal')
			if (!isToDo(goal)) return fail('That goal is already finished')
			if (event.outcome === 'succeeded') {
				if (goal.status === 'shaping') return fail('A goal still being shaped cannot be done')
				if (event.auto || event.cause) return fail('Only a miss can be automatic')
			} else {
				const cause = goal.startedAt ? 'ran-out-of-time' : 'never-started'
				if (event.cause !== cause) return fail(`A miss here must be recorded as ${cause}`)
				if (event.auto) {
					const due = goal.smart.dueAt
					if (!due || Date.parse(event.at) < Date.parse(due)) {
						return fail('A goal only fails by itself once its due date has passed')
					}
				}
			}
			update(goal.id, {
				status: event.outcome,
				card: null,
				finishedAt: event.at,
				auto: event.auto,
				cause: event.cause,
			})
			if (agreedId === goal.id) agreedId = null
			const parent = goal.parentId ? goals[goal.parentId] : undefined
			if (parent && event.outcome === 'succeeded') {
				update(parent.id, { stepsDone: [...parent.stepsDone, goal.title] })
			}
			break
		}

		case 'reflected': {
			const goal = goals[event.goalId]
			if (!goal) return fail('Unknown goal')
			if (goal.status !== 'succeeded' && goal.status !== 'failed') {
				return fail('Only a finished goal can be reflected on')
			}
			if (event.ifUnanswered && goal.reflection) return fail('It has been answered already')
			update(goal.id, { reflection: event.reflection })
			if (event.retry) {
				if (goal.status !== 'failed') return fail('Only a miss gets a fresh try')
				if (event.retry.parentId !== goal.parentId)
					return fail('A fresh try stays in the same place')
				const problem = addGoals([event.retry], 'retry', goal.id)
				if (problem) return fail(problem)
			}
			break
		}

		case 'edited': {
			const goal = goals[event.goalId]
			if (!goal) return fail('Unknown goal')
			if (!isToDo(goal)) return fail('Only a goal that is still open can be changed')
			if (!event.title && !Object.keys(event.patch).length) return fail('Nothing to change')
			// The person may have filled it in on another device meanwhile.
			if (event.guesses && goal.status !== 'shaping') return fail('Nothing is missing any more')
			const again = event.guessedAgain
			// Nudge only ever moves a day of its own, and by now this one may be theirs.
			if (event.ifGuess && !goal.guesses?.dueAt) return fail('They have picked a day')
			// They may have given it a new day on another device meanwhile.
			if (again?.dueAt && Date.parse(goal.smart.dueAt ?? '') > Date.parse(event.at))
				return fail('Its day is still ahead')
			// Or said how to start, how long it takes or when it's done. Then that stays.
			const theirs = FROM_ITS_NAME.filter(
				(part) =>
					again?.[part] &&
					!goal.guesses?.[part] &&
					(part !== 'specific' || goal.smart.specific !== goal.title),
			)
			const smart = {
				...goal.smart,
				...event.patch,
				...Object.fromEntries(theirs.map((part) => [part, goal.smart[part]])),
			}
			const given = [...Object.keys(event.patch), ...(event.kind ? ['kind'] : [])]
			const isAnotherDayGone = again?.dueAt && goal.guesses?.dueAt && !event.stillWanted
			const guesses = event.guesses ?? withoutGuesses(goal.guesses, given)
			const nowReady = goal.status === 'shaping' && isComplete(smart)
			update(goal.id, {
				smart,
				guesses: again ? { ...guesses, ...withoutGuesses(again, theirs) } : guesses,
				guessedDaysGone: isAnotherDayGone ? goal.guessedDaysGone + 1 : 0,
				...(event.kind ? { kind: event.kind } : {}),
				...(event.title ? { title: event.title } : {}),
				...(event.isOrdinary ? { isOrdinary: true } : {}),
				...(nowReady ? { status: 'ready', card: null } : {}),
			})
			break
		}

		case 'reshaped': {
			const goal = goals[event.goalId]
			if (!goal) return fail('Unknown goal')
			if (goal.status !== 'split') return fail('Only a bigger job or goal changes this way')
			const isKindGuessed = event.kind && event.guesses.kind
			if (isKindGuessed && goal.guesses && !goal.guesses.kind) return fail(KIND_IS_THEIRS)
			// Another device may have been told a part that this change knew only as a guess.
			const isSignTheirs =
				event.guesses.measurable && goal.guesses && !goal.guesses.measurable && !event.kind
			update(goal.id, {
				smart: {
					...goal.smart,
					...event.patch,
					...(isSignTheirs ? { measurable: goal.smart.measurable } : {}),
				},
				guesses: Object.fromEntries(
					Object.entries(event.guesses).filter(([part]) =>
						part === 'measurable' && isSignTheirs
							? false
							: part in event.patch || part in event || goal.guesses?.[part as Part],
					),
				),
				...(event.kind ? { kind: event.kind } : {}),
				...(event.title ? { title: event.title } : {}),
				...(event.isOrdinary ? { isOrdinary: true } : {}),
				...(event.pace ? { pace: event.pace } : {}),
				// The AI's ideas for later steps were about the old name.
				...(event.title ? { ideas: [] } : {}),
			})
			break
		}

		case 'removed': {
			const goal = goals[event.goalId]
			if (event.ifUndone) {
				if (!goal?.olderHaveIt) return fail('It is off the list everywhere')
				update(goal.id, { olderHaveIt: false })
				break
			}
			if (!goal || goal.status === 'removed') return fail('Unknown goal')
			if (event.ifOpen && !isOpen(goal)) return fail('It has finished since')
			if (event.replacedBy && !goals[event.replacedBy])
				return fail('What takes its place is not there')
			const removeTree = (id: string) => {
				const isResult = goals[id] && !isOpen(goals[id])
				// What's been done stays done when the thing it was for becomes another kind.
				if (goals[id]?.olderHaveIt) update(id, { olderHaveIt: false })
				else if (event.replacedBy && isResult) update(id, { isClosed: true })
				else update(id, { status: 'removed', card: null })
				if (agreedId === id) agreedId = null
				for (const child of Object.values(goals)) {
					const isThere = child.status !== 'removed' || child.olderHaveIt
					if (child.parentId === id && isThere) removeTree(child.id)
				}
			}
			removeTree(goal.id)
			update(goal.id, { replacedBy: event.replacedBy ?? null })
			break
		}

		case 'kept': {
			const { goal: as, outcome, auto, cause, finishedAt, reflection } = event
			const was = goals[event.goalId]
			if (as.id !== event.goalId) return fail('A result belongs to its own goal')
			if (was && isOpen(was)) return fail('It is still open, so it can finish as usual')
			if (was?.isUndone && was.replacedBy)
				return fail('It was undone, and what came back can finish as usual')
			const parentId = was ? was.parentId : as.parentId
			if (parentId && !goals[parentId]) return fail(`Unknown bigger goal ${parentId}`)
			if (!was) order.push(as.id)
			const isOff = !was || was.status === 'removed' || was.isClosed
			goals[as.id] = {
				...createGoal({ ...as, card: null }, was?.source ?? 'dump', event.at, null, false),
				...was,
				title: as.title,
				smart: as.smart,
				guesses: as.guesses ?? null,
				// Done on one device and missed on another is done.
				status: was?.status === 'succeeded' ? 'succeeded' : outcome,
				auto,
				cause,
				finishedAt,
				reflection: reflection ?? was?.reflection ?? null,
				updatedAt: event.at,
				isClosed: isOff,
				// A step that never was, but someone did it.
				isUndone: false,
			}
			break
		}
	}

	return { ok: true, state: { goals, order, agreedId, ...(arranged ? { arranged } : {}) } }
}

/** Rebuilds the state from a journal. Throws on an event that doesn't fit, naming it. */
export function replay(events: readonly NudgeEvent[], from: NudgeState = emptyState()): NudgeState {
	let state = from
	for (const [index, event] of events.entries()) {
		const result = apply(state, event)
		if (!result.ok) throw new Error(`Event ${index} (${event.type}): ${result.reason}`)
		state = result.state
	}
	return state
}

/** Goals in arrival order, optionally filtered. */
export function listGoals(state: NudgeState, keep: (goal: Goal) => boolean = () => true): Goal[] {
	return state.order.flatMap((id) => {
		const goal = state.goals[id]
		return goal && keep(goal) ? [goal] : []
	})
}
