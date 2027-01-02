import { copyInPlace, layerOf } from './leaveBoard'

/** More than this moving at once is only a blur. */
const MOST_MOVING = 8

/**
 * When one screen gives way to the next, its parts fly up and away. These are copies on top of the
 * page: the next screen is already there and can be used while they go.
 *
 * Call it before the screen changes, and what it returns once it has.
 */
export function leaveScreen(screen: HTMLElement | null) {
	const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
	const parts = calm
		? []
		: [...(screen?.querySelectorAll<HTMLElement>('[data-part]') ?? [])]
				// With huge text, the group of buttons has no box of its own to copy.
				.filter((part) => part.getClientRects().length > 0)
	const copies = parts.slice(0, MOST_MOVING).map((part) => {
		const copy = copyInPlace(part)
		// A copy of a box starts out empty.
		const boxes = copy.querySelectorAll('textarea')
		part.querySelectorAll('textarea').forEach((box, i) => {
			if (boxes[i]) boxes[i].value = box.value
		})
		// Two things on a page can't go by the same id.
		for (const named of [copy, ...copy.querySelectorAll('[id]')]) named.removeAttribute('id')
		return copy
	})
	return () => {
		if (!copies.length) return
		const layer = layerOf(copies)
		const moves = copies.map((copy, i) =>
			copy.animate(
				{ opacity: 0, transform: `translateY(-30px) rotate(${i % 2 ? 2 : -2}deg)` },
				{ duration: 170, delay: i * 18, easing: 'ease-in', fill: 'forwards' },
			),
		)
		void Promise.allSettled(moves.map((move) => move.finished)).then(() => layer.remove())
	}
}
