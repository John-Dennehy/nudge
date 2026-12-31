/** True when the server refused a call because this browser isn't logged in. */
export function needsLogin(error: unknown): boolean {
	return error instanceof Response && error.status === 401
}

/** Unsaved changes stay in this browser's copy, and are sent after logging in. */
export function goToLogin() {
	window.location.assign('/login')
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
