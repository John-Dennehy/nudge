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
		stepsDone: [],
		retryOf,
		reflection: null,
		replacedBy: null,
		isClosed: false,
		isUndone: false,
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
	if (event.type === 'undone')
		return [
			...event.back.flatMap(({ was, now }) => [was, now]),
			...event.never,
			...(event.parent ? [event.parent.goalId] : []),
		]
	if (!('goals' in event)) return [event.goalId]
	const before = event.type === 'dumped' ? [event.replaces, event.restores] : []
	return [...event.goals.map(({ id }) => id), ...before.filter((id) => id !== undefined)]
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
		}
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
				// It's the same thing by another name, so it keeps its place and its age.
				const arrived = order.splice(-event.goals.length)
				order.splice(order.indexOf(replaced.id), 0, ...arrived)
				for (const { id, parentId } of event.goals) {
					const goal = goals[id]
					if (goal && !parentId) goals[id] = { ...goal, createdAt: replaced.createdAt }
				}
			}
			if (event.type === 'dumped' && event.restores) {
				const was = goals[event.restores]
				const isReplaced = was?.replacedBy && goals[was.replacedBy]?.status !== 'removed'
				if (was?.status !== 'removed' || isReplaced)
					return fail('It is on the list already, or never was')
				update(was.id, { replacedBy: event.goals[0]?.id ?? null })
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
			if (agreedId) update(agreedId, { status: 'ready' })
			update(goal.id, { status: 'agreed', startedAt: goal.startedAt ?? event.at })
			agreedId = goal.id
			break
		}

		case 'putBack': {
			const goal = goals[event.goalId]
			if (goal?.status !== 'agreed') return fail('That goal is not being worked on')
			update(goal.id, { status: 'ready', timesPutBack: goal.timesPutBack + 1 })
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
			// They may have said how to start on another device meanwhile.
			// Or given it a new day.
			if (again?.dueAt && Date.parse(goal.smart.dueAt ?? '') > Date.parse(event.at))
				return fail('Its day is still ahead')
			const isTheirs =
				again?.specific && !goal.guesses?.specific && goal.smart.specific !== goal.title
			const smart = {
				...goal.smart,
				...event.patch,
				...(isTheirs ? { specific: goal.smart.specific } : {}),
			}
			const given = [...Object.keys(event.patch), ...(event.kind ? ['kind'] : [])]
			const guesses = event.guesses ?? withoutGuesses(goal.guesses, given)
			const nowReady = goal.status === 'shaping' && isComplete(smart)
			update(goal.id, {
				smart,
				guesses: again && !isTheirs ? { ...guesses, ...again } : guesses,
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
			update(goal.id, {
				smart: { ...goal.smart, ...event.patch },
				// Another device may have been told a part that this change knew only as a guess.
				guesses: Object.fromEntries(
					Object.entries(event.guesses).filter(
						([part]) => part in event.patch || part in event || goal.guesses?.[part as Part],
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
			if (!goal || goal.status === 'removed') return fail('Unknown goal')
			if (event.ifOpen && !isOpen(goal)) return fail('It has finished since')
			if (event.asOf && goal.updatedAt !== event.asOf) return fail('It has changed since')
			if (event.ifThere && !goals[event.ifThere]) return fail('What it makes way for is not there')
			if (event.replacedBy && !goals[event.replacedBy])
				return fail('What takes its place is not there')
			const removeTree = (id: string) => {
				const isResult = goals[id] && !isOpen(goals[id])
				// What's been done stays done when the thing it was for becomes another kind.
				if (event.replacedBy && isResult) update(id, { isClosed: true })
				else update(id, { status: 'removed', card: null })
				if (agreedId === id) agreedId = null
				for (const child of Object.values(goals)) {
					if (child.parentId === id && child.status !== 'removed') removeTree(child.id)
				}
			}
			removeTree(goal.id)
			update(goal.id, { replacedBy: event.replacedBy ?? null })
			break
		}

		case 'undone': {
			const { back, never, parent } = event
			if (back.some(({ was, now }) => !goals[was] || !goals[now]))
				return fail('There is nothing to bring back')
			const isBack = new Set(back.map(({ was }) => was))
			for (const { was, now } of back) {
				const { source, createdAt, startedAt, timesPutBack, stepsDone, retryOf } = goals[
					was
				] as Goal
				update(now, { source, createdAt, startedAt, timesPutBack, stepsDone, retryOf })
				order.splice(order.indexOf(now), 1)
				order.splice(order.indexOf(was), 0, now)
				// The steps it's had stay with it, as results that nothing more can happen to.
				for (const step of Object.values(goals)) {
					if (step.parentId !== was || isBack.has(step.id)) continue
					const status = resultOf(step)
					update(step.id, { parentId: now, ...(status ? { status, isClosed: true } : {}) })
				}
				const old = goals[was] as Goal
				const bigger = old.parentId ? goals[old.parentId] : undefined
				if (bigger && !isBack.has(bigger.id) && resultOf(old) === 'succeeded')
					update(bigger.id, { stepsDone: withoutLast(bigger.stepsDone, old.title) })
				update(was, { replacedBy: now, isUndone: true })
			}
			for (const id of never) if (goals[id]?.status === 'removed') update(id, { isUndone: true })
			const bigger = parent && goals[parent.goalId]
			if (bigger)
				update(bigger.id, {
					ideas: [...parent.ideas, ...bigger.ideas],
					...(bigger.card?.id === parent.cardId ? { card: null } : {}),
				})
			break
		}

		case 'kept': {
			const { goal: as, outcome, auto, cause, finishedAt, reflection } = event
			const was = goals[event.goalId]
			if (as.id !== event.goalId) return fail('A result belongs to its own goal')
			if (was && isOpen(was)) return fail('It is still open, so it can finish as usual')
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
			}
			break
		}
	}

	return { ok: true, state: { goals, order, agreedId } }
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
