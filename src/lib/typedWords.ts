/**
 * Words typed into the brain dump but not added yet, put away while this tab logs in again. Only
 * this tab can read them. Never show them before the server has answered this page: until then,
 * whoever is looking may not have logged in.
 */

const KEY = 'nudge_typed_v1'

const read = (): string[] => {
	try {
		return JSON.parse(sessionStorage.getItem(KEY) ?? '[]')
	} catch {
		return []
	}
}

/** Returns false if the browser wouldn't keep them. */
export function putAway(text: string): boolean {
	if (!text.trim()) return true
	try {
		// Added to any still waiting, in case the login ran out again before they were put back.
		sessionStorage.setItem(KEY, JSON.stringify([...read(), text]))
		return true
	} catch {
		return false
	}
}

/** Takes back the words put away first, and forgets them. */
export function takeBack(): string | undefined {
	const [first, ...rest] = read()
	if (first === undefined) return undefined
	try {
		if (rest.length) sessionStorage.setItem(KEY, JSON.stringify(rest))
		else sessionStorage.removeItem(KEY)
	} catch {
		// Better shown twice than lost.
	}
	return first
}
