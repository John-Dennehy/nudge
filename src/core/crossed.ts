import { type Change, type Command, type DecideContext, decide } from './decide'
import { saysPlainly } from './distress'
import { apply, isOpen, listGoals } from './journal'
import { isGuess, kindOf, partOf, type Typed } from './kinds'
import { PART_OF } from './steps'
import type { Goal, NudgeEvent, NudgeState, Reflection } from './types'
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
	note?: string
	/** What the same parts say instead. */
	instead: Change
	/** Why there's nowhere to put it, if there isn't. A quick task has no pace, for one. */
	nowhere: 'finished' | 'removed' | 'noRoom' | null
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
	return {
		goalId: null,
		title: goal.title,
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

/** The longest note a reflection can hold (core/events.ts). */
const MAX_NOTE = 1000

/** What was said on both devices. When they answered the same question, this side's answer stays. */
export function bothReflections(here: Reflection, there?: Reflection | null): Reflection {
	const [one = '', other = ''] = [here.note, there?.note]
	const note = other.includes(one) ? other : [one, other].filter(Boolean).join('\n')
	return { ...there, ...here, ...(note ? { note: note.slice(0, MAX_NOTE) } : {}) }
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

	const tell = (goal: Goal, parts: Typed[], now: Goal | undefined) => {
		// The first thing to do is often only its name again.
		const told = parts.filter((part) => part !== 'specific' || goal.smart.specific !== goal.title)
		if (!told.length || saysPlainly(goal.title)) return
		const isStillThere = now !== undefined && isOpen(now)
		// As another kind of thing, which is part of what's being told, it may have room after all.
		const as = told.includes('kind') ? goal : now
		const fits = told.filter((part) => !isStillThere || hasRoomFor(as ?? goal, part))
		const noRoom = told.filter((part) => !fits.includes(part))
		if (fits.length)
			leftOut.push({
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

	const mendWords = (side: NudgeState, goal: Goal) => {
		const was = whatItWas(goal.id, side, before)
		const found = sameThing(goal.id, side, state)
		const now = found?.status === 'removed' ? undefined : found
		const all = TYPED.filter((part) => isTheirs(goal, part) && partOf(goal, part) !== null)
		const typed = all.filter((part) => {
			const words = partOf(goal, part)
			// Older steps don't say what was guessed, so a new one counts as all Nudge's own.
			const isNew = was ? partOf(was, part) !== words : goal.guesses !== null
			return isNew && (!now || partOf(now, part) !== words) && !saysPlainly(String(words))
		})
		if (now && isOpen(now)) {
			// Nobody else has said anything else there.
			const isFree = (part: Typed) =>
				(part !== 'title' && isGuess(now, part)) ||
				(was !== undefined && partOf(now, part) === partOf(was, part))
			const back = typed.filter((part) => hasRoomFor(now, part) && isFree(part))
			if (back.length) does({ type: 'edit', goalId: now.id, ...asChange(goal, back) })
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
		if (!goesWithResult && typed.some((part) => part !== 'kind')) tell(goal, all, now)
	}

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
		const goalId = back && isOpen(back) ? back.id : goal.id
		const tellNote = (title: string) => {
			const note = reflection?.note
			const nothing = { change: NOTHING, instead: NOTHING }
			if (note) leftOut.push({ goalId: null, title, note, ...nothing, nowhere: 'noRoom' })
		}
		// It was undone elsewhere, so there's nothing to look back on.
		if (state.goals[goalId]?.isUndone && (state.goals[goalId].replacedBy || !isNews))
			return tellNote(goal.title)
		if (isNews && state.goals[goalId]?.status === 'split') does({ type: 'complete', goalId })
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
				does({ type: 'reflect', goalId, reflection: both, retry: false })
				return
			}
		}
		// If both have a result, what was said about it there stays.
		const as = now && isResult(now) ? now : goal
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
	for (const side of sides) for (const goal of listGoals(side, isOpen)) mendWords(side, goal)
	return { events, leftOut }
}

/** What of it isn't on the list. The rest may have been added since, here or in another tab. */
export function notOnList(left: LeftOut, state: NudgeState): (Typed | 'note')[] {
	const { title, kind, pace, patch } = left.change
	const typed = { title, kind, pace, ...patch }
	const name = title ?? left.title
	const there = left.goalId
		? sameThing(left.goalId, state, state)
		: listGoals(state, isOpen).find((goal) => goal.title === name)
	const isMissing = (part: Typed) =>
		typed[part] !== undefined && (!there || partOf(there, part) !== typed[part])
	const isNoteKept = Object.values(state.goals).some(
		(goal) => goal.title === left.title && goal.reflection?.note?.includes(left.note ?? ''),
	)
	return [...TYPED.filter(isMissing), ...(left.note && !isNoteKept ? ['note' as const] : [])]
}

/**
 * What adds it again: a change to the same thing, or a new one if that's gone. Null when it only
 * has words, with nowhere on the list for them.
 */
export function addAgain(
	{ goalId, title, change, nowhere }: LeftOut,
	state: NudgeState,
	now: Date,
): Command | null {
	if (nowhere === 'noRoom') return null
	// It may have become another kind of thing since, or gone.
	const there = goalId ? sameThing(goalId, state, state) : undefined
	if (there && isOpen(there)) return { type: 'edit', goalId: there.id, ...change }
	const { dueAt, ...patch } = change.patch
	const isAhead = dueAt && Date.parse(dueAt) > now.getTime()
	const name = change.title ?? title
	const kind = change.kind ?? guessKind(name).kind
	const { specific, minutes, ...shared } = patch
	const draft: Draft = {
		title: name,
		kind,
		kindIs: change.kind ? 'theirs' : 'fair',
		said: { ...(kind === 'task' ? patch : shared), ...(isAhead ? { dueAt } : {}) },
		theirStep: stepFrom(name, specific, minutes),
		hunches: {},
		steps: [],
		// It was on the list before, so the person has been asked about it already.
		isOrdinary: true,
		distress: null,
	}
	return { type: 'dump', text: '', drafts: [draft] }
}

/** Only the words in it, for the box they can be put back into. */
export const wordsIn = ({ change: { title, pace, patch }, note }: LeftOut): string =>
	[title, patch.specific, patch.measurable, patch.relevant, pace, note].filter(Boolean).join('\n')
