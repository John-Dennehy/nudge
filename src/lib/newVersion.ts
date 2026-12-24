import { oneTabAtATime } from './browserCopy'
import { allKept, goToLogin, needsLogin } from './needsLogin'

/** Which build this code came from. The server's is newer once a new version is live. */
export const BUILD: string = import.meta.env.VITE_BUILD ?? ''

/**
 * Anything typed or chosen that a reload would lose or disturb, or marked `data-half-done`. Words
 * in the main box would come back, but not the cursor, so they count too.
 */
function halfDone(): boolean {
	const fields = document.querySelectorAll<HTMLInputElement | HTMLTextAreaElement>(
		'input, textarea',
	)
	return (
		!!document.querySelector('[data-half-done]') ||
		[...fields].some((field) =>
			field.type === 'radio' || field.type === 'checkbox'
				? (field as HTMLInputElement).checked !== (field as HTMLInputElement).defaultChecked
				: field.value,
		)
	)
}

const outOfSight = () => document.visibilityState === 'hidden'

/**
 * An installed app can stay open for weeks, so when it goes out of sight it asks which version is
 * live, and reloads if there's a newer one. Never while it can be seen, or with anything half done
 * or unsaved: it tries again the next time it goes out of sight. Waits for saves under way in any
 * tab. If the login is refused, it goes to the login page. Returns a way to stop.
 */
export function moveWhenOutOfSight(askLive: () => Promise<string>) {
	let going = false
	const move = async () => {
		if (!outOfSight()) {
			// Someone is back before the new page arrived. Stay on this one, or it would go under them.
			// Unless its goals are already hidden, as it's then on its way to the login page.
			if (going && !document.documentElement.hidden) window.stop()
			going = false
			return
		}
		const live = await askLive()
		// Anything but a name, such as a Wi-Fi sign-in page, didn't come from Nudge.
		if (typeof live !== 'string' || live === BUILD) return
		await oneTabAtATime(async () => {
			if (going || !outOfSight() || halfDone() || !allKept()) return
			going = true
			window.location.reload()
		})
	}
	const onChange = () =>
		void move().catch((error) => {
			// Offline, the page stays as it is.
			if (needsLogin(error)) goToLogin()
		})
	document.addEventListener('visibilitychange', onChange)
	return () => document.removeEventListener('visibilitychange', onChange)
}
