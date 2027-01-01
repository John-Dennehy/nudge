import type { AnimationEventHandler } from 'react'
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
	onStart: () => void
}

/** A heading longer than this is written smaller, to fit on its note. */
const LONG_HEADING = 32

/** One thing to do. Tapping it starts it. The note grows to fit its words: none are ever cut off. */
export function TaskNote({
	heading,
	smallPrint,
	colour,
	tilt,
	nudging = false,
	onNudged,
	onStart,
}: Props) {
	const headingSize = heading.length > LONG_HEADING ? 'text-note-title-long' : 'text-note-title'
	return (
		<NoteSurface
			colour={colour}
			tilt={tilt}
			className={nudging ? 'motion-safe:animate-note-nudge' : undefined}
			onAnimationEnd={onNudged}
			onClick={onStart}
		>
			<span className="sr-only">Start: </span>
			<span
				className={`font-bold tracking-tight wrap-anywhere ${headingSize}`}
				data-testid="note-heading"
				data-grows
			>
				{heading}
			</span>
			<span className="text-pretty wrap-anywhere very-small:text-sm very-small:leading-snug">
				{smallPrint}
			</span>
		</NoteSurface>
	)
}
