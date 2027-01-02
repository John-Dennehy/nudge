import { type CSSProperties, type KeyboardEvent, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/atoms/Button'
import type { NoteColour } from '@/components/atoms/NoteSurface'
import { NoteToMove } from '@/components/molecules/NoteToMove'
import { TaskNote } from '@/components/molecules/TaskNote'
import { leaveBoard } from './leaveBoard'
import { sideOf } from './noteSlots'
import { slideNotes } from './slideNotes'
import { useDraggingNotes } from './useDraggingNotes'
import { useNotesArriving } from './useNotesArriving'
import { useSteadyButton } from './useSteadyButton'

export interface NoteToPick {
	id: string
	heading: string
	smallPrint: string
	/** Its place before any were moved, from the tiny starter to the frog. */
	dealtPlace: number
}

interface Props {
	/** In the order to show them. */
	notes: NoteToPick[]
	/** Such as "2 more due today", when there wasn't room for them all. */
	moreDue: string | null
	/** True when there are others to swap these for. */
	canDealAgain: boolean
	onDealAgain: () => void
	onStart: (id: string, colour: NoteColour) => void
	/** They've put it in another place, counting from 0. */
	onMove: (id: string, to: number) => void
	/** They tried to move it further than it goes. */
	onAtTheEnd: (id: string, end: 'first' | 'last') => void
	/** The heading a picked note's words move to, once it has started. */
	startsInId: string
	/** True once a note has given its one small nudge. */
	hasNudged: boolean
	onNudged: () => void
	fullListHref: string
	/** Such as "Add something". */
	addWords: string
	onAdd: () => void
}

/** In degrees, by place. Small enough that neighbours never touch. */
const TILTS = [-3, 2, -1.5, 1.5, -2]
const COLOURS_BETWEEN: NoteColour[] = ['black', 'white', 'yellow']

/** A second tap this soon was meant for the note that has just moved away, not the one now there. */
const SECOND_TAP_MS = 500

const STEPS: Record<string, number> = { ArrowUp: -1, ArrowLeft: -1, ArrowDown: 1, ArrowRight: 1 }

/** The tiny starter is yellow and the frog is blue, with a mix in between. Moved, it keeps its colour. */
function colourAt(place: number, howMany: number): NoteColour {
	if (place === 0) return 'yellow'
	if (place === howMany - 1) return 'blue'
	return COLOURS_BETWEEN[(place - 1) % COLOURS_BETWEEN.length] ?? 'yellow'
}

/** A few scattered notes to pick from, with ways to see others, see everything or add something. */
export function ScatteredNotes({
	notes,
	moreDue,
	canDealAgain,
	onDealAgain,
	onStart,
	onMove,
	onAtTheEnd,
	startsInId,
	hasNudged,
	onNudged,
	fullListHref,
	addWords,
	onAdd,
}: Props) {
	const { dealNumber, arriving, nudgingPlace, landed, nudged, startDeal, stop } = useNotesArriving({
		howMany: notes.length,
		hasNudged,
		onNudged,
	})

	const board = useRef<HTMLUListElement>(null)
	const notThese = useRef<HTMLButtonElement>(null)
	const { minHeight, hold } = useSteadyButton(board, notThese, dealNumber)

	const [isChangingOrder, setChangingOrder] = useState(false)
	const changeOrder = useRef<HTMLButtonElement>(null)
	const lastTap = useRef({ id: '', at: 0, arrow: null as Element | null })
	const { heldId, order } = useDraggingNotes({
		...{ board, boardNumber: dealNumber, onPickUp: stop, onMove },
		ids: notes.map(({ id }) => id),
	})

	/** One place up or down. The keyboard stays on whatever moved it. */
	const moveBy = (id: string, step: number) => {
		const to = notes.findIndex((note) => note.id === id) + step
		if (to < 0 || to >= notes.length) return onAtTheEnd(id, to < 0 ? 'first' : 'last')
		const list = board.current
		const focused = document.activeElement as HTMLElement | null
		if (!list || heldId) return
		flushSync(stop)
		slideNotes(list, () => {
			flushSync(() => onMove(id, to))
			if (!list.contains(focused)) return
			// Moving something on the page takes the keyboard off it.
			focused?.focus({ preventScroll: true })
			focused?.closest('li')?.scrollIntoView?.({ block: 'nearest' })
		})
	}
	const moveByKey = (id: string) => (event: KeyboardEvent) => {
		const step = STEPS[event.key]
		if (!step || event.altKey || event.ctrlKey || event.metaKey || event.shiftKey) return
		event.preventDefault()
		moveBy(id, step)
	}
	const moveByTap = (id: string, step: number, isByHand: boolean) => {
		const now = performance.now()
		const { id: lastId, at, arrow } = lastTap.current
		if (isByHand && lastId !== id && now - at < SECOND_TAP_MS) {
			// The tap has taken the keyboard with it, so that goes back too.
			if (arrow instanceof HTMLElement) arrow.focus({ preventScroll: true })
			return
		}
		lastTap.current = { id, at: now, arrow: document.activeElement }
		moveBy(id, step)
	}
	const startChangingOrder = () => {
		flushSync(() => {
			stop()
			setChangingOrder(true)
		})
		board.current?.querySelector<HTMLElement>('button:not([aria-disabled=true])')?.focus()
	}
	const finishChangingOrder = () => {
		flushSync(() => setChangingOrder(false))
		changeOrder.current?.focus()
	}

	const start = (id: string, place: number) => {
		const leave = leaveBoard(board.current, place)
		onStart(id, colourAt(notes[place]?.dealtPlace ?? place, notes.length))
		leave(document.getElementById(startsInId))
	}
	const dealAgain = () => {
		hold()
		startDeal()
		onDealAgain()
	}

	return (
		<section aria-labelledby="pick" data-wide className="flex flex-col gap-3 very-small:gap-1">
			<h1 id="pick" className="text-headline font-bold text-balance">
				{notes.length === 1 ? 'Fancy this one?' : 'Fancy one of these?'}
			</h1>
			{/* The space at the sides leaves room for tilted corners, and for a note swinging in. */}
			<ul
				key={dealNumber}
				ref={board}
				style={{ minHeight }}
				aria-label="Suggestions"
				data-tilts
				className="-mx-4 flex flex-col gap-4 content-start px-board-side pt-2 pb-1 wide:flex-row wide:flex-wrap wide:justify-center wide:gap-7 wide:pt-7 wide:pb-4"
				onAnimationEnd={landed}
			>
				{notes.map((note, at) => {
					// While one is in hand only the look changes, as moving the real ones would let go of it. The
					// real order follows as it's dropped, so reading order never differs from what's seen.
					const place = order.indexOf(note.id)
					const colour = colourAt(note.dealtPlace, notes.length)
					const tilt = TILTS[place % TILTS.length] ?? 0
					const isHeld = note.id === heldId
					return (
						<li
							key={note.id}
							data-note={note.id}
							data-side={sideOf(place)}
							style={{ '--place': place, order: heldId ? place : undefined } as CSSProperties}
							className={`flex most-of-the-width max-w-88 very-small:w-11/12 data-[side=far]:self-end wide:w-note-across wide:data-[side=far]:relative wide:data-[side=far]:-top-3.5 wide:data-[side=far]:self-auto ${
								arriving ? 'motion-safe:animate-note-deal' : ''
							} ${notes.length > 1 ? (isHeld ? 'z-5 cursor-grabbing *:cursor-grabbing' : '*:cursor-grab') : ''}`}
						>
							{isChangingOrder && notes.length > 1 ? (
								<NoteToMove
									{...{ heading: note.heading, colour, tilt, isHeld }}
									onKeyDown={moveByKey(note.id)}
									isFirst={at === 0}
									isLast={at === notes.length - 1}
									onSooner={(isByHand) => moveByTap(note.id, -1, isByHand)}
									onLater={(isByHand) => moveByTap(note.id, 1, isByHand)}
								/>
							) : (
								<TaskNote
									{...{ heading: note.heading, smallPrint: note.smallPrint, colour, tilt, isHeld }}
									nudging={place === nudgingPlace}
									onNudged={nudged}
									onStart={() => start(note.id, at)}
								/>
							)}
						</li>
					)
				})}
			</ul>
			{isChangingOrder && notes.length > 1 ? (
				<div className="flex flex-col items-center gap-2 text-center">
					<p className="text-balance">
						<span className="pointer-fine:hidden">Tap the arrows. Or hold a note and drag it.</span>
						{/* A mouse means there's most likely a keyboard too. */}
						<span className="hidden pointer-fine:inline">
							Use the arrows here or on your keyboard. Or drag a note.
						</span>
					</p>
					<Button look="quiet" onClick={finishChangingOrder}>
						That’ll do
					</Button>
				</div>
			) : (
				// On a phone, two and two, so that the last is never left on a line by itself.
				<div className="mx-auto flex max-w-80 flex-wrap items-center justify-center gap-x-4 wide:max-w-none wide:gap-y-1">
					{canDealAgain && (
						<Button ref={notThese} look="quiet" onClick={dealAgain}>
							Not these
						</Button>
					)}
					<Button asChild look="link">
						<a href={fullListHref}>Full list</a>
					</Button>
					<Button look="link" onClick={onAdd}>
						{addWords}
					</Button>
					{notes.length > 1 && (
						<Button ref={changeOrder} look="link" onClick={startChangingOrder}>
							Change the order
						</Button>
					)}
				</div>
			)}
			{/* On a line of its own, so that its coming and going never moves the buttons. */}
			{moreDue && (
				<Button asChild look="link" className="self-center">
					<a href={fullListHref}>{moreDue}</a>
				</Button>
			)}
		</section>
	)
}
