import type { Calibration } from '@/core/calibration'
import { isForNoList } from '@/core/distress'
import { type Draft, draftFromSuggestion, untangle } from '@/core/untangle'
import { suggestGoals } from '@/server/journal'

/** Uses the AI engine when it's on and answers well, and the built-in rules otherwise. */
export async function untangleDump(
	text: string,
	calibration: Calibration,
	ai: boolean,
): Promise<Draft[]> {
	const options = {
		now: new Date(),
		comfortMinutes: calibration.comfortMinutes,
	}
	if (ai) {
		try {
			const { suggestions } = await suggestGoals({ data: { text } })
			const drafts = suggestions?.map((s) => draftFromSuggestion(s, text, options)) ?? []
			// If it put something ordinary into words that aren't for a list, the person's own are used.
			if (drafts.length && !drafts.some(({ title }) => isForNoList(title))) return drafts
		} catch {
			// Fall through to the built-in rules.
		}
	}
	return untangle(text, options)
}
