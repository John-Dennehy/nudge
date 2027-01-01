import type { Calibration } from '@/core/calibration'
import { draftFromSuggestion, type Piece } from '@/core/untangle'
import { suggestGoals } from '@/server/journal'

/** A little longer than the server gives the AI. A dead connection would otherwise never end. */
const AI_WAIT_MS = 10_000
/** Anything beyond this much is read by Nudge's own rules, rather than by dozens of calls at once. */
const MOST_FOR_AI = 5

/** Uses the AI engine when it's on and answers well, and what the built-in rules made otherwise. */
export function untangleDump(
	pieces: readonly Piece[],
	calibration: Calibration,
	ai: boolean | null,
): Promise<Piece[]> {
	const options = { now: new Date(), comfortMinutes: calibration.comfortMinutes }
	const withAi = async (own: Piece): Promise<Piece> => {
		const { text } = own
		try {
			const { suggestions } = await suggestGoals({
				data: { text },
				signal: AbortSignal.timeout(AI_WAIT_MS),
			})
			const drafts = suggestions?.map((s) => draftFromSuggestion(s, text, options)) ?? []
			// If it put something ordinary into words that aren't for a list, the person's own are used.
			if (drafts.length && !drafts.some(({ distress }) => distress)) return { text, drafts }
		} catch {
			// Fall through to the built-in rules.
		}
		return own
	}
	return Promise.all(pieces.map((piece, i) => (ai && i < MOST_FOR_AI ? withAi(piece) : piece)))
}
