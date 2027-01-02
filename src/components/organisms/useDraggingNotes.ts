import { type RefObject, useEffect, useLayoutEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { nearestSlot, type Slot, slotOf, slotsFor } from './noteSlots'
import { slideNotes, stopSliding } from './slideNotes'

/**
 * Moving a note by hand (ADR 15). A mouse picks one up by moving it. A finger has to rest on it for
 * a moment first, as a finger that moves straight away is scrolling the page. Until a note has been
 * picked up and moved, letting go is an ordinary tap, which the browser turns into a click.
 */

/** Less than this is a wobble. */
const WOBBLE_PX = 8
/** Long enough that a flick to scroll is over the note and gone, and short enough to feel quick. */
const HOLD_MS = 250
/** The click that ends a drag comes straight after it. */
const CLICK_COMES_MS = 80

/** This near the top or bottom of the screen, the page scrolls along. */
const EDGE_PX = 72
const SCROLL_PX_PER_MS = 0.9

interface Grip {
	id: string
	note: HTMLElement
	pointerId: number
	isTouch: boolean
	/** `over` is once it's been let go of or dropped, while the finger is still down. */
	stage: 'pressed' | 'held' | 'over'
	hasMoved: boolean
	/** Where the pointer went down, and where it is, both on the page rather than the screen. */
	from: { x: number; y: number }
	at: { clientX: number; clientY: number }
	/** Where the note was when it was picked up, and everywhere it could go. */
	home: Slot
	slots: Slot[]
	holdTimer?: ReturnType<typeof setTimeout>
	frame?: number
}

interface Options {
	board: RefObject<HTMLUListElement | null>
	/** Changes when there's a new board. */
	boardNumber: number
	ids: readonly string[]
	/** Just before one is picked up. */
	onPickUp: () => void
	onMove: (id: string, to: number) => void
}

const moved = (ids: readonly string[], id: string, to: number) => {
	const others = ids.filter((each) => each !== id)
	return [...others.slice(0, to), id, ...others.slice(to)]
}

export function useDraggingNotes({ board, boardNumber, ids, onPickUp, onMove }: Options) {
	/** The one in hand, and how the board would be if it were let go of now. */
	const [holding, setHolding] = useState<{ id: string; order: string[] } | null>(null)
	const grip = useRef<Grip | null>(null)
	const latest = useRef({ ids, onPickUp, onMove })
	latest.current = { ids, onPickUp, onMove }
	const fitAgain = useRef(() => {})

	// biome-ignore lint/correctness/useExhaustiveDependencies: the board is another element after each deal
	useEffect(() => {
		const list = board.current
		if (!list) return
		let isClickSwallowed = false
		let clickTimer: ReturnType<typeof setTimeout>
		const noteFor = (id: string) =>
			list.querySelector<HTMLElement>(`[data-note="${CSS.escape(id)}"]`)
		const measure = (held: Grip) => {
			const others = latest.current.ids
				.filter((id) => id !== held.id)
				.flatMap((id) => noteFor(id) ?? [])
			held.slots = slotsFor(held.note, others)
		}
		const whereHeld = ({ home, from, at }: Grip): Slot => ({
			left: home.left + at.clientX + window.scrollX - from.x,
			top: home.top + at.clientY + window.scrollY - from.y,
		})
		/** Puts the note under the finger, wherever its own place on the board is by now. */
		const follow = (held: Grip) => {
			const where = whereHeld(held)
			const slot = slotOf(held.note)
			held.note.style.translate = `${where.left - slot.left}px ${where.top - slot.top}px`
		}
		const makeRoom = (held: Grip) => {
			follow(held)
			const order = moved(latest.current.ids, held.id, nearestSlot(held.slots, whereHeld(held)))
			if (order.indexOf(held.id) === Number(held.note.style.order)) return
			const makeWay = () => flushSync(() => setHolding({ id: held.id, order }))
			slideNotes(list, makeWay, { except: held.note })
			follow(held)
		}

		const pickUp = (held: Grip) => {
			clearTimeout(held.holdTimer)
			flushSync(latest.current.onPickUp)
			// It may still have been sliding from the last time, and is picked up from where it's seen.
			const seen = held.note.getBoundingClientRect()
			stopSliding(held.note)
			const there = held.note.getBoundingClientRect()
			const slot = slotOf(held.note)
			held.home = { left: slot.left + seen.x - there.x, top: slot.top + seen.y - there.y }
			held.stage = 'held'
			measure(held)
			// A finger keeps hold by itself. A mouse could leave the window.
			if (!held.isTouch) held.note.setPointerCapture(held.pointerId)
			else navigator.vibrate?.(8)
			flushSync(() => setHolding({ id: held.id, order: [...latest.current.ids] }))
			follow(held)
			held.frame = requestAnimationFrame((time) => scrollAlong(held, time))
		}

		const scrollAlong = (held: Grip, last: number) => {
			held.frame = requestAnimationFrame((time) => {
				const { clientY } = held.at
				const edges = list.getBoundingClientRect()
				const above = Math.min(EDGE_PX, EDGE_PX - clientY)
				const below = Math.min(EDGE_PX, clientY - (window.innerHeight - EDGE_PX))
				// Only as far as the notes go: there's nowhere to drop one beyond them.
				const pull =
					above > 0 && edges.top < 0
						? -above
						: below > 0 && edges.bottom > window.innerHeight
							? below
							: 0
				if (pull && held.hasMoved) {
					window.scrollBy(0, (pull / EDGE_PX) * SCROLL_PX_PER_MS * Math.min(time - last, 50))
					makeRoom(held)
				}
				scrollAlong(held, time)
			})
		}

		/** Ends it, with the note in its new place or back where it came from. */
		const letGo = (held: Grip, isDropped: boolean) => {
			clearTimeout(held.holdTimer)
			if (held.frame !== undefined) cancelAnimationFrame(held.frame)
			const wasHeld = held.stage === 'held'
			held.stage = 'over'
			if (!wasHeld) return
			if (held.hasMoved || !isDropped) isClickSwallowed = true
			const to = nearestSlot(held.slots, whereHeld(held))
			const isMoved = isDropped && held.hasMoved && latest.current.ids.indexOf(held.id) !== to
			const settle = () => {
				held.note.style.translate = ''
				flushSync(() => {
					setHolding(null)
					if (isMoved) latest.current.onMove(held.id, to)
				})
			}
			slideNotes(list, settle, { onTop: held.note })
		}
		const forget = () => {
			grip.current = null
			clearTimeout(clickTimer)
			clickTimer = setTimeout(() => {
				isClickSwallowed = false
			}, CLICK_COMES_MS)
		}
		const cancel = () => {
			if (grip.current) letGo(grip.current, false)
		}

		fitAgain.current = () => {
			const held = grip.current
			if (held?.stage !== 'held') return
			// It was done or taken off somewhere else.
			if (!latest.current.ids.includes(held.id)) return cancel()
			measure(held)
			follow(held)
		}

		const down = (event: PointerEvent) => {
			// A second finger is a pinch, or a slip of the hand.
			if (grip.current) return cancel()
			const note = (event.target as Element).closest<HTMLElement>('[data-note]')
			const isMain = event.isPrimary && event.button === 0 && !event.ctrlKey
			if (!note || !list.contains(note) || !isMain || latest.current.ids.length < 2) return
			clearTimeout(clickTimer)
			isClickSwallowed = false
			const isTouch = event.pointerType !== 'mouse'
			const held: Grip = {
				...{ id: note.dataset.note ?? '', note, pointerId: event.pointerId, isTouch },
				...{ stage: 'pressed', hasMoved: false, slots: [] },
				from: { x: event.pageX, y: event.pageY },
				at: event,
				home: slotOf(note),
			}
			if (isTouch) held.holdTimer = setTimeout(() => pickUp(held), HOLD_MS)
			grip.current = held
		}
		const move = (event: PointerEvent) => {
			const held = grip.current
			if (held?.pointerId !== event.pointerId || held.stage === 'over') return
			held.at = event
			const { x, y } = held.from
			const isFar = Math.hypot(event.pageX - x, event.pageY - y) > WOBBLE_PX
			if (held.stage === 'pressed') {
				if (!isFar) return
				// A finger on the move is scrolling, so it's left to the browser.
				if (held.isTouch) return letGo(held, false)
				pickUp(held)
			}
			held.hasMoved ||= isFar
			if (held.hasMoved) makeRoom(held)
			else follow(held)
		}
		const up = (event: PointerEvent) => {
			const held = grip.current
			if (held?.pointerId !== event.pointerId) return
			if (held.stage !== 'over') letGo(held, event.type === 'pointerup')
			forget()
		}
		const keyDown = (event: KeyboardEvent) => {
			if (event.key !== 'Escape' || grip.current?.stage !== 'held') return
			event.preventDefault()
			cancel()
		}
		/** Once it's in hand, moving it mustn't scroll the page as well. */
		const touchMove = (event: TouchEvent) => {
			if (grip.current?.stage === 'held' && event.cancelable) event.preventDefault()
		}
		const click = (event: MouseEvent) => {
			// A click from the keyboard or a screen reader has no count, and is never the end of a drag.
			if (!isClickSwallowed || event.detail === 0) return
			event.preventDefault()
			event.stopPropagation()
		}
		const contextMenu = (event: Event) => {
			if (grip.current?.isTouch) event.preventDefault()
		}
		const hidden = () => document.hidden && cancel()
		/** Turned on its side, say. A phone's address bar coming and going only changes the height. */
		let width = window.innerWidth
		const resized = () => {
			if (window.innerWidth !== width) cancel()
			width = window.innerWidth
		}

		const listening = new AbortController()
		const { signal } = listening
		window.addEventListener('pointerdown', down, { signal })
		window.addEventListener('pointermove', move, { signal })
		window.addEventListener('pointerup', up, { signal })
		window.addEventListener('pointercancel', up, { signal })
		window.addEventListener('keydown', keyDown, { signal, capture: true })
		window.addEventListener('blur', cancel, { signal })
		window.addEventListener('resize', resized, { signal })
		document.addEventListener('visibilitychange', hidden, { signal })
		// Here from the start, as a browser only asks about a touch that something was listening to.
		list.addEventListener('touchmove', touchMove, { signal, passive: false })
		list.addEventListener('click', click, { signal, capture: true })
		list.addEventListener('contextmenu', contextMenu, { signal })
		return () => {
			listening.abort()
			const held = grip.current
			grip.current = null
			clearTimeout(clickTimer)
			clearTimeout(held?.holdTimer)
			if (held?.frame !== undefined) cancelAnimationFrame(held.frame)
			setHolding(null)
		}
	}, [board, boardNumber])

	// Another device changed what's on the board while one was in hand.
	const all = ids.join()
	// biome-ignore lint/correctness/useExhaustiveDependencies: only when the notes change
	useLayoutEffect(() => fitAgain.current(), [all])

	const isThere = holding !== null && ids.includes(holding.id)
	return {
		heldId: isThere ? holding.id : null,
		/** The notes as they'd be if it were let go of now. */
		order: isThere
			? [
					...holding.order.filter((id) => ids.includes(id)),
					...ids.filter((id) => !holding.order.includes(id)),
				]
			: ids,
	}
}
