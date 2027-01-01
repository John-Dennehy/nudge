import { type ComponentProps, useId } from 'react'
import { GrowingBox } from '@/components/atoms/GrowingBox'

interface Props {
	label: string
	value: string
	onAnswer: (value: string) => void
	/** How sure Nudge is, if it filled this in itself. */
	trust?: string
	/** What to know before saving, such as that it changed meanwhile. */
	news?: string | null
	/** A day or a number has a box of its own kind. Anything else grows with its words. */
	type?: 'number' | 'date'
	maxLength?: number
	/** For a number. */
	range?: Pick<ComponentProps<'input'>, 'min' | 'max'>
	/** For answers that are quicker to tap than to type. */
	quickAnswers?: [value: string, label: string][]
	/** Which of those is theirs, if it isn't just the one that matches. */
	picked?: string | null
	startsHere?: boolean
}

const BOX = 'min-h-12 px-4 py-2.5 @max-[14rem]:px-2'

/** One answer with its name, how much it can be trusted, and room for all of its words. */
export function Answer({
	label,
	value,
	onAnswer,
	trust,
	news,
	type,
	maxLength,
	range,
	quickAnswers = [],
	picked = value,
	startsHere = false,
}: Props) {
	const id = useId()
	const aboutIt = trust ? `${id}-trust` : news ? `${id}-news` : undefined
	const common = {
		id,
		value,
		'aria-describedby': aboutIt,
		'data-starts-here': startsHere || undefined,
		onChange: (event: { target: { value: string } }) => onAnswer(event.target.value),
	}
	return (
		<div className="min-w-0 space-y-1">
			<div className="flex flex-wrap justify-between gap-x-3">
				<label htmlFor={id} className="font-bold">
					{label}
				</label>
				{trust && (
					<span id={`${id}-trust`} className="text-sm text-muted">
						{trust}
					</span>
				)}
			</div>
			{type ? (
				<input
					type={type}
					inputMode={type === 'number' ? 'numeric' : undefined}
					className={`w-full min-w-0 border-3 border-edge bg-surface ${BOX}`}
					{...range}
					{...common}
				/>
			) : (
				<GrowingBox isOneAnswer maxLength={maxLength} className={BOX} {...common} />
			)}
			{quickAnswers.length > 0 && (
				<div className="flex flex-wrap gap-2 pt-1">
					{quickAnswers.map(([quick, words]) => (
						<button
							key={quick}
							type="button"
							aria-pressed={quick === picked}
							className="btn-quiet px-3 aria-pressed:bg-ink aria-pressed:text-paper"
							onClick={() => onAnswer(quick)}
						>
							{words}
						</button>
					))}
				</div>
			)}
			{news && (
				<p id={`${id}-news`} className="text-sm text-muted">
					{news}
				</p>
			)}
		</div>
	)
}
