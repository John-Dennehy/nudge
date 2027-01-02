import { useSyncExternalStore } from 'react'

/** The day, and nothing else. One for all tabs, so that a second tab doesn't ask something more. */
const ASKED_KEY = 'nudge_asked_if_wanted_v1'

/** For when storage is full or blocked, until the page is closed. */
let asked: string | null = null
const listeners = new Set<() => void>()

function lastAsked() {
	try {
		return localStorage.getItem(ASKED_KEY) ?? asked
	} catch {
		return asked
	}
}

function onAsked(tell: () => void) {
	listeners.add(tell)
	window.addEventListener('storage', tell)
	return () => {
		listeners.delete(tell)
		window.removeEventListener('storage', tell)
	}
}

/** "Still want to do this?" is asked about one thing a day at most, whatever they say to it. */
export function useAskedToday(startOfToday: Date) {
	const today = startOfToday.toDateString()
	const last = useSyncExternalStore(onAsked, lastAsked, () => null)
	return {
		hasAsked: last === today,
		answered: () => {
			asked = today
			try {
				localStorage.setItem(ASKED_KEY, today)
			} catch {}
			for (const tell of listeners) tell()
		},
	}
}
