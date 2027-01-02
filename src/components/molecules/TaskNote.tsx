import type { AnimationEventHandler, KeyboardEventHandler } from 'react'
import { type NoteColour, NoteSurface } from '@/components/atoms/NoteSurface'

interface Props {
	/** What it's about, in big letters. */
	heading: string
	/** How long it takes, and the way in or why it's here. */
	smallPrint: string
	colour: NoteColour
	/** In degrees. */
	tilt: number
	/** Gives one small nudge, once the notes have landed. */
	nudging?: boolean
	onNudged?: AnimationEventHandler
	isHeld?: boolean
	/** For moving it with the arrow keys. */
	onKeyDown?: KeyboardEventHandler
	onStart: () => void
}

/** A heading longer than this is written smaller, to fit on its note. */
const LONG_HEADING = 32

export const NoteHeading = ({ children: heading }: { children: string }) => (
	<span
		className={`font-bold tracking-tight wrap-anywhere ${heading.length > LONG_HEADING ? 'text-note-title-long' : 'text-note-title'}`}
		data-testid="note-heading"
		data-grows
	>
		{heading}
	</span>
)

/** One thing to do. Tapping it starts it. The note grows to fit its words: none are ever cut off. */
export function TaskNote({
	heading,
	smallPrint,
	colour,
	tilt,
	nudging = false,
	onNudged,
	isHeld,
	onKeyDown,
	onStart,
}: Props) {
	return (
		<NoteSurface
			colour={colour}
			tilt={tilt}
			isHeld={isHeld}
			className={`can-be-held ${nudging ? 'motion-safe:animate-note-nudge' : ''}`}
			aria-keyshortcuts={onKeyDown && 'ArrowUp ArrowDown'}
			onKeyDown={onKeyDown}
			onAnimationEnd={onNudged}
			onClick={onStart}
		>
			<span className="sr-only">Start: </span>
			<NoteHeading>{heading}</NoteHeading>
			<span className="text-pretty wrap-anywhere very-small:text-sm very-small:leading-snug">
				{smallPrint}
			</span>
		</NoteSurface>
	)
}
