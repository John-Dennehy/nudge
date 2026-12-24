/**
 * Words typed into the box, kept in this browser from the first letter until they're goals, so a
 * reload, a crash, a closed tab or a login that runs out can't lose them. Each box, and each set
 * of words on its way to being goals, has an entry of its own and holds a lock while it's in use.
 * An entry nobody holds was left behind, and the next empty box takes it over.
 *
 * Never show them before the server has answered this page: until then, whoever is looking may
 * not have logged in.
 */

const PREFIX = 'nudge_typed_v1:'

interface Entry {
	/** When it was started, so the oldest comes back first. */
	at: number
	text: string
}

function read(key: string): Entry | null {
	try {
		return JSON.parse(localStorage.getItem(key) ?? 'null')
	} catch {
		return null
	}
}

function remove(key: string) {
	try {
		localStorage.removeItem(key)
	} catch {
		// Better shown twice than lost.
	}
}

function keysOldestFirst(): string[] {
	try {
		return Object.keys(localStorage)
			.filter((key) => key.startsWith(PREFIX))
			.sort((a, b) => (read(a)?.at ?? 0) - (read(b)?.at ?? 0))
	} catch {
		return []
	}
}

/** Entries this page holds, which it knows without asking for their locks. */
const heldHere = new Set<string>()

/** Does the work only if no open box holds this entry. */
async function ifLeft<T>(key: string, work: () => T): Promise<T | undefined> {
	if (heldHere.has(key)) return undefined
	if (!navigator.locks) return work()
	return navigator.locks.request(key, { ifAvailable: true }, (lock) => (lock ? work() : undefined))
}

export type HeldWords = ReturnType<typeof holdWords>

export function holdWords() {
	const key = PREFIX + crypto.randomUUID()
	const at = Date.now()
	heldHere.add(key)
	let release = () => {}
	const until = new Promise<void>((resolve) => {
		release = resolve
	})
	const letGo = () => {
		heldHere.delete(key)
		release()
	}
	// Refused if the page is already closing, when there's nothing left to hold.
	navigator.locks?.request(key, () => until).catch(() => {})

	/** Returns false if the browser wouldn't keep them. */
	const keep = (text: string): boolean => {
		if (!text.trim()) {
			remove(key)
			return true
		}
		try {
			localStorage.setItem(key, JSON.stringify({ at, text } satisfies Entry))
			return true
		} catch {
			return false
		}
	}

	return {
		keep,
		/** Leaves them for the next empty box. */
		letGo,
		/** They're goals now. */
		done() {
			remove(key)
			letGo()
		},
		/** Takes over the oldest words left behind, if there's still room for them. */
		async takeOver(hasRoom: () => boolean): Promise<string | undefined> {
			for (const left of keysOldestFirst()) {
				const text = await ifLeft(left, () => {
					const entry = read(left)
					if (!entry || !hasRoom() || !keep(entry.text)) return undefined
					remove(left)
					return entry.text
				})
				if (text) return text
			}
			return undefined
		},
	}
}

/** Deletes words left behind. Any in a box that's still open stay. */
export async function forgetWords() {
	for (const key of keysOldestFirst()) await ifLeft(key, () => remove(key))
}
