import { useEffect, useState } from 'react'

/** Longer than the gap between two quick taps, and too short to notice when tapping on purpose. */
const SECOND_TAP_MS = 500

/**
 * True for a moment after a part first shows, or shows something else (`what`). A double tap on
 * whatever was there before would otherwise press a button that has just turned up under the finger.
 */
export function useJustAppeared(what = ''): boolean {
	const [settled, setSettled] = useState<string | null>(null)
	useEffect(() => {
		const timer = setTimeout(() => setSettled(what), SECOND_TAP_MS)
		return () => clearTimeout(timer)
	}, [what])
	return settled !== what
}
