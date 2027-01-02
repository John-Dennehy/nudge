import type { DecideContext } from './decide'
import { isToDo, listGoals } from './journal'
import { ideasFor, needsAName, WHATS_LEFT } from './playbooks'
import type { NextStep } from './steps'
import type { Goal, GoalKind, NudgeState } from './types'

/** Ids of changes this browser has let go of. */
export type LetGoIds = Pick<ReadonlySet<string>, 'has'>

/** Adding back something that had gone, as a new goal (crossed.ts). */
export interface Again {
	/** What it was before it went, if that's known. */
	of: string | null
	/**
	 * What its ids start with. They come from its words, so two tabs that both add it back at the same
	 * moment make the very same change, and it's there once.
	 */
	ids: string
}

/** A short code for some words, the same every time (cyrb53, by bryc, in the public domain). */
function codeFor(words: string): string {
	let [one, two] = [0xdeadbeef, 0x41c6ce57]
	for (let i = 0; i < words.length; i++) {
		const letter = words.charCodeAt(i)
		one = Math.imul(one ^ letter, 2654435761)
		two = Math.imul(two ^ letter, 1597334677)
	}
	one = Math.imul(one ^ (one >>> 16), 2246822507) ^ Math.imul(two ^ (two >>> 13), 3266489909)
	two = Math.imul(two ^ (two >>> 16), 2246822507) ^ Math.imul(one ^ (one >>> 13), 3266489909)
	return (4294967296 * (2097151 & two) + (one >>> 0)).toString(36)
}

const idIn = (ids: string, n: number) => `${ids}-${n}`

/** The main goal of what's added back. It's the first to get an id. */
export const mainIdOf = ({ ids }: Again) => idIn(ids, 1)

/**
 * `left` is all there is to add back. The same words can go and come back more than once. A change
 * this browser has let go of never comes back (lib/browserCopy.ts), so its id can't be used again.
 */
export function againFrom(
	of: string | null,
	left: unknown,
	{ goals }: NudgeState,
	letGo: LetGoIds,
): Again {
	const code = codeFor(JSON.stringify(left))
	for (let time = 1; ; time++) {
		const again = { of, ids: `again-${code}-${time}` }
		if (!goals[mainIdOf(again)] && !letGo.has(again.ids)) return again
	}
}

/** Ids for everything in it. */
export function withIdsFor({ ids }: Again, ctx: DecideContext): DecideContext {
	let n = 0
	return { ...ctx, newId: () => idIn(ids, ++n) }
}

/** Steps that were done for it before it went, on any device. They're results, and stay with that. */
function stepsDoneBefore(of: string | null, state: NudgeState): Goal[] {
	const was = of ? state.goals[of] : undefined
	if (!was) return []
	const own = listGoals(
		state,
		({ parentId, finishedAt, cause, isUndone }) =>
			parentId === was.id && finishedAt !== null && !cause && !isUndone,
	)
	return [...stepsDoneBefore(was.againOf, state), ...own]
}

/**
 * Where to begin with something bigger that's added back: never with a step that's been done. Null
 * if none has, as then it begins like anything else.
 */
export function firstStepLeft(
	{ title, kind }: { title: string; kind: GoalKind },
	{ of }: Again,
	state: NudgeState,
): NextStep | null {
	const done = new Set(stepsDoneBefore(of, state).map((step) => step.title))
	if (kind === 'task' || !done.size) return null
	const { steps, again } = ideasFor(title, kind)
	const left = [...steps, ...again].filter((step) => !done.has(step.title))
	// Two notes mustn't look the same, apart from steps that show what they're for.
	const toDo = new Set(listGoals(state, isToDo).map((goal) => goal.title))
	const isNew = (step: NextStep) => !toDo.has(step.title) || needsAName(step.title)
	return left.find(isNew) ?? left[0] ?? WHATS_LEFT
}

/** The list with those steps under what it is now, so that they aren't suggested next, either. */
export function withStepsBefore({ id, againOf }: Goal, state: NudgeState): NudgeState {
	const before = stepsDoneBefore(againOf, state).map((step) => [step.id, { ...step, parentId: id }])
	return before.length
		? { ...state, goals: { ...state.goals, ...Object.fromEntries(before) } }
		: state
}
