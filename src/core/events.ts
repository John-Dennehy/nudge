import { z } from 'zod'
import { MAX_GOALS, MAX_MINUTES, MAX_NOTES, MAX_PIECE, MAX_TEXT } from './limits'

/**
 * Everything that happens in Nudge is recorded as an event. The journal of events is the only
 * thing stored, and the current state is rebuilt from it (see journal.ts). That keeps sync
 * simple, lets the server check every change, and gives Nudge a full history to learn from.
 */

const id = z.string().min(1).max(64)
const isoTime = z.iso.datetime({ offset: true })
const text = z.string().trim().min(1).max(MAX_TEXT)
const minutes = z.number().int().min(1).max(MAX_MINUTES)

/**
 * The five parts that make a goal ready to start. Each is filled in by answering a card (or
 * guessed from the brain dump). Internal only: the app never says "SMART".
 */
export const smartSchema = z.object({
	/** Specific: the first physical action. */
	specific: text.nullable(),
	/** Measurable: what done looks like. */
	measurable: text.nullable(),
	/** Achievable: the expected size, in minutes. */
	minutes: minutes.nullable(),
	/** Relevant: why it matters, or the bigger goal it serves. */
	relevant: text.nullable(),
	/** Time-bound: when it's due. Passing this without finishing fails the goal automatically. */
	dueAt: isoTime.nullable(),
})

export const smartPatchSchema = smartSchema.partial()

/** A change the person makes to a goal's parts. Parts can be changed but never emptied. */
export const editPatchSchema = z
	.object({ specific: text, measurable: text, minutes, relevant: text, dueAt: isoTime })
	.partial()

export const criterionSchema = z.enum(['specific', 'measurable', 'minutes', 'relevant', 'dueAt'])

/** A quick task, a bigger job that splits into steps, or a long-term goal (ADR 10). */
export const goalKindSchema = z.enum(['task', 'job', 'goal'])

/** Everything about a goal that can be a guess. Long-term goals have a pace instead of minutes. */
export const partSchema = z.enum(['kind', 'pace', ...criterionSchema.options])

/**
 * The parts Nudge guessed, and how much it trusts each: "unsure" ones are to be checked first. A
 * part that isn't here came from the person.
 */
export const guessesSchema = z.partialRecord(partSchema, z.enum(['fair', 'unsure']))

/** What choosing a card option does. */
export const optionEffectSchema = z.discriminatedUnion('kind', [
	/** Fill in one or more parts of the goal. */
	z.object({ kind: z.literal('set'), patch: smartPatchSchema }),
	/** Start the goal with a smaller step, tracked under it. */
	z.object({ kind: z.literal('step'), title: text, minutes }),
	/** A bigger goal has nothing left to do. */
	z.object({ kind: z.literal('complete') }),
])

export const cardOptionSchema = z.object({
	id,
	label: text,
	hint: z.string().max(120).optional(),
	effect: optionEffectSchema,
})

export const clarificationCardSchema = z.object({
	id,
	/** What the card is for: one missing part, splitting a big goal, or the next step of one. */
	about: z.enum(['split', 'next', ...criterionSchema.options]),
	question: text,
	options: z.array(cardOptionSchema).min(1).max(5),
})

/** A goal as it enters the journal, from a brain dump, a card answer or a fresh try. */
export const newGoalSchema = z.object({
	id,
	title: text,
	parentId: id.nullable(),
	smart: smartSchema,
	/** The question to ask next, when the goal isn't ready yet. */
	card: clarificationCardSchema.nullable(),
	/** Goals saved before ADR 10 have none of these. */
	kind: goalKindSchema.optional(),
	guesses: guessesSchema.optional(),
	/** How often and how much suits them, for a long-term goal: "10 minutes, three times a week". */
	pace: text.optional(),
	/** Steps the AI suggested after the first, for when that one is finished. */
	ideas: z
		.array(z.object({ title: text, minutes }))
		.max(3)
		.optional(),
	/** The person says it's nothing worrying, though its name sounds like it could be (ADR 11). */
	isOrdinary: z.literal(true).optional(),
})

/** What got in the way, when something failed. */
export const gotInTheWaySchema = z.enum(['too-big', 'too-tired', 'distracted', 'not-wanted'])
/** What came next: another way to do it, its next step, the same again, less of it, or nothing. */
export const cameNextSchema = z.enum([
	'message',
	'online',
	'few-minutes',
	'other-way',
	'next-step',
	'again',
	'smaller',
	'let-go',
])

/** Only the first two are older. They're no longer asked, and still count. */
export const reflectionSchema = z.object({
	/** After a miss: was it a reasonable goal? */
	reasonable: z.boolean().optional(),
	/** After a miss: was I overwhelmed? */
	overwhelmed: z.boolean().optional(),
	/** After a win: did it push me outside my comfort zone? */
	stretched: z.boolean().optional(),
	/** How long it took compared with the guess. */
	took: z.enum(['less', 'about-right', 'more']).optional(),
	note: z.string().trim().max(1000).optional(),
	// A list must still open here if a later Nudge knows more reasons than this one.
	why: gotInTheWaySchema.optional().catch(undefined),
	next: cameNextSchema.optional().catch(undefined),
})

const base = { id, at: isoTime }

export const eventSchema = z.discriminatedUnion('type', [
	z.object({
		...base,
		type: z.literal('dumped'),
		text: z.string().max(MAX_PIECE),
		goals: z.array(newGoalSchema).min(1).max(MAX_GOALS),
		/** The goal these take the place of, when the person says it's a different kind of thing. */
		replaces: id.optional(),
		/** That was only a guess, from a new name. Someone saying what kind of thing it is comes first. */
		ifKindGuessed: z.literal(true).optional(),
		/** The goal this is again, when they added back something that had gone. That one stays gone. */
		againOf: id.optional(),
		/**
		 * An undo. Nudge before ADR 10 can't reopen anything, so what comes back is a copy. This one
		 * change decides all of it, so it goes in whole or not at all. The ones after it only bring that
		 * version along, which takes no notice of this and would keep both.
		 */
		undoes: z
			.object({
				/** What these goals take the place of. */
				back: z
					.array(z.object({ was: id, now: id }))
					.min(1)
					.max(MAX_GOALS),
				/**
				 * When each was last changed, and how it stood then. If any has changed since, none of it
				 * happens. Taking something off can hide that it was finished elsewhere just before.
				 */
				ifSince: z
					.array(z.object({ goalId: id, at: isoTime, finishedAt: isoTime.nullable() }))
					.max(MAX_GOALS),
				/** The quick task it had been made into, which goes again. */
				swappedFor: id.optional(),
				/**
				 * Steps that Nudge brought up meanwhile, with the idea each used up. They go as if they'd
				 * never been, unless someone has changed them since.
				 */
				never: z
					.array(
						z.object({
							goalId: id,
							at: isoTime,
							idea: z.object({ title: text, minutes }).optional(),
						}),
					)
					.max(MAX_GOALS),
				/** The question it brought up on the bigger thing, which goes as well. */
				cardId: id.optional(),
			})
			.optional(),
	}),
	z.object({
		...base,
		type: z.literal('imported'),
		/** Up to 200 tasks from the first version of Nudge, each with a first step. */
		goals: z.array(newGoalSchema).min(1).max(400),
	}),
	z.object({
		...base,
		type: z.literal('answered'),
		goalId: id,
		cardId: id,
		/** The chosen option, or null for a write-in. */
		optionId: id.nullable(),
		answer: text,
		/** What the answer did, already worked out (write-ins included), so replay is exact. */
		effect: z.discriminatedUnion('kind', [
			z.object({ kind: z.literal('set'), patch: smartPatchSchema }),
			z.object({ kind: z.literal('step'), step: newGoalSchema }),
			z.object({ kind: z.literal('complete') }),
		]),
		/** Nudge chose this next step itself, so the person wasn't asked anything. */
		auto: z.literal(true).optional(),
	}),
	/** Nudge's next question for a goal (or null when it has nothing left to ask). */
	z.object({
		...base,
		type: z.literal('asked'),
		goalId: id,
		card: clarificationCardSchema.nullable(),
		/** Nudge answers this one itself, straight away. */
		auto: z.literal(true).optional(),
	}),
	z.object({
		...base,
		type: z.literal('agreed'),
		goalId: id,
		/** For an undo: when it was first started, and only if nothing but this is being done now. */
		again: z.object({ since: isoTime, ifDoing: id.nullable() }).optional(),
		/** For an undo: back to this, if that one had taken its place for a moment. */
		ifStarted: id.optional(),
		/** The other notes it was picked from, so that Nudge can learn from it (ADR 15). */
		among: z.array(id).max(MAX_NOTES).optional(),
	}),
	/**
	 * They moved one note among those on the screen (ADR 15). Versions before this take no notice of
	 * it, and neither does anything about the goal itself.
	 */
	z.object({
		...base,
		type: z.literal('arranged'),
		/** The note they moved. */
		goalId: id,
		/** Every note on the screen, in the order they now have. */
		order: z.array(id).min(2).max(MAX_NOTES),
		/** The place it was moved from, counting from 0. With the order, that says what it passed. */
		from: z
			.number()
			.int()
			.min(0)
			.max(MAX_NOTES - 1),
		/**
		 * When the order it changed was made, if there was one. It's the one thing that's sure about a
		 * move from a clock that was days ahead: it came after that (arranging.ts).
		 */
		after: isoTime.optional(),
	}),
	z.object({
		...base,
		type: z.literal('putBack'),
		goalId: id,
		/** For an undo: nobody put it back, so it doesn't count. */
		again: z.literal(true).optional(),
	}),
	z.object({
		...base,
		type: z.literal('finished'),
		goalId: id,
		outcome: z.enum(['succeeded', 'failed']),
		/** True when the due date passed and Nudge closed it, rather than the person. */
		auto: z.boolean(),
		/** For a miss: had it been started at all? Each teaches something different. */
		cause: z.enum(['never-started', 'ran-out-of-time']).nullable(),
	}),
	z.object({
		...base,
		type: z.literal('reflected'),
		goalId: id,
		reflection: reflectionSchema,
		/** A fresh, better-sized try after a miss. */
		retry: newGoalSchema.nullable(),
		/** Only if no other device has answered first, as then there would be two fresh tries. */
		ifUnanswered: z.literal(true).optional(),
	}),
	/** The person changed one or more parts of a goal Nudge had guessed. */
	z.object({
		...base,
		type: z.literal('edited'),
		goalId: id,
		/** They said it's a quick task, or Nudge took an older goal for one. */
		kind: z.literal('task').optional(),
		title: text.optional(),
		isOrdinary: z.literal(true).optional(),
		patch: editPatchSchema,
		/** Only when Nudge filled in what an older goal was missing: what it guessed. */
		guesses: guessesSchema.optional(),
		/**
		 * What Nudge guessed again: how to start, how long and when it's done, from a new name, or a day, as the one it had went by
		 * while it was being done. It never replaces anything the person gave that still holds.
		 */
		guessedAgain: z
			.object({
				specific: z.enum(['fair', 'unsure']),
				measurable: z.enum(['fair', 'unsure']),
				minutes: z.enum(['fair', 'unsure']),
				dueAt: z.literal('unsure'),
			})
			.partial()
			.optional(),
		/** They were asked if they still want it, and they do. */
		stillWanted: z.literal(true).optional(),
		/** Nudge moved a day it had guessed. Not if the person has picked one since. */
		ifGuess: z.literal(true).optional(),
	}),
	/**
	 * A change to a bigger job or a long-term goal. It has a name of its own because Nudge before
	 * ADR 10 refuses a change to one, but takes no notice of an event it doesn't know.
	 */
	z.object({
		...base,
		type: z.literal('reshaped'),
		goalId: id,
		kind: z.enum(['job', 'goal']).optional(),
		title: text.optional(),
		isOrdinary: z.literal(true).optional(),
		patch: smartPatchSchema,
		pace: text.optional(),
		/** Everything that's still a guess after this. */
		guesses: guessesSchema,
	}),
	z.object({
		...base,
		type: z.literal('removed'),
		goalId: id,
		/** Nudge took it off itself, so if another device finished it first, the result stays. */
		ifOpen: z.literal(true).optional(),
		/** The goal that took its place, for a change of kind. Without that one, this one stays. */
		replacedBy: id.optional(),
		/** For an undo that went in. Nudge has it as gone already, so this is for older versions. */
		ifUndone: z.literal(true).optional(),
	}),
	/**
	 * A result for something another device had changed or taken off meanwhile, so that it still
	 * counts. Nudge before ADR 10 takes no notice of this, and shows it as taken off.
	 */
	z.object({
		...base,
		type: z.literal('kept'),
		goalId: id,
		/** As it was when it finished, as this list may never have had it. */
		goal: newGoalSchema,
		outcome: z.enum(['succeeded', 'failed']),
		auto: z.boolean(),
		cause: z.enum(['never-started', 'ran-out-of-time']).nullable(),
		finishedAt: isoTime,
		reflection: reflectionSchema.nullable(),
	}),
])

export type NudgeEvent = z.infer<typeof eventSchema>
export type Smart = z.infer<typeof smartSchema>
export type SmartPatch = z.infer<typeof smartPatchSchema>
export type EditPatch = z.infer<typeof editPatchSchema>
export type Criterion = z.infer<typeof criterionSchema>
export type GoalKind = z.infer<typeof goalKindSchema>
export type Part = z.infer<typeof partSchema>
export type Guesses = z.infer<typeof guessesSchema>
export type NewGoal = z.infer<typeof newGoalSchema>
export type ClarificationCard = z.infer<typeof clarificationCardSchema>
export type CardOption = z.infer<typeof cardOptionSchema>
export type OptionEffect = z.infer<typeof optionEffectSchema>
export type Reflection = z.infer<typeof reflectionSchema>
export type GotInTheWay = z.infer<typeof gotInTheWaySchema>
export type CameNext = z.infer<typeof cameNextSchema>
