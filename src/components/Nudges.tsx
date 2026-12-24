import { cardDetails, type Nudge } from '@/core/nudges'
import type { NudgeState } from '@/core/types'

interface Props {
	nudges: Nudge[]
	state: NudgeState
	now: Date
	onPick: (goalId: string) => void
}

/** The 3 to 5 focus cards, each with its key details at a glance. The full list sits below. */
export function Nudges({ nudges, state, now, onPick }: Props) {
	return (
		<section aria-labelledby="pick" className="space-y-4">
			<h2 id="pick" className="text-2xl font-bold">
				What next?
			</h2>
			{nudges.length === 0 && (
				<p className="rounded-3xl bg-sage-soft p-5">
					Nothing is ready to pick yet. Dump a thought above to get something ready.
				</p>
			)}

			{nudges.length > 0 && (
				<ul className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3" aria-label="Suggestions">
					{nudges.map((nudge) => {
						const goal = state.goals[nudge.goalId]
						if (!goal) return null
						const d = cardDetails(goal, state, now)
						return (
							<li key={nudge.goalId} className="panel flex flex-col gap-3 p-5">
								<p className="eyebrow text-plum">{nudge.label}</p>
								<h3 className="text-xl font-bold">{goal.title}</h3>
								<dl className="grid gap-1 text-sm" aria-label="At a glance">
									<Detail icon="⏰" label="When" strong={d.soon}>
										{d.urgency}
									</Detail>
									<Detail icon="★" label="Matters">
										{d.impact}
									</Detail>
									<Detail icon="🔗" label="Waiting">
										{d.waiting}
									</Detail>
									<Detail icon="⏱" label="Size">
										{d.size}
									</Detail>
								</dl>
								<p className="text-muted">
									<span className="font-bold">Why: </span>
									{nudge.reason}
								</p>
								<button
									type="button"
									className="btn-primary mt-auto min-h-12"
									onClick={() => onPick(goal.id)}
								>
									Do this one
								</button>
							</li>
						)
					})}
				</ul>
			)}
		</section>
	)
}

function Detail({
	icon,
	label,
	strong = false,
	children,
}: {
	icon: string
	label: string
	strong?: boolean
	children: string
}) {
	return (
		<div className="grid grid-cols-[6rem_1fr] items-start gap-2">
			<dt className="flex items-center gap-1 text-muted">
				<span aria-hidden="true">{icon}</span>
				<span>{label}</span>
			</dt>
			<dd className={strong ? 'font-bold text-plum' : ''}>{children}</dd>
		</div>
	)
}
