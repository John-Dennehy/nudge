import { oneTabAtATime } from './browserCopy'
import { allKept } from './needsLogin'

/** Which build this code came from. The server's is newer once a new version is live. */
export const BUILD: string = import.meta.env.VITE_BUILD ?? ''

const RELOADED_KEY = 'nudge_reloaded_at'
const RELOAD_GAP_MS = 60_000

/** Text in a form that nothing keeps. What's in the main box is kept (typedWords.ts). */
const halfWritten = () =>
	[
		...document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
			'textarea, input:not([type=checkbox], [type=radio])',
		),
	].some((field) => field.value && !field.closest('[data-quick-add]'))

/** At most once a minute, in case a slow connection opens the old version again. */
function notJustReloaded(): boolean {
	try {
		if (Date.now() - Number(sessionStorage.getItem(RELOADED_KEY)) < RELOAD_GAP_MS) return false
		sessionStorage.setItem(RELOADED_KEY, String(Date.now()))
		return true
	} catch {
		return false
	}
}

/**
 * An installed app can stay open for weeks, so it moves to a new version when someone comes back
 * to it. Only if nothing would be lost: if not, it tries again next time. Waits for saves under
 * way in any tab.
 */
export async function moveToBuild(live: string) {
	if (live === BUILD) return
	await oneTabAtATime(async () => {
		if (!halfWritten() && allKept() && notJustReloaded()) window.location.reload()
	})
}
