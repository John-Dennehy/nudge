/**
 * The most a saved change can hold. The add box takes 4,000 characters, and whatever it makes of
 * them has to fit: a change the server refuses is never saved.
 */

/** One thought can fill the box. The rest is room for Nudge's own words around it. */
export const MAX_TEXT = 5000
/** 2,000 ideas of one letter each, each with a first step. */
export const MAX_GOALS = 4000
/** The longest guess is 10 hours, and half as much again if things often take longer. */
export const MAX_MINUTES = 900
/**
 * The most one save can hold, in bytes as JSON. The biggest dump the box can make is about 1 MB.
 * It's sent as up to twice that, and the host turns away anything over 4.5 MB.
 */
export const MAX_SAVE_BYTES = 1_500_000

export const sizeOf = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length

/** Everything in a list is a change, a goal or a card's option. As JSON, none can be smaller. */
const SMALLEST_ITEM = 50

/**
 * Whether what was sent could be a save within the limit, found out without checking what's in it.
 * One goal can be sent once and pointed to thousands of times, so a small request can unpack to
 * hundreds of MB. This counts it as often as it's pointed to, and stops as soon as it's too much.
 * It never counts more than `sizeOf` would, so it turns away nothing that fits.
 */
export function couldFit(sent: unknown): boolean {
	let size = 0
	let items = 0
	const waiting = [sent]
	while (waiting.length) {
		const value = waiting.pop()
		if (typeof value === 'string') size += value.length + 2
		else if (Array.isArray(value)) {
			items += value.length
			if (items > MAX_SAVE_BYTES / SMALLEST_ITEM) return false
			for (const item of value) waiting.push(item)
		} else if (typeof value === 'object' && value !== null) {
			for (const [key, inside] of Object.entries(value)) {
				if (inside === undefined) continue
				size += key.length + 4
				waiting.push(inside)
			}
		}
		if (size > MAX_SAVE_BYTES) return false
	}
	return true
}
