import type { Calibration } from '@/core/calibration'
import { type Draft, draftFromSuggestion, type Read } from '@/core/untangle'
import { suggestGoals } from '@/server/journal'

/** A little longer than the server gives the AI. A dead connection would otherwise never end. */
const AI_WAIT_MS = 10_000

/** Uses the AI engine when it's on and answers well, and what the built-in rules made otherwise. */
export async function untangleDump(
	{ rest: text, drafts: own }: Read,
	calibration: Calibration,
	ai: boolean | null,
): Promise<Draft[]> {
	const options = {
		now: new Date(),
		comfortMinutes: calibration.comfortMinutes,
	}
	if (ai) {
		try {
			const { suggestions } = await suggestGoals({
				data: { text },
				signal: AbortSignal.timeout(AI_WAIT_MS),
			})
			const drafts = suggestions?.map((s) => draftFromSuggestion(s, text, options)) ?? []
			// If it put something ordinary into words that aren't for a list, the person's own are used.
			if (drafts.length && !drafts.some(({ distress }) => distress)) return drafts
		} catch {
			// Fall through to the built-in rules.
		}
	}
	return own
}
