const OTHERS_LEAVE: KeyframeAnimationOptions = {
	duration: 300,
	easing: 'ease-in',
	fill: 'forwards',
}
const PICKED_GROWS: KeyframeAnimationOptions = {
	duration: 480,
	easing: 'cubic-bezier(0.2, 0.9, 0.2, 1)',
	fill: 'forwards',
}
/** Once the colour has filled the screen, what's under it shows through. */
const REVEAL: KeyframeAnimationOptions = { duration: 180, delay: 360, fill: 'forwards' }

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
 * When a note is picked, the others are thrown aside and it grows until it's the whole screen. Its
 * colour grows by itself, so that the words are never stretched: they move to where they'll be.
 * These are copies on top of the page: the next screen is already there and can be used while they go.
 *
 * Call it before the notes go, and what it returns once the next screen is there.
 */
export function leaveBoard(board: HTMLElement | null, picked: number) {
	const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches
	const notes = [...(board?.querySelectorAll<HTMLElement>('li > button') ?? [])]
	const copies = calm ? [] : notes.map(copyInPlace)
	const words = copies.length ? notes[picked]?.querySelector<HTMLElement>('[data-grows]') : null
	const heading = words ? alone(words) : null
	const paper = document.createElement('div')
	paper.className = 'absolute inset-0'
	paper.style.background = getComputedStyle(document.body).backgroundColor

	return (growInto: HTMLElement | null) => {
		if (!copies.length || board?.isConnected) return
		const layer = layerOf([paper, ...copies, ...(heading ? [heading] : [])])

		const moves = copies.map((copy, place) => {
			if (place === picked) return fillScreen(copy)
			const side = place % 2 ? 1 : -1
			const aside = `translate(${side * 120}vw, ${place * 40}px) rotate(${side * 40}deg)`
			return copy.animate({ transform: aside }, OTHERS_LEAVE)
		})
		if (heading && growInto) moves.push(moveOnto(heading, growInto))
		moves.push(layer.animate({ opacity: 0 }, REVEAL))
		void Promise.allSettled(moves.map((move) => move.finished)).then(() => layer.remove())
	}
}

/** Just these words, where they are, without the note they're on. */
function alone(words: HTMLElement): HTMLElement {
	const { color, font, letterSpacing } = getComputedStyle(words)
	const copy = copyInPlace(words)
	Object.assign(copy.style, { color, font, letterSpacing, zIndex: '2', transformOrigin: '0 0' })
	return copy
}

/** Without its words or its shadow, which would be stretched. */
function fillScreen(note: HTMLElement) {
	note.replaceChildren()
	Object.assign(note.style, { zIndex: '1', boxShadow: 'none', minHeight: '0' })
	const { offsetLeft: x, offsetTop: y, offsetWidth: width, offsetHeight: height } = note
	const { innerWidth, innerHeight } = window
	const toMiddle = `translate(${innerWidth / 2 - x - width / 2}px, ${innerHeight / 2 - y - height / 2}px)`
	const toEdges = `scale(${innerWidth / width}, ${innerHeight / height})`
	return note.animate({ transform: `${toMiddle} ${toEdges}`, rotate: '0deg' }, PICKED_GROWS)
}

function moveOnto(words: HTMLElement, heading: HTMLElement) {
	const from = words.getBoundingClientRect()
	const to = heading.getBoundingClientRect()
	const size = (of: HTMLElement) => Number.parseFloat(getComputedStyle(of).fontSize)
	const scale = size(heading) / size(words)
	const there = `translate(${to.x - from.x}px, ${to.y - from.y}px) scale(${scale})`
	return words.animate({ transform: there }, PICKED_GROWS)
}
