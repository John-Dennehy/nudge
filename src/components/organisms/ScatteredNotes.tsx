import type { CSSProperties } from 'react'
import { Button } from '@/components/atoms/Button'
import type { NoteColour } from '@/components/atoms/NoteSurface'
import { TaskNote } from '@/components/molecules/TaskNote'
import { useNotesArriving } from './useNotesArriving'

export interface NoteToPick {
	id: string
	title: string
	minutes: number
	reason: string
}

interface Props {
	/** From the tiny starter to the frog. */
	notes: NoteToPick[]
	/** Such as "2 more due today", when there wasn't room for them all. */
	moreDue: string | null
	/** True when there are others to swap these for. */
	canDealAgain: boolean
	onDealAgain: () => void
	onStart: (id: string) => void
	/** True once a note has given its one small nudge. */
	hasNudged: boolean
	onNudged: () => void
	fullListHref: string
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
	hasNudged,
	onNudged,
	fullListHref,
	onAdd,
}: Props) {
	const { dealNumber, arriving, nudgingPlace, landed, nudged, startDeal } = useNotesArriving({
		howMany: notes.length,
		hasNudged,
		onNudged,
	})

	const dealAgain = () => {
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
				aria-label="Suggestions"
				className="-mx-4 flex flex-col gap-5 overflow-x-clip px-6 pt-3 pb-4 very-small:gap-4 wide:flex-row wide:flex-wrap wide:justify-center wide:gap-7 wide:pt-7"
				onAnimationEnd={landed}
			>
				{notes.map((note, place) => (
					<li
						key={note.id}
						style={{ '--place': place } as CSSProperties}
						className={`flex w-4/5 max-w-88 very-small:w-11/12 even:self-end wide:w-78 wide:even:relative wide:even:-top-3.5 wide:even:self-auto ${
							arriving ? 'motion-safe:animate-note-deal' : ''
						}`}
					>
						<TaskNote
							title={note.title}
							minutes={note.minutes}
							reason={note.reason}
							colour={colourAt(place, notes.length)}
							tilt={TILTS[place % TILTS.length] ?? 0}
							nudging={place === nudgingPlace}
							onNudged={nudged}
							onStart={() => onStart(note.id)}
						/>
					</li>
				))}
			</ul>
			<div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
				{canDealAgain && (
					<Button look="quiet" onClick={dealAgain}>
						Not these
					</Button>
				)}
				<Button asChild look="link">
					<a href={fullListHref}>Full list</a>
				</Button>
				<Button look="link" onClick={onAdd}>
					Add something
				</Button>
				{moreDue && (
					<Button asChild look="link">
						<a href={fullListHref}>{moreDue}</a>
					</Button>
				)}
			</div>
		</section>
	)
}
