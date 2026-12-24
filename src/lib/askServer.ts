import * as server from '@/server/journal'

/**
 * Loading and saving the list, given up on if the server goes quiet. A connection can hang rather
 * than fail, and one call that never ends would hold up every later save.
 *
 * Giving up doesn't mean it wasn't saved: only the answer may be missing. That's safe to try again,
 * as a save names the position it expects (docs/adr/0005-event-journal.md).
 */

const QUIET_MS = 15_000
/** More time for a big change, as there's no telling how much of it a slow phone has sent. */
const SENT_PER_MS = 2
/** Each time in a row it's given up on, the next try gets twice as long, up to this many times. */
const MOST_PATIENCE = 4

interface Options {
	data: { afterSeq: number }
	signal?: AbortSignal
	fetch?: typeof fetch
}

/** True when a call was given up on, rather than refused or cut off. */
export const wentQuiet = (error: unknown) =>
	error instanceof DOMException && error.name === 'TimeoutError'

/** Calls back for each piece of an answer, so that a long list on a slow phone isn't cut short. */
async function eachPiece(answer: Response, arrived: () => void) {
	try {
		const reader = answer.body?.getReader()
		while (reader && !(await reader.read()).done) arrived()
	} catch {
		// Cut off part-way. The call itself reports that.
	}
}

function givingUp<O extends Options, T>(call: (options: O) => Promise<T>) {
	let patience = 1
	return async (options: O): Promise<T> => {
		// It comes with a limit of its own.
		if (options.signal) return call(options)
		const limit = (QUIET_MS + JSON.stringify(options.data).length / SENT_PER_MS) * patience
		const giveUp = new AbortController()
		let ended = false
		let timer: ReturnType<typeof setTimeout> | undefined
		const wait = () => {
			clearTimeout(timer)
			if (ended) return
			timer = setTimeout(
				() => giveUp.abort(new DOMException('No answer from the server', 'TimeoutError')),
				limit,
			)
		}
		wait()
		try {
			const result = await call({
				...options,
				signal: giveUp.signal,
				fetch: async (...request: Parameters<typeof fetch>) => {
					const answer = await fetch(...request)
					wait()
					void eachPiece(answer.clone(), wait)
					return answer
				},
			})
			patience = 1
			return result
		} catch (error) {
			if (!giveUp.signal.aborted) throw error
			patience = Math.min(patience * 2, MOST_PATIENCE)
			// Browsers differ in what they throw once it's stopped.
			throw giveUp.signal.reason
		} finally {
			ended = true
			clearTimeout(timer)
		}
	}
}

export const loadJournal = givingUp(server.loadJournal)
export const appendEvents = givingUp(server.appendEvents)
