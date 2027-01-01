import { useEffect, useState } from 'react'

/** Longer than the gap between two quick taps, and too short to notice when tapping on purpose. */
const SECOND_TAP_MS = 500

interface Props {
	/** What's there to press. Null while the page is still opening, as nothing was pressed before it. */
	shown: string | null
}

/**
 * Takes every tap for a moment after something else has turned up under the finger. The second tap
 * of a double tap would otherwise press that. The keyboard isn't held up, as a key press is never
 * the end of a double tap.
 */
export function SecondTapGuard({ shown }: Props) {
	const [settled, setSettled] = useState(shown)
	// At once, so that it's never late for whatever shows next, or turns up halfway through a tap.
	if (settled === null && shown !== null) setSettled(shown)
	useEffect(() => {
		const timer = setTimeout(() => setSettled(shown), SECOND_TAP_MS)
		return () => clearTimeout(timer)
	}, [shown])
	return (
		settled !== null && settled !== shown && <div data-wide className="fixed inset-0 z-10 m-0!" />
	)
}
