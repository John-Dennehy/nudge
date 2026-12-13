import { describeDue, describeMinutes } from '@/core/dates'
import type { Nudge } from '@/core/nudges'
import type { NudgeState } from '@/core/types'

interface Props {
	nudges: Nudge[]
	state: NudgeState
	now: Date
	onPick: (goalId: string) => void
}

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
				<ul className="grid gap-3 sm:grid-cols-2" aria-label="Suggestions">
					{nudges.map((nudge) => {
						const goal = state.goals[nudge.goalId]
						if (!goal) return null
						return (
							<li key={nudge.goalId} className="panel flex flex-col gap-3 p-5">
								<p className="eyebrow text-plum">{nudge.label}</p>
								<h3 className="text-xl font-bold">{goal.title}</h3>
								<p className="text-muted">{nudge.reason}</p>
								<p className="text-sm text-muted">
									{goal.smart.minutes && `About ${describeMinutes(goal.smart.minutes)}`}
									{goal.smart.dueAt && ` · by ${describeDue(goal.smart.dueAt, now)}`}
								</p>
								<button
									type="button"
									className="btn-primary mt-auto"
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
