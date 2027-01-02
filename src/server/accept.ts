import { z } from 'zod'
import { eventSchema } from '@/core/events'
import { apply, replay } from '@/core/journal'
import { CLOCK_SLACK_MS, couldFit, MAX_SAVE_BYTES, sizeOf } from '@/core/limits'
import type { WhyRefused } from '@/core/refusals'
import type { NudgeEvent, NudgeState } from '@/core/types'

/** The longest a journal can grow, and the most events in one save. */
export const MAX_EVENTS = 20_000
export const MAX_BATCH = 50

const TOO_MUCH = 'Too much in one save'

/**
 * Checks every change, and says one thing that's wrong with each bad one. That's all Nudge needs to
 * set it aside, and there can be 100,000 others: too many to send back.
 */
function checkEach(events: NudgeEvent[], ctx: z.RefinementCtx): NudgeEvent[] {
	return events.map((event, at) => {
		const { data, error } = eventSchema.safeParse(event)
		const wrong = error?.issues[0]
		if (wrong) ctx.addIssue({ ...wrong, path: [at, ...wrong.path] })
		return data ?? event
	})
}

/** What a save has to look like. Its size comes first, as checking every goal in it is slow. */
export const saveSchema = z.object({
	afterSeq: z.number().int().min(0),
	events: z
		.array(z.custom<NudgeEvent>())
		.min(1)
		.max(MAX_BATCH)
		.refine(couldFit, TOO_MUCH)
		.transform(checkEach)
		.refine((events) => sizeOf(events) <= MAX_SAVE_BYTES, TOO_MUCH),
})

/**
 * Takes out what the database can't hold: an invisible character, and half an emoji. Either can be
 * pasted in, and would otherwise make every save fail.
 */
export function storable(batch: NudgeEvent[]): NudgeEvent[] {
	const json = JSON.stringify(batch)
	if (!/\\u(?:0000|d[89a-f])/.test(json)) return batch
	return JSON.parse(json, (_, value) =>
		typeof value === 'string' ? value.replaceAll('\0', '').replace(/\p{Surrogate}/gu, '') : value,
	)
}

export type Verdict =
	| { ok: true }
	| {
			ok: false
			/** For whoever is looking into it. */
			reason: string
			why: WhyRefused
			/** Which change it is, counting from 0. Those before it are fine. */
			at: number
			/** The latest time that would be taken, if it's dated after that. */
			latest?: number
	  }

/**
 * Checks a batch against the journal it would join. The same rules the browser follows
 * (core/journal.ts) decide, plus a check on timestamps so a goal can't be failed early by a
 * device with its clock set ahead. It says which change is wrong and why, so that the browser can set
 * that one aside, and tell the person something they can use.
 */
export function acceptBatch(
	existing: readonly NudgeEvent[],
	batch: readonly NudgeEvent[],
	now: Date,
): Verdict {
	const no = (why: WhyRefused, at: number, reason: string) =>
		({ ok: false, reason, why, at }) as const
	if (batch.length > MAX_BATCH) return no('tooBig', MAX_BATCH, 'Too many changes at once')
	if (existing.length + batch.length > MAX_EVENTS)
		return no('full', Math.max(0, MAX_EVENTS - existing.length), 'This space is full')
	const latest = now.getTime() + CLOCK_SLACK_MS
	const ids = new Set(existing.map((e) => e.id))
	for (const [at, event] of batch.entries()) {
		if (Date.parse(event.at) > latest)
			return { ...no('clockAhead', at, 'A change is dated in the future'), latest }
		if (ids.has(event.id)) return no('doesNotFit', at, 'A change was sent twice')
		ids.add(event.id)
	}
	let state: NudgeState
	try {
		state = replay(existing)
	} catch (error) {
		return no('doesNotFit', 0, (error as Error).message)
	}
	for (const [at, event] of batch.entries()) {
		const result = apply(state, event)
		if (!result.ok) return no('doesNotFit', at, `Event ${at} (${event.type}): ${result.reason}`)
		state = result.state
	}
	return { ok: true }
}
