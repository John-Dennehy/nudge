/** Names these movements, so that they can be told from the deal and from a press. */
const SLIDE = 'note-slide'
const SLIDE_MS = 450

export const isCalm = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches

const notesOn = (board: HTMLElement) => [...board.children] as HTMLElement[]

/** Stops any slide where the note will end up, so that it can be measured or picked up. */
export function stopSliding(note: HTMLElement) {
	for (const movement of note.getAnimations?.() ?? []) if (movement.id === SLIDE) movement.cancel()
}

interface Options {
	/** One that's following a finger, so it goes where that goes instead. */
	except?: HTMLElement
	/** One that stays on top of the others until it has settled. */
	onTop?: HTMLElement
}

/**
 * Makes a change that puts notes in other places, and has each one slide from where it was, even if
 * it was still on its way somewhere. With reduced motion they're simply there.
 */
export function slideNotes(
	board: HTMLElement,
	change: () => void,
	{ except, onTop }: Options = {},
) {
	const was = new Map(notesOn(board).map((note) => [note, note.getBoundingClientRect()]))
	const scrolledTo = window.scrollY
	change()
	for (const note of was.keys()) stopSliding(note)
	if (isCalm()) return
	const scrolled = window.scrollY - scrolledTo
	const easing = getComputedStyle(document.documentElement).getPropertyValue('--ease-spring')
	const moves = notesOn(board).flatMap((note) => {
		const before = was.get(note)
		if (!before || note === except) return []
		const now = note.getBoundingClientRect()
		const [across, down] = [before.x - now.x, before.y - scrolled - now.y]
		return Math.hypot(across, down) < 1 ? [] : [{ note, from: `${across}px ${down}px` }]
	})
	for (const { note, from } of moves) {
		const zIndex = note === onTop ? 5 : 'auto'
		note.animate(
			[
				{ translate: from, zIndex },
				{ translate: '0px 0px', zIndex },
			],
			{ id: SLIDE, duration: SLIDE_MS, easing: easing.trim() || 'ease-out' },
		)
	}
}
