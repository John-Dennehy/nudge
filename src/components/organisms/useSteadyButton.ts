import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'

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
		// Anything shorter keeps its room. For anything taller, the page moves up by the difference.
		if (before !== null && now !== undefined && now > before) window.scrollBy(0, now - before)
	}, [swaps])

	// The room kept was measured for the old size.
	useEffect(() => {
		const forget = () => setMinHeight(undefined)
		window.addEventListener('resize', forget)
		return () => window.removeEventListener('resize', forget)
	}, [])

	const hold = () => {
		setMinHeight(above.current?.offsetHeight)
		wasAt.current = button.current?.getBoundingClientRect().top ?? null
	}
	return { minHeight, hold }
}
