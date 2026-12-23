/** True when the server refused a call because this browser isn't logged in. */
export function needsLogin(error: unknown): boolean {
	return error instanceof Response && error.status === 401
}

/** Unsaved changes stay in this browser's copy, and are sent after logging in. */
export function goToLogin() {
	window.location.assign('/login')
}
