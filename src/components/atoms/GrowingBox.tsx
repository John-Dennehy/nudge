import type { ComponentProps } from 'react'

interface Props extends ComponentProps<'textarea'> {
	value: string
	/** For one answer: Enter sends the form, and pasted line breaks become spaces. */
	isOneAnswer?: boolean
}

/**
 * A box that's always as tall as the words in it, so none are ever hidden. A copy of the words sits
 * behind it and sets the height, as not every browser can size a box by what's typed yet.
 */
export function GrowingBox({
	value,
	isOneAnswer = false,
	className = '',
	onChange,
	onKeyDown,
	...rest
}: Props) {
	const inPlace = `col-start-1 row-start-1 w-full min-w-0 wrap-anywhere whitespace-pre-wrap border-3 border-edge bg-surface ${className}`
	return (
		<span className="grid min-w-0">
			<span aria-hidden className={`invisible ${inPlace}`}>
				{/* The space gives an empty last line its height. */}
				{`${value} `}
			</span>
			<textarea
				rows={1}
				value={value}
				className={`resize-none ${inPlace}`}
				enterKeyHint={isOneAnswer ? 'done' : undefined}
				onChange={(event) => {
					if (isOneAnswer && event.target.value.includes('\n'))
						event.target.value = event.target.value.replace(/\s*\n\s*/g, ' ')
					onChange?.(event)
				}}
				onKeyDown={(event) => {
					onKeyDown?.(event)
					// Enter can also be how someone picks a word in Japanese, say.
					if (!isOneAnswer || event.key !== 'Enter' || event.nativeEvent.isComposing) return
					event.preventDefault()
					event.currentTarget.form?.requestSubmit()
				}}
				{...rest}
			/>
		</span>
	)
}
