import { useState } from 'react'

/** Outside the page, so that going to Progress and back doesn't start again. A fresh load does. */
let hasNudgedThisVisit = false

/** Whether a note has given its one small nudge this visit, and a way to say it now has. */
export function useNudgeOnce() {
	const [hasNudged, setHasNudged] = useState(hasNudgedThisVisit)
	const nudged = () => {
		hasNudgedThisVisit = true
		setHasNudged(true)
	}
	return { hasNudged, nudged }
}
