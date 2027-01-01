import { cva } from 'class-variance-authority'
import type { ComponentProps, CSSProperties } from 'react'
import type { NoteColour } from './NoteSurface'

const cardLook = cva(
	'rotate-(--card-tilt) border-4 px-note-side py-5 very-small:py-3 motion-safe:animate-note-deal',
	{
		variants: {
			colour: {
				yellow: 'border-transparent bg-yellow text-near-black shadow-note',
				blue: 'border-transparent bg-blue text-white shadow-note',
				black: 'border-near-black bg-near-black text-white shadow-note dark:border-white',
				white: 'border-near-black bg-white text-near-black shadow-note',
			},
			isUnsure: { true: 'border-dashed', false: '' },
		},
	},
)

interface Props extends ComponentProps<'div'> {
	colour: NoteColour
	/** In degrees. */
	tilt: number
	/** A dashed outline, for what Nudge isn't sure of. */
	isUnsure: boolean
}

/** One big tilted card to read, dealt in like the notes. */
export function PaperCard({ colour, tilt, isUnsure, className, style, ...rest }: Props) {
	return (
		<div
			className={cardLook({ colour: isUnsure ? 'white' : colour, isUnsure, className })}
			style={{ '--card-tilt': `${tilt}deg`, '--place': 0, ...style } as CSSProperties}
			{...rest}
		/>
	)
}
