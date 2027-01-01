import { useCallback, useEffect, useRef, useState } from 'react'

/** Long enough for an empty place to be noticed, so that the same words again are news again. */
const EMPTY_MS = 100
/** Long enough to be read out. After that, nobody should come across it as if it had just happened. */
const GONE_MS = 10_000

/** What to have screen readers say. The words go in an aria-live region that's always there. */
export function useAnnouncements(): [string, (words: string) => void] {
	const [announcement, setAnnouncement] = useState('')
	const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
	const announce = useCallback((words: string) => {
		clearTimeout(timer.current)
		setAnnouncement('')
		timer.current = setTimeout(() => {
			setAnnouncement(words)
			timer.current = setTimeout(() => setAnnouncement(''), GONE_MS)
		}, EMPTY_MS)
	}, [])
	useEffect(() => () => clearTimeout(timer.current), [])
	return [announcement, announce]
}
