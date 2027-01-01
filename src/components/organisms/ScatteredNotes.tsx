import { type CSSProperties, useRef } from 'react'
import { Button } from '@/components/atoms/Button'
import type { NoteColour } from '@/components/atoms/NoteSurface'
import { TaskNote } from '@/components/molecules/TaskNote'
import { leaveBoard } from './leaveBoard'
import { useNotesArriving } from './useNotesArriving'
import { useSteadyButton } from './useSteadyButton'

export interface NoteToPick {
	id: string
	heading: string
	smallPrint: string
}

interface Props {
	/** From the tiny starter to the frog. */
	notes: NoteToPick[]
	/** Such as "2 more due today", when there wasn't room for them all. */
	moreDue: string | null
	/** True when there are others to swap these for. */
	canDealAgain: boolean
	onDealAgain: () => void
	onStart: (id: string, colour: NoteColour) => void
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

/** The tiny starter is yellow and the frog is blue, with a mix in between. */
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
	startsInId,
	hasNudged,
	onNudged,
	fullListHref,
	addWords,
	onAdd,
}: Props) {
	const { dealNumber, arriving, nudgingPlace, landed, nudged, startDeal } = useNotesArriving({
		howMany: notes.length,
		hasNudged,
		onNudged,
	})

	const board = useRef<HTMLUListElement>(null)
	const notThese = useRef<HTMLButtonElement>(null)
	const { minHeight, hold } = useSteadyButton(board, notThese, dealNumber)

	const start = (id: string, place: number) => {
		const leave = leaveBoard(board.current, place)
		onStart(id, colourAt(place, notes.length))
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
				className="-mx-4 flex flex-col gap-5 overflow-x-clip content-start px-board-side pt-3 pb-4 very-small:gap-4 wide:flex-row wide:flex-wrap wide:justify-center wide:gap-7 wide:pt-7"
				onAnimationEnd={landed}
			>
				{notes.map((note, place) => (
					<li
						key={note.id}
						style={{ '--place': place } as CSSProperties}
						className={`flex most-of-the-width max-w-88 very-small:w-11/12 even:self-end wide:w-78 wide:even:relative wide:even:-top-3.5 wide:even:self-auto ${
							arriving ? 'motion-safe:animate-note-deal' : ''
						}`}
					>
						<TaskNote
							heading={note.heading}
							smallPrint={note.smallPrint}
							colour={colourAt(place, notes.length)}
							tilt={TILTS[place % TILTS.length] ?? 0}
							nudging={place === nudgingPlace}
							onNudged={nudged}
							onStart={() => start(note.id, place)}
						/>
					</li>
				))}
			</ul>
			<div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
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
			</div>
			{/* On a line of its own, so that its coming and going never moves the buttons. */}
			{moreDue && (
				<Button asChild look="link" className="self-center">
					<a href={fullListHref}>{moreDue}</a>
				</Button>
			)}
		</section>
	)
}
