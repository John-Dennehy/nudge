const OTHERS_LEAVE: KeyframeAnimationOptions = {
	duration: 300,
	easing: 'ease-in',
	fill: 'forwards',
}
const PICKED_GROWS: KeyframeAnimationOptions = {
	duration: 500,
	easing: 'cubic-bezier(0.2, 0.9, 0.2, 1)',
	fill: 'forwards',
}

/** A copy of a note, exactly where it is on the screen, that nobody can tap or tab to. */
export function copyInPlace(note: HTMLElement): HTMLElement {
	const box = note.getBoundingClientRect()
	const copy = note.cloneNode(true) as HTMLElement
	Object.assign(copy.style, {
		position: 'absolute',
		width: `${note.offsetWidth}px`,
		height: `${note.offsetHeight}px`,
		left: `${box.x + (box.width - note.offsetWidth) / 2}px`,
		top: `${box.y + (box.height - note.offsetHeight) / 2}px`,
	})
	return copy
}

/** Puts copies on top of the page, where they can't get in anyone's way. */
export function layerOf(copies: HTMLElement[]): HTMLElement {
	const layer = document.createElement('div')
	layer.dataset.leaving = ''
	layer.className = 'pointer-events-none fixed inset-0 z-10 overflow-clip'
	layer.ariaHidden = 'true'
	layer.inert = true
	layer.append(...copies)
	document.body.append(layer)
	return layer
}

/**
 * When a note is picked, the others are thrown aside and it grows into the next screen. These are
 * copies on top of the page: the next screen is already there and can be used while they go.
 *
 * Call it before the notes go, and what it returns once the next screen is there.
 */
export function leaveBoard(board: HTMLElement | null, picked: number) {
	const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
	const notes = [...(board?.querySelectorAll<HTMLElement>('li > button') ?? [])]
	const copies = calm ? [] : notes.map(copyInPlace)

	return (growInto: HTMLElement | null) => {
		if (!copies.length || board?.isConnected) return
		const layer = layerOf(copies)

		const moves = copies.map((copy, place) => {
			if (place === picked) return grow(copy, growInto)
			const side = place % 2 ? 1 : -1
			const aside = `translate(${side * 120}vw, ${place * 40}px) rotate(${side * 40}deg)`
			return copy.animate({ transform: aside }, OTHERS_LEAVE)
		})
		void Promise.allSettled(moves.map((move) => move.finished)).then(() => layer.remove())
	}
}

function grow(copy: HTMLElement, into: HTMLElement | null) {
	copy.style.zIndex = '1'
	const from = copy.getBoundingClientRect()
	const to = into?.getBoundingClientRect() ?? from
	const x = to.x + to.width / 2 - (from.x + from.width / 2)
	const y = to.y + to.height / 2 - (from.y + from.height / 2)
	const scale = `scale(${to.width / copy.offsetWidth}, ${to.height / copy.offsetHeight})`
	return copy.animate(
		[{ opacity: 1 }, { translate: `${x}px ${y}px`, rotate: '0deg', transform: scale, opacity: 0 }],
		PICKED_GROWS,
	)
}
