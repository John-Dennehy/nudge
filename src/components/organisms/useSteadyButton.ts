import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'

/** To the fraction of a pixel, as rounding would add up over several swaps. */
const heightOf = (element: HTMLElement | null) => element?.getBoundingClientRect().height

/**
 * Keeps a button under the finger while what's above it is swapped for something shorter or taller,
 * so that a quick second tap lands. Call `hold` just before the swap.
 */
export function useSteadyButton(
	above: RefObject<HTMLElement | null>,
	button: RefObject<HTMLElement | null>,
	swaps: number,
) {
	const [minHeight, setMinHeight] = useState<number>()
	const wasAt = useRef<number | null>(null)

	// biome-ignore lint/correctness/useExhaustiveDependencies: runs after each swap
	useLayoutEffect(() => {
		const before = wasAt.current
		wasAt.current = null
		const now = button.current?.getBoundingClientRect().top
		if (before === null || now === undefined || now <= before) return
		// Anything shorter keeps its room. For anything taller, the page moves up by the difference.
		// Some browsers only scroll by whole pixels, so the room is made up to one.
		const taller = now - before
		const wholePixels = Math.ceil(taller)
		setMinHeight((heightOf(above.current) ?? 0) + wholePixels - taller)
		window.scrollBy(0, wholePixels)
	}, [swaps])

	// The room kept was measured for the old size.
	useEffect(() => {
		const forget = () => setMinHeight(undefined)
		window.addEventListener('resize', forget)
		return () => window.removeEventListener('resize', forget)
	}, [])

	const hold = () => {
		setMinHeight(heightOf(above.current))
		wasAt.current = button.current?.getBoundingClientRect().top ?? null
	}
	return { minHeight, hold }
}
