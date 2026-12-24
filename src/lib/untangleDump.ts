import type { Calibration } from '@/core/calibration'
import {
	cutText,
	type Draft,
	type Dump,
	draftFromSuggestion,
	splitIdeas,
	untangle,
} from '@/core/untangle'
import { suggestGoals } from '@/server/journal'
import { goToLogin, needsLogin } from './needsLogin'

/** The most text one saved change, or one question to the AI, can hold. */
const MAX_TEXT = 4000
/** One saved change holds up to 30 goals, and each draft can become two. */
const MAX_DRAFTS = 15
/** One quick thing should be on the list within two seconds, however slow the AI is. */
const QUICK_WAIT_MS = 2000
/** The server gives up on the AI after 8 seconds. This covers the way there and back. */
const DUMP_WAIT_MS = 10_000

/** Clearly one short thing, rather than a dump the AI might split better than the rules do. */
function isOneThing(text: string): boolean {
	return splitIdeas(text).length <= 1 && !text.includes(',') && text.split(/\s+/).length <= 12
}

/** The AI's drafts, or null if it's off, slow, out of reach or no use, or the page is closing. */
async function askAi(
	text: string,
	leaving: AbortSignal,
	toDraft: (s: Parameters<typeof draftFromSuggestion>[0]) => Draft,
): Promise<Draft[] | null> {
	try {
		// Not AbortSignal.any, which Safari only has from 17.4.
		const giveUp = new AbortController()
		const { signal } = giveUp
		const givenUp = new Promise<null>((resolve) => {
			signal.addEventListener('abort', () => resolve(null))
		})
		leaving.addEventListener('abort', () => giveUp.abort())
		setTimeout(() => giveUp.abort(), isOneThing(text) ? QUICK_WAIT_MS : DUMP_WAIT_MS)
		const answer = await Promise.race([suggestGoals({ data: { text }, signal }), givenUp])
		return answer?.suggestions?.length ? answer.suggestions.map(toDraft) : null
	} catch (error) {
		// The rules still add the goal, to be saved after logging in.
		if (needsLogin(error)) goToLogin()
		return null
	}
}

/**
 * Uses the AI engine when it's on and answers well and in time, and the built-in rules otherwise.
 * Text or lists too long for one saved change come back as several. `leaving` is for when the page
 * is closing: the rules then finish the job at once.
 */
export async function untangleDump(
	typed: string,
	calibration: Calibration,
	ai: boolean,
	leaving: AbortSignal,
): Promise<Dump[]> {
	const options = {
		now: new Date(),
		minutesFactor: calibration.minutesFactor,
		comfortMinutes: calibration.comfortMinutes,
	}
	// The database can't hold this invisible character, so one pasted in would block every save.
	const pieces = cutText(typed.replaceAll('\0', ''), MAX_TEXT)
	const [only] = pieces
	const guessed =
		ai && only && pieces.length === 1
			? await askAi(only, leaving, (s) => draftFromSuggestion(s, options))
			: null
	return pieces.flatMap((text) => {
		const drafts = guessed ?? untangle(text, options)
		const dumps: Dump[] = []
		for (let i = 0; i < drafts.length; i += MAX_DRAFTS) {
			dumps.push({ text: i ? '' : text, drafts: drafts.slice(i, i + MAX_DRAFTS) })
		}
		return dumps
	})
}
