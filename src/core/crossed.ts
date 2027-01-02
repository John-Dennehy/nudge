import { againFrom, type LetGoIds } from './addedAgain'
import { calibrate } from './calibration'
import { type Change, type Command, type DecideContext, decide } from './decide'
import { isNotForAList, saysPlainly } from './distress'
import { apply, isOpen, listGoals, openSteps } from './journal'
import { isGuess, kindOf, partOf, type Typed } from './kinds'
import { PART_OF } from './steps'
import type { Goal, GoalKind, NudgeEvent, NudgeState, Reflection } from './types'
import { type Draft, guessKind, stepFrom } from './untangle'

/**
 * Two devices can change the same thing before either hears from the other. Nothing the person
 * typed, and no result they recorded, may go missing without a word. Whatever still fits is put
 * back. The rest is shown, with a way to add it again.
 */

/** Something typed that lost its place. */
export interface LeftOut {
	/** What it's about now, or null if that's no longer on the list. */
	goalId: string | null
	title: string
	change: Change
	/**
	 * The parts that didn't go in, when `change` has everything they ever said about it as well. That's
	 * all there, so that adding it again brings back the whole of it.
	 */
	typed?: Typed[]
	/** What it was, if it's gone. */
	was?: string
	note?: string
	/** What the same parts say instead. */
	instead: Change
	/** Why there's nowhere to put it, if there isn't. A quick task has no pace, for one. */
	nowhere: 'finished' | 'removed' | 'noRoom' | 'undo' | null
	/** A step that goes with it, if they'd said anything about one. */
	step?: Change
}

const TYPED = [
	'title',
	'kind',
	'pace',
	'specific',
	'measurable',
	'minutes',
	'relevant',
	'dueAt',
] as const satisfies Typed[]

const isResult = ({ status }: Goal) => status === 'succeeded' || status === 'failed'

/** Whether the person gave this part, as far as anyone can tell. */
function isTheirs(goal: Goal, part: Typed): boolean {
	if (part !== 'title' && isGuess(goal, part)) return false
	if (!goal.parentId && !goal.retryOf) return true
	// Nudge makes steps and second tries itself, so at first their names are its own too.
	if (part === 'title') return !isGuess(goal, 'specific')
	return part !== 'kind' && !(part === 'relevant' && goal.smart.relevant?.startsWith(PART_OF))
}

/** Whether this kind of thing has such a part at all. */
function hasRoomFor(goal: Goal, part: Typed): boolean {
	const isTask = kindOf(goal) === 'task'
	if (part === 'pace') return kindOf(goal) === 'goal'
	return isTask || (part !== 'specific' && part !== 'minutes')
}

const asChange = (goal: Goal, parts: readonly Typed[]): Change => {
	const { title, kind, pace, ...patch } = Object.fromEntries(
		parts.map((part) => [part, partOf(goal, part) ?? undefined]),
	)
	const isOrdinary = goal.isOrdinary && { isOrdinary: true }
	return {
		...(title && { title, ...isOrdinary }),
		...(kind && { kind }),
		...(pace && { pace }),
		patch,
	} as Change
}

const NOTHING: Change = { patch: {} }

/** The parts a change says anything about. */
const partsIn = ({ title, kind, pace, patch }: Change): Typed[] => {
	const all = { title, kind, pace, ...patch }
	return TYPED.filter((part) => all[part] !== undefined)
}

/**
 * Something that's gone, to add again: everything the person ever gave it that the kind they want
 * has a place for, with what they've typed since on top.
 */
export function withWhatTheyGave(goal: Goal, change: Change): LeftOut {
	const { kind = kindOf(goal), patch, ...typed } = change
	const isGiven = (part: Typed) =>
		part !== 'title' &&
		part !== 'kind' &&
		isTheirs(goal, part) &&
		partOf(goal, part) !== null &&
		hasRoomFor({ ...goal, kind }, part) &&
		// The first thing to do is often only its name again, and the name can change.
		partOf(goal, part) !== goal.title
	const before = asChange(goal, TYPED.filter(isGiven))
	const now = partsIn(change)
	return {
		goalId: null,
		title: goal.title,
		was: goal.id,
		...(now.length ? { typed: now } : {}),
		change: {
			...before,
			...(typed.title && { title: typed.title }),
			...(typed.pace && { pace: typed.pace }),
			kind,
			patch: { ...before.patch, ...patch },
		},
		instead: NOTHING,
		nowhere: goal.status === 'removed' ? 'removed' : 'finished',
	}
}

interface Crossing {
	/** What both sides knew. */
	before: NudgeState
	/** What this device had, with changes of its own. */
	mine: NudgeState
	/** What other devices have saved since. */
	theirs: NudgeState
	/** The two put together, as far as they fit. */
	after: NudgeState
}

/** The same thing in `state`, by whatever name it goes there. `side` knows what it came from. */
function sameThing(id: string, side: NudgeState, state: NudgeState): Goal | undefined {
	const goal = state.goals[id]
	if (goal?.replacedBy) return sameThing(goal.replacedBy, side, state)
	if (goal) return goal
	const from =
		side.goals[id]?.retryOf ?? Object.values(side.goals).find((g) => g.replacedBy === id)?.id
	return from ? sameThing(from, side, state) : undefined
}

/** What it was before this side changed it. */
function whatItWas(id: string, side: NudgeState, before: NudgeState): Goal | undefined {
	const from =
		side.goals[id]?.retryOf ?? Object.values(side.goals).find((g) => g.replacedBy === id)?.id
	return before.goals[id] ?? (from ? whatItWas(from, side, before) : undefined)
}

/** What someone typed about a step that Nudge may well have come up with, or null if nothing. */
function typedStep(step: Goal, bigger?: Goal): Change | null {
	// Older steps don't say what was guessed, so they count as all Nudge's own.
	if (!step.guesses || saysPlainly(step.title)) return null
	const isTyped = (part: Typed) =>
		part !== 'kind' &&
		isTheirs(step, part) &&
		partOf(step, part) !== null &&
		// What it's for can have given it its day.
		!(part === 'dueAt' && step.smart.dueAt === bigger?.smart.dueAt)
	const typed = TYPED.filter(isTyped)
	if (!typed.length) return null
	const isMore = (part: Typed) => part !== 'specific' || step.smart.specific !== step.title
	return sayable(asChange(step, ['title', ...typed.filter((p) => p !== 'title' && isMore(p))]))
}

/**
 * What someone typed about a step that has gone with no result, and isn't on what it was for either.
 * Something that becomes a quick task takes its steps off the list. One of them becomes what to do
 * first, and the rest of what they'd said about them has no place any more.
 */
function lostWithStep(step: Goal, bigger?: Goal): Typed[] {
	const isKept = (part: Typed) =>
		[part, 'title' as const, 'specific' as const].some(
			(at) => bigger !== undefined && partOf(bigger, at) === partOf(step, part),
		)
	return partsIn(typedStep(step, bigger) ?? NOTHING).filter(
		(part) => isTheirs(step, part) && !isKept(part),
	)
}

/** Without any words that are never said back. */
function sayable({ patch, ...rest }: Change): Change {
	const isFine = ([, words]: [string, unknown]) => !saysPlainly(String(words))
	return {
		...(Object.fromEntries(Object.entries(rest).filter(isFine)) as Omit<Change, 'patch'>),
		patch: Object.fromEntries(Object.entries(patch).filter(isFine)),
	}
}

/**
 * An undo goes in whole or not at all (ADR 13). When it can't, and the thing is still off the list,
 * this is what they'd have had back: to add again with one tap, along with everything they'd said
 * about it. A step that's been done is a result now, so it's never in here. `latest` is what it had
 * become where it was undone.
 */
function afterRefusedUndo(
	goalId: string,
	/** Its steps that went with it, and would have come back. */
	stepIds: readonly string[],
	state: NudgeState,
	latest: (goal: Goal) => Goal = (goal) => goal,
): LeftOut[] {
	const was = state.goals[goalId]
	if (!was || isNotForAList(was, state)) return []
	const steps = stepIds.flatMap((id) => {
		const step = state.goals[id]
		const isOff = step?.status === 'removed' && !step.finishedAt && !step.isUndone
		return isOff ? (typedStep(latest(step), was) ?? []) : []
	})
	const alone = (change: Change): LeftOut => ({
		...{ goalId: null, title: change.title ?? '', change: { ...change, kind: 'task' } },
		...{ instead: NOTHING, nowhere: 'undo', was: goalId },
	})
	if (was.parentId) {
		const change = was.status === 'removed' && typedStep(latest(was), state.goals[was.parentId])
		return change ? [alone(change)] : []
	}
	const now = sameThing(goalId, state, state)
	const isSwapped = now !== undefined && now.id !== goalId && isOpen(now)
	// It's on the list after all, or there with its result, and so is what they'd said about it.
	if (was.status !== 'removed' && !isSwapped) return steps.map(alone)

	const goal = latest(was)
	if (!isSwapped) {
		const offer = withWhatTheyGave(goal, NOTHING)
		const [step, ...others] = steps
		const change = { kind: kindOf(goal), ...sayable(offer.change) }
		return [{ ...offer, change, nowhere: 'undo', ...(step ? { step } : {}) }, ...others.map(alone)]
	}
	// It's there as a quick task, which has no place for some of it.
	const typed = TYPED.filter(
		(part) =>
			part !== 'kind' &&
			isTheirs(goal, part) &&
			partOf(goal, part) !== null &&
			partOf(goal, part) !== partOf(now, part) &&
			hasRoomFor(goal, part),
	)
	const parts: Typed[] = typed.includes('pace') ? [...typed, 'kind'] : typed
	const shown: LeftOut = {
		...{ goalId: now.id, title: now.title, change: sayable(asChange(goal, parts)) },
		...{ instead: asChange(now, parts), nowhere: null },
	}
	return [...(typed.length ? [shown] : []), ...steps.map(alone)]
}

/**
 * The same, for an undo that's refused there and then. `then` is how the thing and its steps were
 * before, if that's still known, as a change of theirs may never have gone in.
 */
export function refusedAtOnce(
	goalId: string,
	stepIds: readonly string[],
	state: NudgeState,
	then: NudgeState['goals'] = {},
): LeftOut[] {
	return afterRefusedUndo(goalId, stepIds, state, (goal) => {
		const was = then[goal.id]
		if (!was) return goal
		const isGiven = (part: Typed) => isTheirs(was, part) && partOf(was, part) !== null
		return withParts(goal, was, TYPED.filter(isGiven))
	})
}

/** `goal` with some of its parts as they are in `from`. */
function withParts(goal: Goal, from: Goal, parts: readonly Typed[]): Goal {
	const { title, kind, pace, ...smart } = Object.fromEntries(
		parts.map((part) => [part, partOf(from, part)]),
	)
	const guesses = { ...goal.guesses }
	for (const part of parts) {
		if (part === 'title') continue
		delete guesses[part]
		if (from.guesses?.[part]) guesses[part] = from.guesses[part]
	}
	return {
		...goal,
		...(title ? { title } : {}),
		...(kind ? { kind } : {}),
		...(pace ? { pace } : {}),
		smart: { ...goal.smart, ...smart },
		guesses: goal.guesses && guesses,
	} as Goal
}

/** The longest note a reflection can hold (core/events.ts). */
const MAX_NOTE = 1000

/** What was said on both devices. When they answered the same question, this side's answer stays. */
export function bothReflections(here: Reflection, there?: Reflection | null): Reflection {
	const [one = '', other = ''] = [here.note, there?.note]
	const note = other.includes(one) ? other : [one, other].filter(Boolean).join('\n')
	// What came next has happened there already.
	const next = there?.next ?? here.next
	return {
		...there,
		...here,
		...(next ? { next } : {}),
		...(note ? { note: note.slice(0, MAX_NOTE) } : {}),
	}
}

/** Puts back what still fits, as new changes, and lists the rest. */
export function mendCrossing(
	{ before, mine, theirs, after }: Crossing,
	ctx: DecideContext,
): { events: NudgeEvent[]; leftOut: LeftOut[] } {
	const events: NudgeEvent[] = []
	const leftOut: LeftOut[] = []
	let state = after

	const add = (more: NudgeEvent[]) => {
		for (const event of more) {
			const result = apply(state, event)
			if (!result.ok) continue
			state = result.state
			events.push(event)
		}
	}
	const does = (command: Command) => {
		const decision = decide(state, command, ctx)
		if (decision.ok) add(decision.events)
		return decision.ok
	}

	/** `typed` is what didn't go in, when `parts` has more to add back along with it. */
	const tell = (goal: Goal, parts: Typed[], now: Goal | undefined, typed = parts) => {
		// The first thing to do is often only its name again.
		const told = parts.filter((part) => part !== 'specific' || goal.smart.specific !== goal.title)
		if (!told.length || saysPlainly(goal.title)) return
		const isStillThere = now !== undefined && isOpen(now)
		// As another kind of thing, which is part of what's being told, it may have room after all.
		const as = told.includes('kind') ? goal : now
		const fits = told.filter((part) => !isStillThere || hasRoomFor(as ?? goal, part))
		const noRoom = told.filter((part) => !fits.includes(part))
		const news = fits.filter((part) => typed.includes(part))
		if (fits.length)
			leftOut.push({
				...(news.length && news.length < fits.length ? { typed: news } : {}),
				...(isStillThere ? {} : { was: goal.id }),
				goalId: isStillThere ? now.id : null,
				title: isStillThere ? now.title : goal.title,
				change: asChange(goal, fits),
				instead: isStillThere ? asChange(now, fits) : NOTHING,
				nowhere: isStillThere ? null : now ? 'finished' : 'removed',
			})
		if (noRoom.length)
			leftOut.push({
				goalId: null,
				title: (now ?? goal).title,
				change: asChange(goal, noRoom),
				instead: NOTHING,
				nowhere: 'noRoom',
			})
	}

	const isNewResult = (goal: Goal) =>
		isResult(goal) && !goal.auto && goal.status !== before.goals[goal.id]?.status

	/** Steps that are in the box already, as they were. */
	const toldSteps = new Map<string, Goal>()
	/**
	 * Does something for one side, and tells what goes with any steps that takes off. Not what went
	 * there as well, where whoever did it saw it go.
	 */
	const doesFor = (side: NudgeState, command: Command & { goalId: string }) => {
		const steps = openSteps(state.goals, command.goalId)
		does(command)
		for (const step of steps) {
			if (state.goals[step.id]?.status !== 'removed') continue
			const there = side.goals[step.id]
			const isSeen = (part: Typed) =>
				there?.status === 'removed' && partOf(there, part) === partOf(step, part)
			const lost = lostWithStep(step, sameThing(command.goalId, state, state)).filter(
				(part) => !isSeen(part),
			)
			if (!lost.length) continue
			tell(step, partsIn(typedStep(step) ?? NOTHING), undefined, lost)
			toldSteps.set(step.id, step)
		}
	}

	const mendWords = (side: NudgeState, goal: Goal) => {
		const was = whatItWas(goal.id, side, before)
		const found = sameThing(goal.id, side, state)
		const now = found?.status === 'removed' ? undefined : found
		// Nudge never renames anything, so another name than before is theirs, even if the rest isn't.
		const then = before.goals[goal.id]
		const isRenamed = then !== undefined && then.title !== goal.title
		const all = TYPED.filter(
			(part) =>
				(isTheirs(goal, part) || (part === 'title' && isRenamed)) && partOf(goal, part) !== null,
		)
		const typed = all.filter((part) => {
			const words = partOf(goal, part)
			const told = toldSteps.get(goal.id)
			if (told && partOf(told, part) === words) return false
			// "Yes, it's a bigger job" says so, though Nudge had guessed the same.
			const isYes = part === 'kind' && was !== undefined && isGuess(was, 'kind')
			// Older steps don't say what was guessed, so a new one counts as all Nudge's own.
			const isNew = was ? isYes || partOf(was, part) !== words : goal.guesses !== null
			return isNew && (!now || partOf(now, part) !== words) && !saysPlainly(String(words))
		})
		if (now && isOpen(now)) {
			// Nobody else has said anything else there.
			const isFree = (part: Typed) =>
				(part !== 'title' && isGuess(now, part)) ||
				(was !== undefined && partOf(now, part) === partOf(was, part))
			const back = typed.filter((part) => hasRoomFor(now, part) && isFree(part))
			if (back.length) doesFor(side, { type: 'edit', goalId: now.id, ...asChange(goal, back) })
			// A bigger thing has no room for a number of minutes, and it's no use anywhere else.
			const isOfUse = (part: Typed) => part !== 'minutes' || hasRoomFor(now, part)
			tell(
				goal,
				typed.filter((part) => !back.includes(part) && isOfUse(part)),
				now,
			)
			return
		}
		// A result that's put back takes its words along.
		const there = state.goals[goal.id]
		const goesWithResult = isNewResult(goal) && (!there || there.status === 'removed')
		// If it's added again it starts afresh, so everything they said about it goes too.
		if (!goesWithResult && typed.some((part) => part !== 'kind')) tell(goal, all, now, typed)
	}

	/** A result that's put back says what was changed on the other side since, too. */
	const withNewerWords = (goal: Goal, was?: Goal, there?: Goal) =>
		there && was
			? withParts(
					goal,
					there,
					TYPED.filter(
						(part) =>
							part !== 'kind' && isTheirs(there, part) && partOf(goal, part) === partOf(was, part),
					),
				)
			: goal

	const mendResult = (side: NudgeState, goal: Goal) => {
		const was = before.goals[goal.id]
		const isNews = isNewResult(goal)
		const isLookedAt =
			goal.reflection && JSON.stringify(goal.reflection) !== JSON.stringify(was?.reflection)
		const reflection = isLookedAt ? goal.reflection : null
		if (!isNews && !reflection) return

		const outcome = goal.status === 'succeeded' ? 'succeeded' : 'failed'
		const there = state.goals[goal.id]
		// It was finished here while it was being given back elsewhere, so that one's finished too.
		// Unless this is the very result that was undone.
		const isOther = there?.isUndone && there.finishedAt !== goal.finishedAt
		const back = isOther && isNews ? sameThing(goal.id, side, state) : undefined
		// If what came back has been taken off since, the result stays all the same, as it does for
		// anything else that's finished in one place and taken off in another.
		const isThere = back && !back.isUndone && (isOpen(back) || back.status === 'removed')
		const goalId = isThere ? back.id : goal.id
		const tellNote = (title: string) => {
			const note = reflection?.note
			const nothing = { change: NOTHING, instead: NOTHING }
			if (note) leftOut.push({ goalId: null, title, note, ...nothing, nowhere: 'noRoom' })
		}
		// It was undone elsewhere, so there's nothing to look back on.
		if (state.goals[goalId]?.isUndone && (state.goals[goalId].replacedBy || !isNews))
			return tellNote(goal.title)
		if (isNews && state.goals[goalId]?.status === 'split')
			doesFor(side, { type: 'complete', goalId })
		else if (isNews) does({ type: 'finish', goalId, outcome })

		const now = state.goals[goalId]
		if (now && isOpen(now)) {
			// It was missed here, and given more time elsewhere. There's nothing to look back on yet.
			tellNote(now.title)
			return
		}
		const isCounted = now?.status === outcome || now?.status === 'succeeded'
		const both = reflection ? bothReflections(reflection, now?.reflection) : null
		if (now && isCounted) {
			if (!both || JSON.stringify(both) === JSON.stringify(now.reflection)) return
			if (!now.isClosed) {
				does({ type: 'reflect', goalId, reflection: both })
				return
			}
		}
		// If both have a result, what was said about it there stays.
		const as = now && isResult(now) ? now : withNewerWords(goal, was, there)
		const parent = goal.parentId ? sameThing(goal.parentId, side, state) : undefined
		add([
			{
				id: ctx.newId(),
				at: ctx.now.toISOString(),
				type: 'kept',
				goalId,
				goal: {
					id: goalId,
					title: as.title,
					parentId: parent?.id ?? null,
					smart: as.smart,
					card: null,
					...(as.kind ? { kind: as.kind } : {}),
					...(as.guesses ? { guesses: as.guesses } : {}),
					...(as.isOrdinary ? { isOrdinary: true } : {}),
				},
				outcome,
				auto: goal.auto,
				cause: goal.cause,
				finishedAt: goal.finishedAt ?? ctx.now.toISOString(),
				reflection: both,
			},
		])
	}

	// Results first: "All done" takes off any step still open, along with what was typed there.
	const sides = [theirs, mine]
	for (const side of sides)
		for (const goal of listGoals(side, isResult)) {
			mendWords(side, goal)
			mendResult(side, goal)
		}

	/** What's already shown, by every id it has had. */
	const isShown = new Set<string>()
	const madeInto = (goal: Goal): Goal => {
		const next = goal.replacedBy ? mine.goals[goal.replacedBy] : undefined
		return next ? madeInto(next) : goal
	}
	const mineNow = (goal: Goal): Goal => {
		const then = mine.goals[goal.id]
		if (!then) return goal
		const now = madeInto(then)
		const both = before.goals[goal.id]
		// The list may only have heard of it since, and then that's all there is to go by.
		const isChanged = (part: Typed) =>
			both
				? partOf(now, part) !== partOf(both, part)
				: partOf(now, part) !== partOf(goal, part) && isTheirs(now, part)
		const isUntouched = (part: Typed) =>
			partOf(goal, part) === partOf(both ?? then, part) || (!both && !isTheirs(goal, part))
		// Whether a step's name is theirs goes by its first thing to do, so that comes along.
		const isSaid = (part: Typed) =>
			part === 'specific' && isChanged('title') && !isGuess(now, part) && isGuess(goal, part)
		const changed = TYPED.filter((part) => isChanged(part) || isSaid(part))
		const asItIs = withParts(goal, now, changed)
		// A pace said here has no place in the bigger job it has become there, so the kind comes along.
		const isAllThere = changed.every((part) => hasRoomFor(asItIs, part))
		const shown = isAllThere ? asItIs : withParts(goal, now, [...changed, 'kind'])
		// If both have changed the same part, the other's is shown by itself. So is what the kind of thing
		// it has become here has no place for.
		const hasPlace = TYPED.every((part) => !hasRoomFor(goal, part) || hasRoomFor(shown, part))
		if (hasPlace && changed.every(isUntouched)) isShown.add(goal.id)
		isShown.add(now.id)
		return shown
	}
	// An undo that didn't go in, of something that's still on the list here.
	for (const was of listGoals(mine, ({ isUndone }) => isUndone === true)) {
		const now = madeInto(was)
		const isRefused = state.goals[was.id] && !state.goals[was.id]?.isUndone && !state.goals[now.id]
		const isWithBigger = was.parentId && mine.goals[was.parentId]?.isUndone
		if (!isRefused || !isOpen(now) || isWithBigger) continue
		const isStepOfIt = (goal: Goal) => goal.parentId === was.id && goal.isUndone === true
		const stepIds = listGoals(mine, isStepOfIt).map(({ id }) => id)
		leftOut.push(...afterRefusedUndo(was.id, stepIds, state, mineNow))
	}
	for (const side of sides)
		for (const goal of listGoals(side, isOpen)) if (!isShown.has(goal.id)) mendWords(side, goal)
	return { events, leftOut }
}

/** The thing itself, if it's still on the list, even as another kind of thing. Never by its name. */
function stillThere({ goalId }: LeftOut, state: NudgeState): Goal | undefined {
	const there = goalId ? sameThing(goalId, state, state) : undefined
	return there && isOpen(there) ? there : undefined
}

const nameOf = ({ title, change }: LeftOut) => change.title ?? title

const isSameName = (one: string, other: string) => one.toLowerCase() === other.toLowerCase()

/** Whatever is on the list under its name: most likely they've added it again by hand. */
const calledThat = (left: LeftOut, state: NudgeState) =>
	listGoals(state, isOpen).filter((goal) => isSameName(goal.title, nameOf(left)))

/**
 * What of it isn't on the list. The rest may have been added since, here or in another tab. While the
 * thing itself is gone, that's only what they'd just typed, as the rest goes back with it. If they've
 * added it by hand, it's whatever else they'd said, too.
 */
export function notOnList(left: LeftOut, state: NudgeState): (Typed | 'note' | 'step')[] {
	const { title, kind, pace, patch } = left.change
	const said = { title, kind, pace, ...patch }
	const isNews = (part: Typed) => left.typed?.includes(part) ?? true
	const goals = Object.values(state.goals)
	const isNoteKept = goals.some(
		(goal) => goal.title === left.title && goal.reflection?.note?.includes(left.note ?? ''),
	)
	const step = left.step?.title
	const missingFrom = (there?: Goal) => {
		const isMissing = (part: Typed) =>
			said[part] !== undefined &&
			(there
				? partOf(there, part) !== said[part] &&
					(isNews(part) || part !== 'kind') &&
					(part !== 'title' || left.goalId !== null)
				: isNews(part))
		const isStepThere = there && goals.some((g) => g.parentId === there.id && g.title === step)
		return [
			...TYPED.filter(isMissing),
			...(step && !isStepThere ? ['step' as const] : []),
			...(left.note && !isNoteKept ? ['note' as const] : []),
		]
	}
	if (left.goalId) return missingFrom(sameThing(left.goalId, state, state))
	// With more than one of that name, the one that has most of it. A step belongs to something else.
	const [least] = calledThat(left, state)
		.filter(({ parentId }) => !parentId)
		.map(missingFrom)
		.sort((a, b) => a.length - b.length)
	return least ?? missingFrom()
}

/** Whether there's more to go back with it than `missing`, which is what the person is shown. */
export const hasMore = ({ goalId, nowhere, change }: LeftOut, missing: readonly string[]) =>
	!goalId &&
	nowhere !== 'noRoom' &&
	partsIn(change).some((part) => !['title', 'kind', ...missing].includes(part))

/**
 * What the thing itself says now in the same places, if it's still there. That's what using these
 * words instead would take away. It can have changed since they lost their place.
 */
export function saidInstead(left: LeftOut, state: NudgeState): Change | null {
	const there = stillThere(left, state)
	return there ? asChange(there, partsIn(left.change)) : null
}

/** Whether adding it again makes a second thing with the same name. */
export const makesASecond = (left: LeftOut, state: NudgeState) =>
	left.nowhere !== 'noRoom' && !stillThere(left, state) && calledThat(left, state).length > 0

/**
 * What adds it again: a change to the same thing, or a new one if that's gone. Null when it only
 * has words, with nowhere on the list for them.
 */
export function addAgain(
	left: LeftOut,
	state: NudgeState,
	now: Date,
	letGo: LetGoIds = new Set(),
): Command | null {
	const { goalId, change, nowhere, step } = left
	if (nowhere === 'noRoom') return null
	// Something else with the same name is never touched. Two of them are easy to see and put right, and
	// words written over are gone.
	const there = stillThere(left, state)
	if (there) return { type: 'edit', goalId: there.id, ...change }
	const { dueAt, ...patch } = change.patch
	const isAhead = dueAt && Date.parse(dueAt) > now.getTime()
	const name = nameOf(left)
	// Only a long-term goal has a pace, whatever the name sounds like.
	const kind = change.kind ?? (change.pace ? 'goal' : guessKind(name).kind)
	const { specific, minutes, ...shared } = patch
	const draft: Draft = {
		title: name,
		kind,
		kindIs: change.kind ? 'theirs' : 'fair',
		said: { ...(kind === 'task' ? patch : shared), ...(isAhead ? { dueAt } : {}) },
		theirStep: step
			? stepFrom(name, step.title, step.patch.minutes)
			: stepFrom(name, specific, minutes),
		hunches: {},
		steps: [],
		// It was on the list before, so the person has been asked about it already.
		isOrdinary: true,
		distress: null,
	}
	// One from before a release may not say what it was.
	const again = againFrom(left.was ?? goalId, left, state, letGo)
	return { type: 'dump', text: '', drafts: [draft], again }
}

/** What a new one has no place for until it's there: its pace, and the rest of what they said about a step. */
export function restOfIt(left: LeftOut, added: readonly NudgeEvent[], now: Date): Command[] {
	const goals = added.flatMap((event) => (event.type === 'dumped' ? event.goals : []))
	const goal = goals.find(({ parentId }) => !parentId)
	const step = goals.find(({ parentId }) => parentId)
	const { pace } = left.change
	const { dueAt, minutes: _, ...words } = left.step?.patch ?? {}
	const patch = { ...words, ...(dueAt && Date.parse(dueAt) > now.getTime() ? { dueAt } : {}) }
	return [
		...(goal && pace ? [{ type: 'edit', goalId: goal.id, pace, patch: {} } as const] : []),
		...(step && Object.keys(patch).length
			? [{ type: 'edit', goalId: step.id, patch } as const]
			: []),
	]
}

/** What goes if these words are used instead, and what kind of thing has no place for it. */
export interface GoesWith {
	kind: GoalKind
	change: Change
	steps: Change[]
}

/**
 * What they've said about it that goes with adding it again. Another kind of thing can have no place
 * for some of it, and another name can make it one. Null if nothing goes.
 */
export function goesWithAdding(left: LeftOut, state: NudgeState, now: Date): GoesWith | null {
	const there = stillThere(left, state)
	const command = there && addAgain(left, state, now)
	if (!command) return null
	// Only trying it says what Nudge would make of the name. Nothing here is kept.
	let made = 0
	const newId = () => `trying ${++made}`
	const decision = decide(state, command, { now, newId, calibration: calibrate(state) })
	if (!decision.ok) return null
	let then = state
	for (const event of decision.events) {
		const result = apply(then, event)
		if (result.ok) then = result.state
	}
	const after = sameThing(there.id, then, then)
	if (!after) return null
	const given = partsIn(left.change)
	const goes = (part: Typed) =>
		// The first thing to do always goes along, as the first step of something bigger.
		part !== 'specific' &&
		!given.includes(part) &&
		isTheirs(there, part) &&
		partOf(there, part) !== null &&
		!hasRoomFor(after, part)
	const change = asChange(there, TYPED.filter(goes))
	const steps = openSteps(state.goals, there.id).flatMap((step) => {
		const lost = then.goals[step.id]?.status === 'removed' ? lostWithStep(step, after) : []
		return lost.length
			? [asChange(step, ['title', ...lost.filter((part) => part !== 'title')])]
			: []
	})
	const isAny = partsIn(change).length > 0 || steps.length > 0
	return isAny ? { kind: kindOf(after), change, steps } : null
}

/** Only the words in it, for the box they can be put back into. */
export const wordsIn = ({ change: { title, pace, patch }, step, note }: LeftOut): string =>
	[title, patch.specific, patch.measurable, patch.relevant, pace, step?.title, note]
		.filter(Boolean)
		.join('\n')
