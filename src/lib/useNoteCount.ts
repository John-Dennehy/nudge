import { useSyncExternalStore } from 'react'

/** The first is --breakpoint-wide in styles.css. In em, so bigger text gets fewer notes. */
const WIDE = '(min-width: 56.25em)'
const VERY_SMALL = '(max-width: 21.24em), (max-height: 34.99em)'

function onScreenChange(tell: () => void) {
	const queries = [WIDE, VERY_SMALL].map((query) => window.matchMedia(query))
	for (const query of queries) query.addEventListener('change', tell)
	return () => {
		for (const query of queries) query.removeEventListener('change', tell)
	}
}

function countForScreen() {
	if (window.matchMedia(WIDE).matches) return 5
	return window.matchMedia(VERY_SMALL).matches ? 2 : 3
}

/** How many notes to offer: 5 on a computer, 3 on a phone, 2 on a very small screen. */
export const useNoteCount = () => useSyncExternalStore(onScreenChange, countForScreen, () => 3)
