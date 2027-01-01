import { useSyncExternalStore } from 'react'

/** In the reader's own text size, so that's a 320 phone from about 145%, and never at 100%. */
const HUGE = '(max-width: 14rem)'

function onChange(tell: () => void) {
	const query = window.matchMedia(HUGE)
	query.addEventListener('change', tell)
	return () => query.removeEventListener('change', tell)
}

/** Whether only a few words fit across the screen, as with text at 200% on a small phone. */
export const useIsHugeText = () =>
	useSyncExternalStore(
		onChange,
		() => window.matchMedia(HUGE).matches,
		() => false,
	)
