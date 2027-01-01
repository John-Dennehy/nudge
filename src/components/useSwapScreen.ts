import type { RefObject } from 'react'
import { flushSync } from 'react-dom'
import { leaveScreen } from './organisms/leaveScreen'
import { NEW_THOUGHT_ID } from './organisms/TipOut'

/** Swaps what's on the page for something else, and carries on from the top of whatever that is. */
export function useSwapScreen(page: RefObject<HTMLElement | null>) {
	const goToTop = () => {
		const box = document.getElementById(NEW_THOUGHT_ID)
		const heading = page.current?.querySelector<HTMLElement>('h1, h2')
		window.scrollTo(0, 0)
		if (heading && !box) heading.tabIndex = -1
		// With the help panel open above it, the box can start below the end of the screen.
		if (box) box.focus()
		else heading?.focus({ preventScroll: true })
	}
	return {
		goToTop,
		swapScreen: (change: () => void) => {
			const leave = leaveScreen(page.current)
			flushSync(change)
			goToTop()
			leave()
		},
	}
}
