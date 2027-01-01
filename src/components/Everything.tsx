import { useState } from 'react'
import { EditGoal } from '@/components/EditGoal'
import type { Change } from '@/core/decide'
import { goalLine, isTimeToLookAgain, whereItStands } from '@/core/guess'
import { listGoals } from '@/core/journal'
import { isGuess, kindOf } from '@/core/kinds'
import type { Goal, NudgeState } from '@/core/types'

/** Links to this go straight to the full list. */
export const FULL_LIST_ID = 'everything'

interface Props {
	state: NudgeState
	now: Date
	onPick: (goalId: string) => void
	onRemove: (goalId: string) => void
	/** Saves a change and returns a problem to show, or null when it worked. */
	onEdit: (goalId: string, change: Change) => string | null
	/** They say a bigger job or a long-term goal is done. Nudge never does. */
	onComplete: (goalId: string) => void
	onKeepWanting: (goalId: string) => void
}

/** The full list, open below the focus cards: scroll past them to see everything. */
export function Everything({ state, now, ...actions }: Props) {
	const open = listGoals(state, (g) => ['shaping', 'ready', 'split', 'agreed'].includes(g.status))
	if (!open.length) return null
	const children = (id: string) => open.filter((g) => g.parentId === id)
	const top = open.filter(
		(g) => !g.parentId || !state.goals[g.parentId] || state.goals[g.parentId]?.status === 'removed',
	)
	const row = (goal: Goal) => <Row goal={goal} now={now} {...actions} />

	return (
		// The edges give way when text is so large that the words need the room.
		<div className="@container">
			<section aria-labelledby={FULL_LIST_ID} className="panel p-5 @max-[14rem]:px-2">
				<h2 id={FULL_LIST_ID} tabIndex={-1} className="scroll-mt-4 text-xl font-bold">
					Everything ({open.length})
				</h2>
				<p className="mt-2 text-sm text-muted">
					Tap anything to change it. “Maybe” means the day is only Nudge’s guess.
				</p>
				<ul className="mt-4 space-y-2">
					{top.map((goal) => (
						<li key={goal.id}>
							{row(goal)}
							{children(goal.id).length > 0 && (
								<ul className="mt-2 ml-1 space-y-2 border-l-2 border-edge pl-1 sm:ml-5 sm:pl-4">
									{children(goal.id).map((step) => (
										<li key={step.id}>{row(step)}</li>
									))}
								</ul>
							)}
						</li>
					))}
				</ul>
			</section>
		</div>
	)
}

/**
 * Laying out a list of names longer than this holds up the whole page. Only a pasted address or a
 * very long thought gets there, and tapping it still shows all of it.
 */
const MOST_SHOWN = 500

const startOf = (title: string) =>
	title.length > MOST_SHOWN ? `${title.slice(0, MOST_SHOWN)}…` : title

const STATUS: Record<string, string> = {
	shaping: 'Has a question waiting',
	ready: '',
	agreed: 'Doing now',
}

function Row({
	goal,
	now,
	onPick,
	onRemove,
	onEdit,
	onComplete,
	onKeepWanting,
}: { goal: Goal } & Omit<Props, 'state'>) {
	const [editing, setEditing] = useState(false)
	const isBigger = goal.status === 'split'
	const line = goalLine({ ...goal, title: startOf(goal.title) }, now)
	const status = isBigger ? whereItStands(goal, now) : STATUS[goal.status]
	const asksAgain = isBigger && isTimeToLookAgain(goal, now)

	return (
		<div className="rounded-2xl bg-paper px-4 py-3 @max-[14rem]:px-0">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="min-w-0">
					<button
						type="button"
						className="max-w-full text-left font-bold underline-offset-4 wrap-anywhere hover:underline"
						aria-expanded={editing}
						onClick={() => setEditing((e) => !e)}
					>
						{line}
					</button>
					{status && <p className="text-sm text-muted">{status}</p>}
				</div>
				<div className="flex flex-wrap gap-1">
					{goal.status === 'ready' && (
						<button type="button" className="btn-ghost text-sm" onClick={() => onPick(goal.id)}>
							Do this
						</button>
					)}
					{isBigger && (
						<button
							type="button"
							className="btn-ghost text-sm"
							onClick={() => onComplete(goal.id)}
							aria-label={`${finishedWords(goal)}: “${goal.title}”`}
						>
							{finishedWords(goal)}
						</button>
					)}
					<button
						type="button"
						className="btn-ghost text-sm"
						onClick={() => onRemove(goal.id)}
						aria-label={`Remove “${goal.title}”`}
					>
						Remove
					</button>
				</div>
			</div>
			{asksAgain && (
				<div className="flex flex-wrap items-center gap-x-3">
					<p className="font-bold">
						{isGuess(goal, 'dueAt') ? '' : 'The day you had in mind has been. '}Still want this?
					</p>
					<button type="button" className="btn-link text-sm" onClick={() => onKeepWanting(goal.id)}>
						Yes, keep it
					</button>
				</div>
			)}
			{editing && (
				<EditGoal
					goal={goal}
					onSave={(change) => {
						const problem = onEdit(goal.id, change)
						if (!problem) setEditing(false)
						return problem
					}}
					onCancel={() => setEditing(false)}
				/>
			)}
		</div>
	)
}

const finishedWords = (goal: Goal) => (kindOf(goal) === 'goal' ? 'I’ve got there' : 'All done')
