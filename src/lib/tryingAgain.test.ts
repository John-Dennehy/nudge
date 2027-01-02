import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { tryingAgain, waitAfter } from './tryingAgain'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

/** A server that's never there, and when each try was. */
function neverThere() {
	const tries: number[] = []
	const again = tryingAgain(() => {
		tries.push(Date.now())
		again.failed()
	})
	return { tries, again }
}

it('leaves longer after each failure, and never more than two minutes', () => {
	expect([1, 2, 3, 4, 5, 50].map((failed) => waitAfter(failed, () => 0) / 1000)).toEqual([
		10, 20, 40, 80, 120, 120,
	])
	// Not every browser at the same moment.
	expect(waitAfter(5, () => 1)).toBe(90_000)
})

it('tries about once in two minutes, however long the server is away', () => {
	const { tries, again } = neverThere()
	again.failed()
	vi.advanceTimersByTime(60 * 60_000)
	expect(tries.length).toBeGreaterThan(29)
	expect(tries.length).toBeLessThan(46)
})

it('tries soon when the connection may be back, but not at every flicker', () => {
	const { tries, again } = neverThere()
	again.failed()
	vi.advanceTimersByTime(10 * 60_000)
	tries.length = 0
	for (let i = 0; i < 300; i++) {
		again.maybeBack()
		vi.advanceTimersByTime(100)
	}
	expect(tries.length).toBeGreaterThan(5)
	expect(tries.length).toBeLessThan(12)
})

it('does nothing about a connection when nothing was wrong', () => {
	const { tries, again } = neverThere()
	again.maybeBack()
	again.failed()
	again.reached()
	again.maybeBack()
	vi.advanceTimersByTime(60 * 60_000)
	expect(tries).toEqual([])
})

it('remembers a sign that came while a try was hanging, and tries soon after that fails', () => {
	const tries: number[] = []
	const again = tryingAgain(() => {
		tries.push(Date.now())
		again.trying()
	})
	for (let i = 0; i < 6; i++) again.failed()
	vi.advanceTimersByTime(2 * 60_000)
	expect(tries).toHaveLength(1)
	again.maybeBack()
	vi.advanceTimersByTime(30_000)
	// Only once it has failed, as there's one try at a time.
	expect(tries).toHaveLength(1)
	again.failed()
	vi.advanceTimersByTime(3000)
	expect(tries).toHaveLength(2)
	// That was for the one sign.
	again.failed()
	vi.advanceTimersByTime(9000)
	expect(tries).toHaveLength(2)
})
