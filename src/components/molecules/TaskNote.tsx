import type { AnimationEventHandler } from 'react'
import { type NoteColour, NoteSurface } from '@/components/atoms/NoteSurface'
import { describeMinutes } from '@/core/dates'

interface Props {
	title: string
	minutes: number
	/** One short, kind line. */
	reason: string
	colour: NoteColour
	/** In degrees. */
	tilt: number
	/** Gives one small nudge, once the notes have landed. */
	nudging?: boolean
	onNudged?: AnimationEventHandler
	onStart: () => void
}

/** A name longer than this is written smaller, to fit on its note. */
const LONG_TITLE = 32

const startWithCapital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/** One thing to do: its name, its minutes and why it's here. Tapping it starts it. */
export function TaskNote({
	title,
	minutes,
	reason,
	colour,
	tilt,
	nudging = false,
	onNudged,
	onStart,
}: Props) {
	const titleSize = title.length > LONG_TITLE ? 'text-note-title-long' : 'text-note-title'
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
				className={`line-clamp-4 font-bold tracking-tight wrap-anywhere ${titleSize}`}
				data-testid="note-title"
			>
				{title}
			</span>
			<span className="text-pretty wrap-anywhere very-small:text-sm very-small:leading-snug">
				{startWithCapital(describeMinutes(minutes))}. {reason}
			</span>
		</NoteSurface>
	)
}
