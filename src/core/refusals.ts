/**
 * Why the server wouldn't take a change, in the few ways that make a difference to the person
 * (ADR 16). What each means for them is in lib/useNotSaved.ts.
 */
export type WhyRefused =
	/** It's dated later than the server's clock, so this device's clock was ahead. */
	| 'clockAhead'
	/** The list has had as many changes as one can hold. */
	| 'full'
	/** There's more in it than one change can hold. */
	| 'tooBig'
	/** It can't happen to the list as it is, or this server doesn't know that kind of change. */
	| 'doesNotFit'

const WHYS: readonly unknown[] = [
	'clockAhead',
	'full',
	'tooBig',
	'doesNotFit',
] satisfies WhyRefused[]

/** A server from before it gave reasons says nothing that can be used here. */
export const isWhyRefused = (why: unknown): why is WhyRefused => WHYS.includes(why)

/** Something wrong with what was sent, as the server's checks put it (server/accept.ts). */
interface Issue {
	code?: string
	path: [string, number?, ...unknown[]]
}

/**
 * Which of the changes sent didn't pass the server's checks (events.ts), and why, from its error: a
 * list of what's wrong and where. Nothing if it failed for any other reason, such as no connection.
 */
export function failedChecks(error: unknown): Map<number, WhyRefused> {
	try {
		const issues = JSON.parse((error as Error).message) as Issue[]
		return new Map(
			issues.flatMap(({ code, path: [key, at] }) => {
				if (key !== 'events') return []
				// Without a place, it's the size of the whole save. Only a change that's too big for one by
				// itself is ever sent like that.
				const isTooBig = at === undefined || code === 'too_big'
				return [[at ?? 0, isTooBig ? 'tooBig' : 'doesNotFit'] as const]
			}),
		)
	} catch {
		return new Map()
	}
}
