import type { ClarificationCard, GoalKind, Guesses, Reflection, Smart } from './events'

export type {
	CameNext,
	CardOption,
	ClarificationCard,
	Criterion,
	EditPatch,
	GoalKind,
	GotInTheWay,
	Guesses,
	NewGoal,
	NudgeEvent,
	OptionEffect,
	Part,
	Reflection,
	Smart,
	SmartPatch,
} from './events'

/**
 * Where a goal is in its life. These names are internal: the app describes them in plain words.
 *
 * shaping   → still missing one of its five parts (only older goals: Nudge now guesses them all)
 * split     → a bigger goal, waiting quietly behind its current step
 * ready     → all five parts in place, can be picked
 * agreed    → the one Agreed Task being worked on now
 * succeeded → done
 * failed    → a day the person gave went by, or they said it failed. A lesson, not a verdict.
 * removed   → taken off the list
 */
export type GoalStatus =
	| 'shaping'
	| 'split'
	| 'ready'
	| 'agreed'
	| 'succeeded'
	| 'failed'
	| 'removed'

export type GoalSource = 'dump' | 'import' | 'step' | 'retry'

export interface Goal {
	id: string
	title: string
	/** Everything that was typed with it, and what Nudge called it then. Null for what wasn't typed. */
	dumpedAs: { title: string; text: string } | null
	status: GoalStatus
	/** The bigger goal this is a step of. */
	parentId: string | null
	smart: Smart
	/** Null for goals saved before ADR 10: ask kindOf() instead. */
	kind: GoalKind | null
	/** What Nudge guessed. Null for goals saved before ADR 10, as nobody knows. */
	guesses: Guesses | null
	/** How often and how much suits them, for a long-term goal. */
	pace: string | null
	/** Steps the AI suggested that haven't come up yet. */
	ideas: { title: string; minutes: number }[]
	/** The person says it's nothing worrying, though its name sounds like it could be (ADR 11). */
	isOrdinary: boolean
	/** The question Nudge is waiting on, if any. */
	card: ClarificationCard | null
	source: GoalSource
	createdAt: string
	updatedAt: string
	/** First time it was agreed, so a miss can tell "never started" from "ran out of time". */
	startedAt: string | null
	finishedAt: string | null
	/** How it finished, for misses: closed by the due date, and whether it was ever started. */
	auto: boolean
	cause: 'never-started' | 'ran-out-of-time' | null
	/** How often it was agreed and then put back unfinished. */
	timesPutBack: number
	/** How many days Nudge guessed for it have gone by since they last did anything with it. */
	guessedDaysGone: number
	/** Titles of finished steps, for bigger goals. */
	stepsDone: string[]
	/** The goal this one is a fresh try of. */
	retryOf: string | null
	reflection: Reflection | null
	/** What this was before it went, and they added it again. Its steps that were done stay with that. */
	againOf: string | null
	/** What took its place, when the person said it's a different kind of thing. */
	replacedBy: string | null
	/**
	 * Off the list, with only its result kept. Nothing more can happen to it, as Nudge before ADR 10
	 * has it as removed, and couldn't open a list where something did.
	 */
	isClosed: boolean
	/** Undone, so it never counts. What it says lives on in the copy it was replaced by, if any. */
	isUndone: boolean
	/** Undone, but older versions haven't been told yet, so they'd still have it on the list. */
	olderHaveIt: boolean
}

export interface NudgeState {
	goals: Record<string, Goal>
	/** Goal ids in the order they arrived. */
	order: string[]
	agreedId: string | null
	/** The order they last put the notes in, and when. Not there until they've moved one. */
	arranged?: Arrangement
}

export interface Arrangement {
	/** Goal ids, first to last. Some may have been done or taken off since. */
	ids: string[]
	at: string
}
