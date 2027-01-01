interface Props {
	label: string
	words: string
	/** What Nudge isn't sure of, in words. Empty if there's nothing. */
	doubt: string
}

/** One thing Nudge understood. What it isn't sure of has a dashed outline, and says so. */
export function GuessedPart({ label, words, doubt }: Props) {
	return (
		<div
			className={`min-w-0 wrap-anywhere ${doubt ? 'border-3 border-dashed border-current px-3 py-1.5' : ''}`}
		>
			<dt className="inline font-bold">{label}: </dt>
			<dd className="inline">
				{words}
				{doubt && (
					<span className="block text-sm very-small:inline very-small:before:content-['_·_']">
						{doubt}
					</span>
				)}
			</dd>
		</div>
	)
}
