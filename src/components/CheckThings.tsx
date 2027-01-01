import { FixGoal } from '@/components/FixGoal'
import { CheckCard } from '@/components/organisms/CheckCard'
import { CheckTogether } from '@/components/organisms/CheckTogether'
import type { useChecking } from '@/lib/useChecking'
import { useJustAppeared } from '@/lib/useJustAppeared'

/** What Nudge understood, one thing at a time, and the form for putting one right. */
export function CheckThings({ checking }: { checking: ReturnType<typeof useChecking> }) {
	const { toFix, cards, place, howMany, news } = checking
	// Words that change under the finger count too, as from another device.
	const isSettling = useJustAppeared(JSON.stringify([cards, toFix?.goal.id]))
	const [card, ...others] = cards

	if (toFix)
		return (
			<FixGoal
				key={toFix.goal.id}
				{...toFix}
				onForm={checking.setForm}
				onSave={checking.fixed}
				onLeave={checking.leaveAsItWas}
				onForget={checking.forget}
			/>
		)
	if (!card) return null
	const common = { news, isSettling, onLater: checking.later }
	if (others.length)
		return (
			<CheckTogether
				things={cards}
				isTheRest={place > 1}
				onYes={() => checking.yes(false)}
				onFix={checking.fix}
				{...common}
			/>
		)
	return (
		<CheckCard
			key={card.goalId}
			thing={card}
			place={place}
			howMany={howMany}
			onYes={checking.yes}
			onFix={() => checking.fix(card.goalId)}
			{...common}
		/>
	)
}
