/**
 * The most a saved change can hold: one the server refuses is never saved. The box for new thoughts
 * takes any length, which goes in as pieces that each fit (untangle.ts).
 */

/** The most letters from the box in one change, and so in one thought. */
export const MAX_PIECE = 4000
/** One thought can fill a piece. The rest is room for Nudge's own words around it. */
export const MAX_TEXT = 5000
/** 2,000 ideas of one letter each, each with a first step. */
export const MAX_GOALS = 4000
/** More notes than any screen offers at once (lib/useNoteCount.ts), with room to spare. */
export const MAX_NOTES = 12
/** The longest guess is 10 hours, and half as much again if things often take longer. */
export const MAX_MINUTES = 900
/**
 * The most one save can hold, in bytes as JSON. The biggest piece makes about 1.6 MB.
 * It's sent as up to twice that, and the host turns away anything over 4.5 MB.
 */
export const MAX_SAVE_BYTES = 2_000_000

/** How far ahead of the server's clock a device's clock may run. */
export const CLOCK_SLACK_MS = 5 * 60 * 1000

export const sizeOf = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length

/** Everything in a list is a change, a goal or a card's option. As JSON, none can be smaller. */
const SMALLEST_ITEM = 50
/** Everything in a change, a goal or an option has a name. As JSON, that's at least `"a":0`. */
const SMALLEST_PART = 5

/** Whether it's an ordinary object, as everything in a real save is. */
function isPlain(value: object) {
	const parent = Object.getPrototypeOf(value)
	return parent === Object.prototype || parent === null
}

/**
 * Whether what was sent could be a save within the limit, found out without checking what's in it.
 * One goal can be sent once and pointed to thousands of times, so a small request can unpack to
 * hundreds of MB. This counts it as often as it's pointed to, and stops as soon as it's too much.
 * It never counts more than `sizeOf` would, so it turns away no real save that fits.
 */
export function couldFit(sent: unknown): boolean {
	let size = 0
	let items = 0
	let parts = 0
	const waiting = [sent]
	while (waiting.length) {
		const value = waiting.pop()
		if (typeof value === 'string') size += value.length + 2
		else if (Array.isArray(value)) {
			items += value.length
			if (items > MAX_SAVE_BYTES / SMALLEST_ITEM) return false
			for (const item of value) waiting.push(item)
		} else if (typeof value === 'object' && value !== null) {
			// A date, raw bytes, a wrapped-up string and the like. Listing what's in one can be slow.
			if (!isPlain(value)) return false
			for (const [key, inside] of Object.entries(value)) {
				// An empty part isn't sent on, but looking at it still takes time.
				if (++parts > MAX_SAVE_BYTES / SMALLEST_PART) return false
				if (inside === undefined) continue
				size += key.length + 4
				waiting.push(inside)
			}
		}
		if (size > MAX_SAVE_BYTES) return false
	}
	return true
}
