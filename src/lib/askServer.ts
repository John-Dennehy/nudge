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
/**
 * Doubles each time a call is given up on, so that a slow connection gets a try that's long enough.
 * It has a top, as the try under way when a dead connection comes back has to run out first.
 * Loading and saving share it, as they share the connection. It lasts until an answer, even a
 * refusal, comes without a wait of more than QUIET_MS. An answer that needed longer keeps it, or
 * the next call would be given up on as well.
 */
let patience = 1
const MOST_PATIENCE = 8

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
	return async (options: O): Promise<T> => {
		// It comes with a limit of its own.
		if (options.signal) return call(options)
		const limit = (QUIET_MS + JSON.stringify(options.data).length / SENT_PER_MS) * patience
		const giveUp = new AbortController()
		let ended = false
		let heard = performance.now()
		let longest = 0
		let answered = false
		let timer: ReturnType<typeof setTimeout> | undefined
		const wait = () => {
			clearTimeout(timer)
			if (ended) return
			longest = Math.max(longest, performance.now() - heard)
			heard = performance.now()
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
					answered = true
					wait()
					void eachPiece(answer.clone(), wait)
					return answer
				},
			})
			wait()
			if (longest <= QUIET_MS) patience = 1
			return result
		} catch (error) {
			if (!giveUp.signal.aborted) {
				wait()
				// With no answer at all, there's nothing to say the connection is any better.
				if (answered && longest <= QUIET_MS) patience = 1
				throw error
			}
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
