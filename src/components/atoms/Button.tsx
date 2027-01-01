import { Slot } from '@radix-ui/react-slot'
import { cva, type VariantProps } from 'class-variance-authority'
import type { ComponentProps } from 'react'

/** The looks and their pressed, disabled and focus states are the shared `btn` ones in styles.css. */
const buttonLook = cva('', {
	variants: {
		look: { primary: 'btn-primary', quiet: 'btn-quiet', ghost: 'btn-ghost', link: 'btn-link' },
	},
})

interface Props extends ComponentProps<'button'>, VariantProps<typeof buttonLook> {
	/** Gives the look to the one element inside instead, such as a link. */
	asChild?: boolean
}

export function Button({ look, asChild = false, className, ...rest }: Props) {
	const classes = buttonLook({ look, className })
	if (asChild) return <Slot className={classes} {...rest} />
	return <button type="button" className={classes} {...rest} />
}
