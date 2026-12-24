/** True when the server refused a call because this browser isn't logged in. */
export function needsLogin(error: unknown): boolean {
	return error instanceof Response && error.status === 401
}

const CHANNEL = 'nudge_login'

/**
 * Hides the goals at once, here and in every other open tab, and opens the login page. Unsaved
 * changes stay in this browser's copy, and are sent after logging in.
 */
export function goToLogin() {
	leave()
	const others = new BroadcastChannel(CHANNEL)
	others.postMessage('out')
	others.close()
}

function leave() {
	// The page stays up until the next one arrives, and the Back button can bring it back as it was.
	document.documentElement.hidden = true
	window.location.assign('/login')
}

/**
 * An open page shows this browser's copy without asking the server, so it checks the login each
 * time someone comes back to it. `check` says whether there is a login at all. Returns a way to stop.
 */
export function watchLogin(check: () => Promise<boolean>) {
	let busy = false
	const ask = async () => {
		if (busy || document.visibilityState !== 'visible') return
		busy = true
		try {
			if (!(await check())) stop()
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
	others.onmessage = leave
	document.addEventListener('visibilitychange', ask)
	window.addEventListener('focus', ask)
	window.addEventListener('pageshow', onShow)
	function stop() {
		others.close()
		document.removeEventListener('visibilitychange', ask)
		window.removeEventListener('focus', ask)
		window.removeEventListener('pageshow', onShow)
	}
	return stop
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
