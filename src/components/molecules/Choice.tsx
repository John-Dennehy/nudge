import { useId } from 'react'

/** A few answers to pick one of. They're ordinary radio buttons, so the arrow keys work. */
export function Choice<T extends string>({
	label,
	value,
	options,
	onChange,
}: {
	label: string
	/** Null or left out when none of them is picked. */
	value?: T | null
	options: [T, string][]
	onChange: (v: T) => void
}) {
	const name = useId()
	return (
		<fieldset className="@container min-w-0 space-y-2">
			<legend className="font-bold">{label}</legend>
			<div className="flex flex-wrap gap-2">
				{options.map(([v, text]) => (
					<label
						key={v}
						className="btn-quiet max-w-full cursor-pointer @max-[14rem]:px-3 has-checked:bg-ink has-checked:text-paper has-focus-visible:outline-2 has-focus-visible:outline-accent"
					>
						<input
							type="radio"
							name={name}
							checked={value === v}
							onChange={() => onChange(v)}
							className="sr-only"
						/>
						{text}
					</label>
				))}
			</div>
		</fieldset>
	)
}
