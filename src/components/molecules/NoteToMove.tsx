import type { KeyboardEventHandler } from 'react'
import { Button } from '@/components/atoms/Button'
import { type NoteColour, NoteSurface } from '@/components/atoms/NoteSurface'
import { NoteHeading } from './TaskNote'

interface Props {
	heading: string
	colour: NoteColour
	/** In degrees. */
	tilt: number
	isHeld: boolean
	isFirst: boolean
	isLast: boolean
	onSooner: (isByHand: boolean) => void
	onLater: (isByHand: boolean) => void
	/** The arrow keys do the same, from either button. */
	onKeyDown: KeyboardEventHandler
}

/** Points up where the notes are in a column, and to the left where they're in a row. */
const Arrow = ({ way }: { way: 'sooner' | 'later' }) => (
	<svg
		viewBox="0 0 24 24"
		aria-hidden="true"
		className={`size-6 wide:-rotate-90 ${way === 'later' ? 'rotate-180 wide:rotate-90' : ''}`}
	>
		<path
			d="M12 20V4M5 11l7-7 7 7"
			fill="none"
			stroke="currentColor"
			strokeWidth="3.5"
			strokeLinecap="square"
		/>
	</svg>
)

const KEYS = 'ArrowUp ArrowLeft ArrowDown ArrowRight'

/** With huge text on a small phone they get narrower, so that both always fit on the note. */
const ARROW = 'min-w-12 shrink basis-17 px-3 aria-disabled:opacity-40'

/**
 * A note while the order is being changed: single taps move it, for anyone who can't drag. At an end
 * of the row its arrow stays a button that can be pressed, or the keyboard would lose its place.
 */
export function NoteToMove(props: Props) {
	const { heading, colour, tilt, isHeld, isFirst, isLast, onSooner, onLater, onKeyDown } = props
	return (
		<NoteSurface asChild colour={colour} tilt={tilt} isHeld={isHeld} className="can-be-held">
			{/* biome-ignore lint/a11y/noStaticElementInteractions: the keys come from the buttons inside */}
			<div onKeyDown={onKeyDown}>
				<NoteHeading>{heading}</NoteHeading>
				<div className="flex gap-3">
					<Button
						look="quiet"
						aria-label={`Move earlier: ${heading}`}
						aria-keyshortcuts={KEYS}
						aria-disabled={isFirst}
						className={ARROW}
						onClick={(event) => onSooner(event.detail > 0)}
					>
						<Arrow way="sooner" />
					</Button>
					<Button
						look="quiet"
						aria-label={`Move later: ${heading}`}
						aria-keyshortcuts={KEYS}
						aria-disabled={isLast}
						className={ARROW}
						onClick={(event) => onLater(event.detail > 0)}
					>
						<Arrow way="later" />
					</Button>
				</div>
			</div>
		</NoteSurface>
	)
}
