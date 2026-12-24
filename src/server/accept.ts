import { z } from 'zod'
import { eventSchema } from '@/core/events'
import { replay } from '@/core/journal'
import { couldFit, MAX_SAVE_BYTES, sizeOf } from '@/core/limits'
import type { NudgeEvent } from '@/core/types'

/** The longest a journal can grow, and the most events in one save. */
export const MAX_EVENTS = 20_000
export const MAX_BATCH = 50
/** How far ahead of the server's clock a device's clock may run. */
const CLOCK_SLACK_MS = 5 * 60 * 1000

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

/**
 * Checks a batch against the journal it would join. The same rules the browser follows
 * (core/journal.ts) decide, plus a check on timestamps so a goal can't be failed early by a
 * device with its clock set ahead. If one is, `latest` is the latest time that would be taken.
 */
export function acceptBatch(
	existing: readonly NudgeEvent[],
	batch: readonly NudgeEvent[],
	now: Date,
): { ok: true } | { ok: false; reason: string; latest?: number } {
	if (batch.length > MAX_BATCH) return { ok: false, reason: 'Too many changes at once' }
	if (existing.length + batch.length > MAX_EVENTS)
		return { ok: false, reason: 'This space is full' }
	const latest = now.getTime() + CLOCK_SLACK_MS
	const ids = new Set(existing.map((e) => e.id))
	for (const event of batch) {
		if (Date.parse(event.at) > latest) {
			return { ok: false, reason: 'A change is dated in the future', latest }
		}
		if (ids.has(event.id)) return { ok: false, reason: 'A change was sent twice' }
		ids.add(event.id)
	}
	try {
		replay(batch, replay(existing))
	} catch (error) {
		return { ok: false, reason: (error as Error).message }
	}
	return { ok: true }
}
