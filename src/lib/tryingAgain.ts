/**
 * When to try the server again after it couldn't be reached (ADR 16). Soon at first, then less and
 * less often, as it may be down for a while with everyone's browser asking. Something that says it
 * may be back, such as a connection or someone looking at Nudge again, is worth an earlier try.
 */

const FIRST_MS = 10_000
/** It's never longer than this before what someone typed is saved, once the server is back. */
const LONGEST_MS = 2 * 60_000
/** Connections can come and go many times a minute, so even then it leaves a moment in between. */
const SOONEST_MS = 3000
/** Up to this much sooner, so that not every browser asks at the same moment. */
const SPREAD = 0.25
/** The longest a timer can be set for. */
const MOST_MS = 2 ** 31 - 1

/** How long to wait, after this many tries in a row that failed. */
export function waitAfter(failed: number, random = Math.random): number {
	const wait = Math.min(FIRST_MS * 2 ** (failed - 1), LONGEST_MS)
	return failed > 1 ? wait * (1 - SPREAD * random()) : wait
}

export function tryingAgain(tryNow: () => void) {
	let timer: ReturnType<typeof setTimeout> | undefined
	let failed = 0
	let lastFailed = 0
	let isTrying = false
	/** Something said that the server may be back while a try was still waiting for its answer. */
	let isMaybeBack = false
	const setTimer = (ms: number) => {
		clearTimeout(timer)
		timer = setTimeout(
			() => {
				timer = undefined
				tryNow()
			},
			Math.min(ms, MOST_MS),
		)
	}
	return {
		/** A try has begun. */
		trying() {
			isTrying = true
			isMaybeBack = false
		},
		/** A try has failed, so there'll be another. */
		failed() {
			failed = isMaybeBack ? 1 : failed + 1
			lastFailed = performance.now()
			setTimer(isMaybeBack ? SOONEST_MS : waitAfter(failed))
			isTrying = false
		},
		/** The server has answered. */
		reached() {
			failed = 0
			isTrying = false
			clearTimeout(timer)
			timer = undefined
		},
		/** Nothing is wrong with the connection, but there's something to ask for then. */
		at: (ms: number) => setTimer(Math.max(ms, FIRST_MS)),
		/**
		 * The server may be back. Does nothing unless the last try failed, or one is still waiting: that
		 * may have been sent before the server was back, and never get an answer.
		 */
		maybeBack() {
			if (isTrying) {
				isMaybeBack = true
				return
			}
			if (!failed || timer === undefined) return
			failed = 1
			setTimer(Math.max(0, lastFailed + SOONEST_MS - performance.now()))
		},
	}
}
