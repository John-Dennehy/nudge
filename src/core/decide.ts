import { type Again, firstStepLeft, mainIdOf, withIdsFor, withStepsBefore } from './addedAgain'
import { freshTry, type GoOn } from './afterFailing'
import { afterMoving, dateMove } from './arranging'
import type { Calibration } from './calibration'
import { type CardContext, chosenStepCard, isThatAllCard } from './cards'
import { isNotForAList } from './distress'
import { guessDue, guessLookAgain, guessParts } from './guess'
import { dayIfWanted, isGuessedDayGone, nextGuessedDay } from './guessedDays'
import { hearMinutes } from './ideas'
import {
	apply,
	FROM_ITS_NAME,
	isOpen,
	isToDo,
	listGoals,
	openSteps,
	withoutGuesses,
} from './journal'
import { isGuess, kindOf, minutesOf, partOf, type Typed } from './kinds'
import { MAX_NOTES } from './limits'
import { knownTask } from './smallTasks'
import {
	type Bigger,
	firstStep,
	isNearlyDue,
	isResting,
	makeStep,
	missesInARow,
	nextStep,
	PART_OF,
	suits,
} from './steps'
import type {
	EditPatch,
	Goal,
	GoalKind,
	Guesses,
	NewGoal,
	NudgeEvent,
	NudgeState,
	Part,
	Reflection,
	Smart,
} from './types'
import { undo } from './undo'
import { type Draft, guessKind, meaningful, stepFrom } from './untangle'

/**
 * Commands are what a person asks for ("I did it", "this one"). decide() turns a command into
 * the events that record it, working out everything that needs judgement (ids, follow-up
 * questions, write-in parsing) up front. The events then replay exactly, anywhere.
 */

export type Command =
	/** `again` is for something that had gone, added back. */
	| { type: 'dump'; text: string; drafts: Draft[]; again?: Again }
	| { type: 'import'; drafts: Draft[] }
	| { type: 'answer'; goalId: string; optionId: string }
	/** `among` is the notes it was picked from. */
	| { type: 'agree'; goalId: string; among?: readonly string[] }
	/** They moved a note to another place among those shown. */
	| { type: 'arrange'; goalId: string; shown: readonly string[]; to: number }
	| { type: 'putBack'; goalId: string }
	| { type: 'finish'; goalId: string; outcome: 'succeeded' | 'failed' }
	| { type: 'expire' }
	/** What they said about how it went. After a miss, `goOn` is how they'd like to go on. */
	| { type: 'reflect'; goalId: string; reflection: Reflection; goOn?: GoOn }
	| { type: 'remove'; goalId: string }
	/** Takes back what someone just did. `before` is the list as it was before they did it. */
	| { type: 'undo'; before: NudgeState; did: NudgeEvent[] }
	| ({ type: 'edit'; goalId: string } & Change)
	/** "Yes, that's right": the guesses they were shown are theirs from now on. */
	| { type: 'confirm'; each: { goalId: string; seen: Seen }[] }
	/** Only the person can say that a bigger job or a long-term goal is done. */
	| { type: 'complete'; goalId: string }
	/** "Yes, I still want this": look at it again later. */
	| { type: 'keepWanting'; goalId: string }

/** What someone changed about a goal. */
export interface Change {
	title?: string
	patch: EditPatch
	kind?: GoalKind
	pace?: string
	/** The person says the new name is nothing worrying, whatever it sounds like (ADR 11). */
	isOrdinary?: true
}

/** The parts someone was looking at when they said yes, and what each said. */
export type Seen = Partial<Record<Typed, string | number | null>>

export interface DecideContext {
	now: Date
	newId: () => string
	calibration: Calibration
}

export type Decision = { ok: true; events: NudgeEvent[] } | { ok: false; message: string }

/** An event without its id and time, which decide() adds. */
export type EventBody = NudgeEvent extends infer E
	? E extends NudgeEvent
		? Omit<E, 'id' | 'at'>
		: never
	: never

const no = (message: string): Decision => ({ ok: false, message })

/**
 * Turns a draft from either engine into goals, with every part guessed: Nudge never asks. A quick
 * task is ready to start. Anything bigger comes with its first small step, which is ready to start.
 * `taken` is what's already on the list, so that two goals don't begin with the same step.
 */
export function draftToGoals(
	draft: Draft,
	ctx: CardContext,
	taken: ReadonlySet<string> = new Set(),
): NewGoal[] {
	const { smart, pace, guesses } = guessParts(draft, ctx.now, ctx.calibration)
	const goal: NewGoal = {
		id: ctx.newId(),
		title: draft.title,
		parentId: null,
		smart,
		card: null,
		kind: draft.kind,
		guesses,
		...(draft.isOrdinary ? { isOrdinary: true } : {}),
	}
	if (draft.kind === 'task') return [goal]
	const [suggested, ...ideas] = draft.steps
	const nudges = suggested ?? firstStep(draft.title, draft.kind, taken)
	const { title, minutes } = draft.theirStep ?? {}
	const first = title ? { title, minutes: knownTask(title)?.minutes ?? nudges.minutes } : nudges
	return [
		{ ...goal, ...(pace ? { pace } : {}), ...(ideas.length ? { ideas } : {}) },
		makeStep({ ...goal, guesses, kind: draft.kind }, first, ctx, {
			isTheirs: title !== undefined,
			...(minutes ? { theirMinutes: minutes } : {}),
		}),
	]
}

/** Every draft in turn, each knowing which steps the ones before it took. */
function draftsToGoals(drafts: Draft[], state: NudgeState, ctx: CardContext): NewGoal[] {
	const taken = new Set(listGoals(state, (goal) => goal.status === 'ready').map((g) => g.title))
	return drafts.flatMap((draft) => {
		const goals = draftToGoals(draft, ctx, taken)
		for (const { title } of goals) taken.add(title)
		return goals
	})
}

const asBigger = (goal: Goal): Bigger => ({ ...goal, kind: kindOf(goal) })

type Ended = 'succeeded' | 'failed' | 'removed'

/**
 * What comes after a step: a sensible next one, or another way in if it was missed or turned down.
 * `state` is from before the step ended. Recorded as a question Nudge answered itself, which Nudge
 * before ADR 10 can follow too.
 */
function followUp(state: NudgeState, step: Goal, ended: Ended, ctx: DecideContext): NudgeEvent[] {
	const parent = step.parentId ? state.goals[step.parentId] : undefined
	if (parent?.status !== 'split') return []
	const missed = step.startedAt ? 'ran-out-of-time' : 'never-started'
	const ending: Goal = { ...step, status: ended, cause: ended === 'failed' ? missed : null }
	const after = { ...state, goals: { ...state.goals, [step.id]: ending } }
	if (openSteps(after.goals, parent.id).length || isResting(parent.id, after, ctx.now)) return []
	return bringUpNext(after, parent, ended === 'succeeded', ctx)
}

/** Picks the next step of something bigger and puts it on the list. `state` has none open for it. */
function bringUpNext(
	state: NudgeState,
	parent: Goal,
	didItWork: boolean,
	ctx: DecideContext,
	/** How long the person said the step takes. */
	theirMinutes?: number,
): NudgeEvent[] {
	if (isNotForAList(parent, state)) return []
	const about = { goalId: parent.id, at: ctx.now.toISOString() }
	const next = nextStep(parent, withStepsBefore(parent, state), didItWork)
	if (!next) {
		const card = isThatAllCard(parent.title, ctx)
		return [{ id: ctx.newId(), type: 'asked', card, auto: true, ...about }]
	}
	const card = chosenStepCard(parent.title, next, ctx)
	const missesBefore = missesInARow(parent.id, state)
	return [
		{ id: ctx.newId(), type: 'asked', card, auto: true, ...about },
		{
			id: ctx.newId(),
			type: 'answered',
			cardId: card.id,
			optionId: card.options[0]?.id ?? null,
			answer: next.title,
			effect: {
				kind: 'step',
				step: makeStep(asBigger(parent), next, ctx, {
					missesBefore,
					...(theirMinutes ? { theirMinutes } : {}),
				}),
			},
			auto: true,
			...about,
		},
	]
}

/**
 * A step for a job can make no sense for a long-term goal, such as "Jot down what needs doing" for
 * "Get fit". If Nudge chose it and it hasn't been started, one that suits the new kind replaces it.
 */
function betterStep(
	state: NudgeState,
	reshaped: NudgeEvent,
	goalId: string,
	ctx: DecideContext,
): NudgeEvent[] {
	const result = apply(state, reshaped)
	const goal = result.ok && result.state.goals[goalId]
	const [step, ...others] = openSteps(state.goals, goalId)
	if (!goal || !step || others.length) return []
	// Once the person has started it, or changed anything about it, it's theirs.
	const isNudges =
		step.status === 'ready' &&
		!step.startedAt &&
		(['specific', 'measurable', 'minutes'] as const).every((part) => isGuess(step, part)) &&
		(step.smart.relevant ?? PART_OF).startsWith(PART_OF)
	if (!isNudges || suits(step.title, goal)) return []
	const removed: NudgeEvent = {
		id: ctx.newId(),
		at: ctx.now.toISOString(),
		type: 'removed',
		goalId: step.id,
		ifOpen: true,
	}
	return [removed, ...followUp(result.state, step, 'removed', ctx)]
}

/**
 * With a new name, a step that Nudge chose for the old one may make no sense: "Put on a song and
 * clear one surface" for "Book the plumber". So it chooses again, and keeps any minutes they gave.
 */
function stepForNewName(
	state: NudgeState,
	reshaped: NudgeEvent,
	goalId: string,
	ctx: DecideContext,
): NudgeEvent[] {
	const result = apply(state, reshaped)
	const goal = result.ok && result.state.goals[goalId]
	const [step, ...others] = openSteps(state.goals, goalId)
	if (!goal || !step || others.length) return []
	const isNudges =
		step.status === 'ready' &&
		!step.startedAt &&
		(['specific', 'measurable'] as const).every((part) => isGuess(step, part)) &&
		(step.smart.relevant ?? PART_OF).startsWith(PART_OF)
	if (!isNudges) return []
	// As if there had never been one.
	const { [step.id]: _, ...goals } = result.state.goals
	const without = {
		...result.state,
		goals,
		order: result.state.order.filter((id) => id !== step.id),
	}
	const isGoingWell = missesInARow(goalId, without) === 0
	if (nextStep(goal, withStepsBefore(goal, without), isGoingWell)?.title === step.title) return []
	const theirMinutes = isGuess(step, 'minutes') ? undefined : (step.smart.minutes ?? undefined)
	const next = bringUpNext(without, goal, isGoingWell, ctx, theirMinutes)
	// Without another step to offer, this one is better than none.
	if (next.length < 2) return []
	const at = ctx.now.toISOString()
	return [{ id: ctx.newId(), at, type: 'removed', goalId: step.id, ifOpen: true }, ...next]
}

/** What Nudge guessed about one thing to do, guessed again from a new name. What they gave stays. */
function guessedForNewName(goal: Goal, { title }: Change, asked: Change, ctx: DecideContext) {
	// Nothing changes under someone who's doing it.
	if (!title || !goal.guesses || goal.startedAt) return null
	const minutes = hearMinutes(title)
	const draft: Draft = {
		title,
		kind: 'task',
		kindIs: 'fair',
		said: minutes ? { minutes } : {},
		hunches: {},
		steps: [],
		distress: null,
	}
	const { smart, guesses } = guessParts(draft, ctx.now, ctx.calibration)
	const parts = FROM_ITS_NAME.filter((part) => {
		if (asked.patch[part]) return false
		if (part !== 'specific') return isGuess(goal, part)
		// A step's name is how it starts.
		return !goal.parentId && (isGuess(goal, part) || goal.smart.specific === goal.title)
	})
	return {
		patch: Object.fromEntries(parts.map((part) => [part, smart[part]])) as EditPatch,
		guessedAgain: Object.fromEntries(
			parts.flatMap((part) => (guesses[part] ? [[part, guesses[part]]] : [])),
		) as Pick<Guesses, (typeof FROM_ITS_NAME)[number]>,
	}
}

/**
 * What kind of thing a new name makes it: "Kitchen" was a bigger job, and "Ring the electrician"
 * isn't. Null if it stays what it is, as it does once the person has said so or has begun.
 */
function kindForNewName(
	goal: Goal,
	{ title, kind, patch, pace }: Change,
	state: NudgeState,
	comfortMinutes: number,
): Pick<Draft, 'kind' | 'kindIs'> | null {
	if (!title || kind || goal.parentId || goal.startedAt || !isGuess(goal, 'kind')) return null
	const was = kindOf(goal)
	// How long a quick task takes, or how often for a goal, says what kind of thing it is too.
	if (was === 'task' && (patch.minutes || !isGuess(goal, 'minutes'))) return null
	if (was === 'goal' && (pace || !isGuess(goal, 'pace'))) return null
	const steps = Object.values(state.goals).filter(({ parentId }) => parentId === goal.id)
	if (goal.stepsDone.length || steps.some((step) => step.startedAt || step.finishedAt)) return null
	const guess = guessKind(title, comfortMinutes)
	// The AI may have known better, and a small change to the name is no reason to doubt it.
	const isNoNews = !guess.isSure && guess.kind === guessKind(goal.title, comfortMinutes).kind
	if (guess.kind === was || isNoNews) return null
	return { kind: guess.kind, kindIs: guess.isSure ? 'fair' : 'unsure' }
}

export function decide(state: NudgeState, command: Command, ctx: DecideContext): Decision {
	const at = ctx.now.toISOString()
	const event = (body: EventBody): NudgeEvent => ({ id: ctx.newId(), at, ...body }) as NudgeEvent

	switch (command.type) {
		case 'dump':
		case 'import': {
			const { drafts } = command
			if (!drafts.length) return no('There was nothing to untangle there.')
			// Whoever read them takes these out and says so. Leaving one off here would go unnoticed.
			if (drafts.some(({ distress }) => distress))
				return no('Nudge couldn’t add that. Nothing has been saved.')
			if (command.type === 'dump' && command.again) {
				const { again, text } = command
				// Another tab got there first, with the very same change.
				if (state.goals[mainIdOf(again)]) return { ok: true, events: [] }
				const left = drafts.map((draft) => {
					const first = firstStepLeft(draft, again, state)
					return first ? { ...draft, steps: [first] } : draft
				})
				const goals = draftsToGoals(left, state, withIdsFor(again, ctx))
				return {
					ok: true,
					events: [
						{
							id: again.ids,
							at,
							type: 'dumped',
							text,
							goals,
							...(again.of ? { againOf: again.of } : {}),
						},
					],
				}
			}
			const goals = draftsToGoals(drafts, state, ctx)
			return {
				ok: true,
				events: [
					command.type === 'dump'
						? event({ type: 'dumped', text: command.text, goals })
						: event({ type: 'imported', goals }),
				],
			}
		}

		case 'answer': {
			const goal = state.goals[command.goalId]
			const card = goal?.card
			if (!goal || !card) return no('There is no question waiting for that goal.')
			const chosen = card.options.find((o) => o.id === command.optionId)
			if (!chosen) return no('That option is no longer there.')
			const { effect } = chosen
			return check(state, [
				event({
					type: 'answered',
					goalId: goal.id,
					cardId: card.id,
					optionId: chosen.id,
					answer: chosen.label,
					effect:
						effect.kind === 'step'
							? { kind: 'step', step: makeStep(asBigger(goal), effect, ctx) }
							: effect,
				}),
			])
		}

		case 'agree':
			return check(state, [
				event({
					type: 'agreed',
					goalId: command.goalId,
					...(command.among?.length ? { among: othersOnShow(command.among, command.goalId) } : {}),
				}),
				...freshDay(state.agreedId, state, ctx),
			])

		case 'arrange': {
			const { goalId, shown, to } = command
			const from = shown.indexOf(goalId)
			if (from < 0) return no('That note is not there any more.')
			const order = afterMoving(shown, goalId, to)
			if (order.indexOf(goalId) === from) return { ok: true, events: [] }
			const after = state.arranged ? { after: state.arranged.at } : {}
			const move = event({ type: 'arranged', goalId, order, from, ...after })
			return check(state, [{ ...move, at: dateMove(ctx.now, state.arranged) }])
		}

		case 'putBack':
			return check(state, [
				event({ type: 'putBack', goalId: command.goalId }),
				...freshDay(command.goalId, state, ctx),
			])

		case 'finish': {
			const goal = state.goals[command.goalId]
			if (!goal) return no('That goal is not there any more.')
			const cause =
				command.outcome === 'failed' ? (goal.startedAt ? 'ran-out-of-time' : 'never-started') : null
			const finished = event({
				type: 'finished',
				goalId: goal.id,
				outcome: command.outcome,
				auto: false,
				cause,
			})
			return check(state, [finished, ...followUp(state, goal, command.outcome, ctx)])
		}

		case 'expire': {
			// Goals whose due date has passed fail by themselves: no one has to mark them. Not the one
			// being done, as no one should be told they've failed halfway through. And not when the day was
			// only a guess: that one is given another (guessedDays.ts).
			const events: NudgeEvent[] = []
			let current = state
			const isOverdue = (g: Goal) =>
				isToDo(g) &&
				g.id !== state.agreedId &&
				g.smart.dueAt !== null &&
				Date.parse(g.smart.dueAt) <= ctx.now.getTime() &&
				!isNotForAList(g, state)
			for (const goal of listGoals(state, isOverdue)) {
				const fresh = current.goals[goal.id]
				if (!fresh || !isToDo(fresh)) continue
				const batch = isGuessedDayGone(fresh, ctx.now)
					? anotherDay(fresh, nextGuessedDay(fresh, ctx.now, ctx.calibration), ctx)
					: [
							event({
								type: 'finished',
								goalId: goal.id,
								outcome: 'failed',
								auto: true,
								cause: fresh.startedAt ? 'ran-out-of-time' : 'never-started',
							}),
							...followUp(current, fresh, 'failed', ctx),
						]
				const result = check(current, batch)
				if (!result.ok) continue
				for (const e of result.events) {
					const applied = apply(current, e)
					if (applied.ok) current = applied.state
				}
				events.push(...result.events)
			}
			// One that was resting starts again when a day the person gave comes near.
			const isWaiting = (goal: Goal) =>
				goal.status === 'split' &&
				!goal.card &&
				isNearlyDue(goal, ctx.now) &&
				!openSteps(current.goals, goal.id).length
			for (const goal of listGoals(current, isWaiting)) {
				const result = check(current, bringUpNext(current, goal, false, ctx))
				if (result.ok) events.push(...result.events)
			}
			// Older goals came with questions. Nudge fills in what's missing now, and never asks.
			const isMissingParts = (goal: Goal) =>
				goal.status === 'shaping' && !isNotForAList(goal, state)
			for (const goal of listGoals(current, isMissingParts)) {
				const result = check(current, fillIn(goal, current, ctx))
				if (result.ok) events.push(...result.events)
			}
			return { ok: true, events }
		}

		case 'reflect': {
			const goal = state.goals[command.goalId]
			if (!goal) return no('That goal is not there any more.')
			const { reflection, goOn } = command
			// Answered on another device first: what came next was settled there.
			if (goal.status !== 'failed' || goal.reflection || !goOn)
				return check(state, [
					event({ type: 'reflected', goalId: goal.id, reflection, retry: null }),
				])
			const { next, retry, insteadOf } = freshTry(goal, goOn, state, ctx)
			return check(state, [
				event({
					type: 'reflected',
					goalId: goal.id,
					reflection: { ...reflection, next },
					retry,
					ifUnanswered: true,
				}),
				...(insteadOf ? [event({ type: 'removed', goalId: insteadOf, ifOpen: true })] : []),
				...(goOn === 'now' && retry
					? [event({ type: 'agreed', goalId: retry.id }), ...freshDay(state.agreedId, state, ctx)]
					: []),
			])
		}

		case 'remove': {
			const goal = state.goals[command.goalId]
			if (!goal) return no('That goal is not there any more.')
			return check(state, [
				event({ type: 'removed', goalId: goal.id }),
				...followUp(state, goal, 'removed', ctx),
			])
		}

		case 'undo': {
			const undone = undo(state, command, ctx)
			return 'message' in undone ? no(undone.message) : check(state, undone.events)
		}

		case 'complete': {
			const goal = state.goals[command.goalId]
			if (goal?.status !== 'split') return no('That goal is not there any more.')
			const card = isThatAllCard(goal.title, ctx)
			const thatsAll = card.options.find(({ effect }) => effect.kind === 'complete')
			return check(state, [
				...openSteps(state.goals, goal.id).map(({ id }) =>
					event({ type: 'removed', goalId: id, ifOpen: true }),
				),
				event({ type: 'asked', goalId: goal.id, card, auto: true }),
				event({
					type: 'answered',
					goalId: goal.id,
					cardId: card.id,
					optionId: thatsAll?.id ?? null,
					answer: thatsAll?.label ?? goal.title,
					effect: { kind: 'complete' },
					auto: true,
				}),
			])
		}

		case 'keepWanting': {
			const goal = state.goals[command.goalId]
			if (!goal) return no('That goal is not there any more.')
			if (isToDo(goal))
				return check(state, anotherDay(goal, dayIfWanted(ctx.now), ctx, { stillWanted: true }))
			const needsAStep =
				goal.status === 'split' && !goal.card && !openSteps(state.goals, goal.id).length
			const isTheirDayAhead =
				!isGuess(goal, 'dueAt') && Date.parse(goal.smart.dueAt ?? '') > ctx.now.getTime()
			if (isTheirDayAhead)
				return check(state, needsAStep ? bringUpNext(state, goal, false, ctx) : [])

			const dueAt = guessLookAgain(kindOf(goal), ctx.now, ctx.calibration)
			const kept = { ...goal, guesses: { ...goal.guesses, dueAt: 'unsure' as const } }
			return check(state, [
				event({ type: 'reshaped', goalId: goal.id, patch: { dueAt }, guesses: kept.guesses }),
				...(needsAStep ? bringUpNext(state, kept, false, ctx) : []),
			])
		}

		case 'confirm': {
			const isSame = ({ goalId, seen }: (typeof command.each)[number]) => {
				const goal = state.goals[goalId]
				const parts = Object.keys(seen) as Typed[]
				return goal !== undefined && parts.every((part) => partOf(goal, part) === seen[part])
			}
			const same = command.each.filter(isSame)
			if (command.each.length && !same.length) return no(CHANGED_MEANWHILE)
			return check(
				state,
				same.flatMap(({ goalId, seen }) => {
					const body = state.goals[goalId] && asTheirs(state.goals[goalId], seen)
					return body ? [event(body)] : []
				}),
			)
		}

		case 'edit': {
			const goal = state.goals[command.goalId]
			if (!goal) return no('That goal is not there any more.')
			const change = whatChanged(goal, command)
			if (change.patch.dueAt && Date.parse(change.patch.dueAt) <= ctx.now.getTime())
				return no(PASSED_DAY)
			const { title, patch, pace } = change
			const renamed = kindForNewName(goal, change, state, ctx.calibration.comfortMinutes)
			const kind = change.kind ?? renamed?.kind
			const kindIs = renamed?.kindIs ?? 'theirs'
			if (!title && !kind && !pace && !Object.keys(patch).length) return { ok: true, events: [] }

			const isSplit = goal.status === 'split'
			if (kind && (kind === 'task' || !isSplit)) {
				const draft = asAnotherKind(goal, change, { kind, kindIs }, ctx.now)
				// A quick task has no steps, so what they said about the open one goes to the task.
				const [step] = kind === 'task' ? openSteps(state.goals, goal.id) : []
				// Unless they've just said otherwise. The first thing to do isn't in the draft's own words.
				const { specific } = command.patch
				if (step)
					draft.said = {
						...whatIsTheirsInStep(step),
						...(specific ? { specific } : {}),
						...draft.said,
					}
				const made = draftsToGoals([draft], state, ctx)
				const goals = pace && kind === 'goal' ? withTheirPace(made, pace) : made
				return check(state, [
					event({
						type: 'dumped',
						text: '',
						goals,
						replaces: goal.id,
						...(renamed ? { ifKindGuessed: true as const } : {}),
					}),
					event({ type: 'removed', goalId: goal.id, ifOpen: true, replacedBy: goals[0]?.id }),
				])
			}
			if (isSplit) {
				const reshaped = event(reshape(goal, { ...change, ...(kind ? { kind } : {}) }, kindIs, ctx))
				const another = title ? stepForNewName : kind ? betterStep : () => []
				return check(state, [reshaped, ...another(state, reshaped, goal.id, ctx)])
			}
			const again = guessedForNewName(goal, change, command, ctx)
			return check(state, [
				event({
					type: 'edited',
					goalId: goal.id,
					...newName(change),
					patch: { ...patch, ...again?.patch },
					...(again && Object.keys(again.guessedAgain).length
						? { guessedAgain: again.guessedAgain }
						: {}),
				}),
			])
		}
	}
}

const othersOnShow = (shown: readonly string[], picked: string) =>
	shown.filter((id) => id !== picked).slice(0, MAX_NOTES)

/** For a yes to something that has just become something else, on another device or tab. */
export const CHANGED_MEANWHILE = 'This has just changed on another device or tab. Is it right now?'

/**
 * Makes guesses someone has seen and said yes to their own. Null if there aren't any. Never the day:
 * saying yes to "maybe today" mustn't be what makes it due today.
 */
function asTheirs(goal: Goal, seen: Seen): EventBody | null {
	const agreed = (Object.keys(goal.guesses ?? {}) as Part[]).filter(
		(part) => part !== 'dueAt' && seen[part] !== undefined,
	)
	if (!agreed.length || !isOpen(goal)) return null
	const patch = Object.fromEntries(
		agreed
			.filter((part) => part !== 'kind' && part !== 'pace')
			.map((part) => [part, partOf(goal, part)]),
	) as EditPatch
	const kind = agreed.includes('kind') ? kindOf(goal) : undefined
	if (goal.status !== 'split') {
		// Something has to be in it for Nudge before ADR 10 to take it.
		const name = Object.keys(patch).length ? {} : { title: goal.title }
		return {
			type: 'edited',
			goalId: goal.id,
			...name,
			...(kind ? { kind: 'task' } : {}),
			patch,
		}
	}
	return {
		type: 'reshaped',
		goalId: goal.id,
		...(kind && kind !== 'task' ? { kind } : {}),
		...(goal.pace && agreed.includes('pace') ? { pace: goal.pace } : {}),
		patch,
		guesses: withoutGuesses(goal.guesses, agreed) ?? {},
	}
}

/**
 * A new day for the one that was being done, if its day went by meanwhile. Otherwise putting it back
 * would be what fails it.
 */
function freshDay(goalId: string | null, state: NudgeState, ctx: DecideContext): NudgeEvent[] {
	const goal = goalId ? state.goals[goalId] : undefined
	if (!goal?.smart.dueAt || Date.parse(goal.smart.dueAt) > ctx.now.getTime()) return []
	return anotherDay(goal, guessDue(minutesOf(goal), ctx.now, ctx.calibration), ctx)
}

/** A new guess in place of a day that has gone by. None without a day. */
function anotherDay(
	goal: Goal,
	dueAt: string | null,
	ctx: DecideContext,
	why: { stillWanted?: true } = {},
): NudgeEvent[] {
	if (!dueAt) return []
	const base = { id: ctx.newId(), at: ctx.now.toISOString(), goalId: goal.id }
	const ifGuess = isGuess(goal, 'dueAt') ? { ifGuess: true as const } : {}
	const guessedAgain = { dueAt: 'unsure' } as const
	return [{ ...base, type: 'edited', patch: { dueAt }, guessedAgain, ...ifGuess, ...why }]
}

/** Fills in what an older goal was still being asked about. What it has already stays. */
function fillIn(goal: Goal, state: NudgeState, ctx: DecideContext): NudgeEvent[] {
	const { specific, measurable, minutes, relevant, dueAt } = goal.smart
	const isSized = specific !== null && minutes !== null
	const guess = guessKind(goal.title, ctx.calibration.comfortMinutes)
	const kind = isSized || goal.parentId ? 'task' : guess.kind
	const given = {
		...(measurable ? { measurable } : {}),
		...(relevant ? { relevant } : {}),
		...(dueAt ? { dueAt } : {}),
	}
	const draft: Draft = {
		title: goal.title,
		kind,
		kindIs: guess.isSure && guess.kind === kind ? 'fair' : 'unsure',
		said: {
			...given,
			...(kind === 'task' && specific ? { specific } : {}),
			...(kind === 'task' && minutes ? { minutes } : {}),
		},
		theirStep: stepFrom(goal.title, specific, minutes),
		hunches: {},
		steps: [],
		distress: null,
		...(goal.isOrdinary ? { isOrdinary: true } : {}),
	}
	const base = { id: ctx.newId(), at: ctx.now.toISOString() }
	if (kind === 'task') {
		const { smart, guesses } = guessParts(draft, ctx.now, ctx.calibration)
		return [{ ...base, type: 'edited', goalId: goal.id, kind, patch: smart as EditPatch, guesses }]
	}
	const goals = draftsToGoals([draft], state, ctx)
	return [
		{ ...base, type: 'dumped', text: '', goals, replaces: goal.id },
		{
			...base,
			id: ctx.newId(),
			type: 'removed',
			goalId: goal.id,
			ifOpen: true,
			replacedBy: goals[0]?.id,
		},
	]
}

/** What to say about a day that has been. */
export const PASSED_DAY = 'Pick today or a later day.'

/** Only what's really different from before. */
function whatChanged(goal: Goal, { title, patch, kind, pace, isOrdinary }: Change): Change {
	const changed = Object.fromEntries(
		Object.entries(patch).filter(
			([part, value]) =>
				goal.smart[part as keyof EditPatch] !== value ||
				// Picking the very day that Nudge guessed still makes it theirs.
				(part === 'dueAt' && isGuess(goal, 'dueAt')),
		),
	) as EditPatch
	const newTitle = title?.trim()
	const isRenamed = Boolean(newTitle) && newTitle !== goal.title
	// If the first thing to do was just its name, it still is.
	if (isRenamed && newTitle && goal.smart.specific === goal.title && !changed.specific)
		changed.specific = newTitle
	return {
		...(isRenamed ? { title: newTitle, ...(isOrdinary ? { isOrdinary } : {}) } : {}),
		...(kind && kind !== kindOf(goal) ? { kind } : {}),
		...(pace?.trim() && pace.trim() !== goal.pace ? { pace: pace.trim() } : {}),
		patch: changed,
	}
}

/** The new name, if it has one, for the event that records it. */
const newName = ({ title, isOrdinary }: Change) =>
	title ? { title, ...(isOrdinary ? { isOrdinary } : {}) } : {}

/** A change to something bigger. Between a job and a long-term goal, only what was guessed moves. */
function reshape(
	goal: Goal,
	asked: Change,
	kindIs: Draft['kindIs'],
	{ now, calibration }: DecideContext,
): EventBody {
	const { title = goal.title, patch, kind = kindOf(goal), pace } = asked
	const given = [...Object.keys(patch), ...(pace ? ['pace'] : [])]
	const change = { type: 'reshaped' as const, goalId: goal.id }
	const renamed = newName(asked)
	const draft: Draft = {
		title,
		kind,
		kindIs,
		said: { ...whatIsTheirs(goal), ...patch },
		hunches: {},
		steps: [],
		distress: null,
	}
	if (kind === 'task' || kind === kindOf(goal)) {
		const guesses = withoutGuesses(goal.guesses, given) ?? {}
		const again =
			asked.title && guesses.measurable
				? guessParts({ ...draft, said: {} }, now, calibration)
				: undefined
		const sign = again && { measurable: again.smart.measurable }
		return {
			...change,
			...renamed,
			...(pace ? { pace } : {}),
			patch: { ...patch, ...sign },
			guesses: again ? { ...guesses, measurable: again.guesses.measurable } : guesses,
		}
	}
	const parts = guessParts(draft, now, calibration)
	const newPace = pace ?? parts.pace
	return {
		...change,
		kind,
		...renamed,
		...(newPace ? { pace: newPace } : {}),
		patch: parts.smart,
		guesses: withoutGuesses(parts.guesses, given) ?? {},
	}
}

/** Before ADR 10 a guessed day was never this far off, so one that is came from the person. */
const FURTHER_THAN_OLDER_GUESSES = 3 * 24 * 60 * 60 * 1000

/** The parts of a goal that came from the person, as far as anyone can tell. */
function whatIsTheirs(goal: Goal): Partial<Smart> {
	const { measurable, relevant, dueAt } = goal.smart
	if (goal.guesses) {
		return {
			...(measurable && !isGuess(goal, 'measurable') ? { measurable } : {}),
			...(relevant && !isGuess(goal, 'relevant') ? { relevant } : {}),
			...(dueAt && !isGuess(goal, 'dueAt') ? { dueAt } : {}),
		}
	}
	const isTheirDay =
		dueAt && Date.parse(dueAt) - Date.parse(goal.createdAt) > FURTHER_THAN_OLDER_GUESSES
	return isTheirDay ? { dueAt } : {}
}

/** The same for a step, where Nudge also gives the name and the reason. */
function whatIsTheirsInStep(step: Goal): Partial<Smart> {
	if (!step.guesses) return {}
	const { relevant, ...theirs } = whatIsTheirs(step)
	const { minutes } = step.smart
	return {
		...theirs,
		...(relevant && !relevant.startsWith(PART_OF) ? { relevant } : {}),
		...(isGuess(step, 'specific') ? {} : { specific: step.title }),
		...(minutes && !isGuess(step, 'minutes') ? { minutes } : {}),
	}
}

/** The same thing, started afresh as a different kind, with what the person said kept. */
function asAnotherKind(
	goal: Goal,
	change: Change,
	{ kind, kindIs }: Pick<Draft, 'kind' | 'kindIs'>,
	now: Date,
): Draft {
	const { title, patch } = change
	const { dueAt, ...theirs } = whatIsTheirs(goal)
	const stillAhead = dueAt && Date.parse(dueAt) > now.getTime() ? { dueAt } : {}
	const { specific, minutes: given, ...changed } = patch
	const minutes =
		given ?? (title && kind === 'task' ? (hearMinutes(title) ?? undefined) : undefined)
	const said = { ...theirs, ...stillAhead, ...changed }
	// Nobody knew which parts of an older goal were guesses, so they stay, as guesses.
	const { measurable, relevant } = goal.smart
	const isSense = meaningful(measurable)
	const older = goal.guesses ? {} : { ...(isSense ? { measurable } : {}), relevant }
	const name = title ?? goal.title
	const isTheirStep =
		goal.guesses && !isGuess(goal, 'specific') && goal.smart.specific !== goal.title
	// How long the whole of it takes says nothing about a first step, unless they said both.
	const step = specific ?? (isTheirStep ? goal.smart.specific : name)
	return {
		title: name,
		kind,
		kindIs,
		said: kind === 'task' && minutes ? { ...said, minutes } : said,
		theirStep: stepFrom(name, step, step === name ? null : minutes),
		hunches: older,
		steps: [],
		distress: null,
		...(change.isOrdinary || goal.isOrdinary ? { isOrdinary: true } : {}),
	}
}

/** A new long-term goal comes with a guessed pace, as drafts have no place for one. */
function withTheirPace([goal, ...steps]: NewGoal[], pace: string): NewGoal[] {
	if (!goal) return []
	const { pace: _, ...guesses } = goal.guesses ?? {}
	return [{ ...goal, pace, guesses }, ...steps]
}

/** Makes sure the events would be accepted, so the UI never records something the server refuses. */
function check(state: NudgeState, events: NudgeEvent[]): Decision {
	let current = state
	for (const e of events) {
		const result = apply(current, e)
		if (!result.ok) return no(result.reason)
		current = result.state
	}
	return { ok: true, events }
}
