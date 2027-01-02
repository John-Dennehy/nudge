import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps, CSSProperties } from 'react'

const noteLook = cva(
	[
		'flex min-h-note min-w-0 flex-1 flex-col justify-between gap-3 border-3 px-note-side py-4 text-start very-small:gap-1.5 very-small:py-3 wide:min-h-note-wide',
		'rotate-(--note-tilt) shadow-note hover:shadow-note-lifted active:shadow-note-pressed',
		'springy motion-safe:hover:scale-103 motion-safe:active:scale-97',
		'disabled:pointer-events-none disabled:opacity-50',
	],
	{
		variants: {
			colour: {
				yellow: 'border-transparent bg-yellow text-near-black',
				blue: 'border-transparent bg-blue text-white',
				black: 'border-near-black bg-near-black text-white dark:border-white',
				white: 'border-near-black bg-white text-near-black',
			},
			/** Picked up, and following a finger or the mouse. */
			isHeld: { true: 'shadow-note-held! motion-safe:scale-106!', false: '' },
		},
		defaultVariants: { colour: 'yellow', isHeld: false },
	},
)

export type NoteColour = NonNullable<VariantProps<typeof noteLook>['colour']>

interface Props extends ComponentProps<'button'> {
	colour?: NoteColour
	/** In degrees. */
	tilt?: number
	isHeld?: boolean
	/** Gives the look to the one element inside instead, for a note that isn't a button. */
	asChild?: boolean
}

/** A tilted paper note that can be tapped. */
export function NoteSurface({
	colour,
	tilt = 0,
	isHeld,
	asChild = false,
	className,
	style,
	...rest
}: Props) {
	const look = {
		className: noteLook({ colour, isHeld, className }),
		style: { '--note-tilt': `${tilt}deg`, ...style } as CSSProperties,
	}
	if (asChild) return <Slot {...look} {...rest} />
	return <button type="button" {...look} {...rest} />
}
