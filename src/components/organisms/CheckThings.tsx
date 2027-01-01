import type { ReactNode } from 'react'
import { CheckCard, type ThingToCheck } from './CheckCard'
import { CheckTogether } from './CheckTogether'

interface Props {
	things: ThingToCheck[]
	place: number
	isLast: boolean
	isMoreAfter: boolean
	isStarted: boolean
	news: string
	notice?: ReactNode
	/** Says whether everything about it was in view. */
	onYes: (isMoreOpen: boolean) => void
	onFix: (goalId: string) => void
	onLater: () => void
}

/** What Nudge understood: one thing on a card, or the small, clear ones together. */
export function CheckThings({
	things,
	place,
	isLast,
	isMoreAfter,
	isStarted,
	onYes,
	onFix,
	...rest
}: Props) {
	const [thing, ...others] = things
	if (!thing) return null
	if (others.length)
		return (
			<CheckTogether
				things={things}
				isTheRest={place > 0}
				onYes={() => onYes(false)}
				onFix={onFix}
				{...rest}
			/>
		)
	return (
		<CheckCard
			key={thing.goalId}
			thing={thing}
			place={place}
			isLast={isLast}
			isMoreAfter={isMoreAfter}
			isStarted={isStarted}
			onYes={onYes}
			onFix={() => onFix(thing.goalId)}
			{...rest}
		/>
	)
}
