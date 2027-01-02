/** True when the server refused a call because this browser isn't logged in. */
export function needsLogin(error: unknown): boolean {
	return error instanceof Response && error.status === 401
}

/** public/sw.js uses it too. */
const CHANNEL = 'nudge_login'

/** Says whether everything is kept somewhere that outlives this page. */
type Keep = () => boolean

const changes = new Set<Keep>()
const words = new Set<Keep>()
let leaving = false
let showStay = (_staying: boolean) => {}

const joinIn = (keeps: Set<Keep>) => (keep: Keep) => {
	keeps.add(keep)
	return () => {
		keeps.delete(keep)
	}
}

/** Checks that changes are in this browser's copy before the page goes. Returns a way to stop. */
export const keepChanges = joinIn(changes)

/** Puts half-typed words away just before the page goes. Returns a way to stop. */
export const keepWords = joinIn(words)

/** Whether this page could go now without losing anything, or stopping words on their way. */
export const allKept = () => words.size <= 1 && [...changes, ...words].every((keep) => keep())

/** Stops Nudge opening without a connection (public/sw.js) until someone has logged in again. */
async function closeOffline() {
	try {
		for (const name of await caches.keys()) void caches.delete(name)
	} catch {
		// This browser keeps nothing to open.
	}
}

/**
 * Hides the goals at once, here and in every other open tab, and opens the login page. Unsaved
 * changes stay in this browser's copy, and are sent after logging in. If they couldn't be kept
 * there, this page stays open behind a note instead, as it holds the only copy.
 * Returns whether the page is going.
 */
export function goToLogin(): boolean {
	const going = leave()
	const others = new BroadcastChannel(CHANNEL)
	others.postMessage('out')
	others.close()
	return going
}

function leave(): boolean {
	void closeOffline()
	if (!leaving) {
		// Words last, so they're only put away by a page that is going.
		const kept = [...changes].every((keep) => keep()) && [...words].every((keep) => keep())
		if (!kept) {
			showStay(true)
			return false
		}
		leaving = true
	}
	// The page stays up until the next one arrives, and the Back button can bring it back as it was.
	document.documentElement.hidden = true
	window.location.assign('/login')
	return true
}

/**
 * An open page shows this browser's copy without asking the server, so it checks the login each
 * time someone comes back to it. It asks even while there's no password, as one may be set while
 * the page is open. `check` answers with the live version's name when they may be here. `onStay`
 * is told when the page has to stay open but hidden, and when that's over. Returns a way to stop.
 */
export function watchLogin(check: () => Promise<unknown>, onStay: (staying: boolean) => void) {
	showStay = onStay
	let busy = false
	const ask = async () => {
		if (busy || document.visibilityState !== 'visible') return
		busy = true
		try {
			// Anything else, such as a Wi-Fi sign-in page, didn't come from Nudge and says nothing.
			if (typeof (await check()) === 'string') onStay(false)
		} catch (error) {
			if (needsLogin(error)) goToLogin()
		}
		busy = false
	}
	const onShow = (event: PageTransitionEvent) => {
		if (!event.persisted) return
		if (document.documentElement.hidden) window.location.reload()
		else void ask()
	}
	const others = new BroadcastChannel(CHANNEL)
	// Once is enough: public/sw.js says it too, each time the login page opens.
	others.onmessage = () => void (leaving || leave())
	document.addEventListener('visibilitychange', ask)
	window.addEventListener('focus', ask)
	window.addEventListener('pageshow', onShow)
	return () => {
		others.close()
		document.removeEventListener('visibilitychange', ask)
		window.removeEventListener('focus', ask)
		window.removeEventListener('pageshow', onShow)
	}
}

/**
 * Waits for a server call made by a button. If the login has run out, goes to the login page and
 * never settles, so nothing after the call runs as though it had worked.
 */
export async function orLogin<T>(call: Promise<T>): Promise<T> {
	try {
		return await call
	} catch (error) {
		if (!needsLogin(error)) throw error
		goToLogin()
		return new Promise<never>(() => {})
	}
}
