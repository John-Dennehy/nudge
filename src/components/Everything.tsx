import { useState } from 'react'
import { EditGoal } from '@/components/EditGoal'
import type { Change } from '@/core/decide'
import { isNotForAList } from '@/core/distress'
import { goalLine, isDayUnclear, isTimeToLookAgain, whereItStands } from '@/core/guess'
import { listGoals } from '@/core/journal'
import { isGuess, kindOf } from '@/core/kinds'
import { isResting } from '@/core/steps'
import type { Goal, NudgeState } from '@/core/types'

/** Links to this go straight to the full list. */
export const FULL_LIST_ID = 'everything'

const nameId = (goalId: string) => `goal-${goalId}`
/** Moves the keyboard to a goal's name, so that it carries on from there after a change. */
export const focusOnName = (goalId: string) => document.getElementById(nameId(goalId))?.focus()

interface Props {
	state: NudgeState
	now: Date
	onPick: (goalId: string) => void
	onRemove: (goalId: string) => void
	/**
	 * Saves a change and returns a problem to show, or null when it worked. Empty when it wasn't
	 * saved and that's been explained elsewhere.
	 */
	onEdit: (goalId: string, change: Change) => string | null
	/** They say a bigger job or a long-term goal is done. Nudge never does. */
	onComplete: (goalId: string) => void
	onKeepWanting: (goalId: string) => void
	/** What's typed in a goal's open form and not saved yet, or null once there's nothing. */
	onType: (goalId: string, change: Change | null) => void
}

/**
 * What each goal was called before it became another kind of thing, which makes it a new goal. A row
 * that goes by that stays as it is, with its form open and what's typed in it.
 */
function firstIds({ goals }: NudgeState) {
	const before = new Map(Object.values(goals).map(({ id, replacedBy }) => [replacedBy, id]))
	const firstId = (id: string): string => {
		const was = before.get(id)
		return was ? firstId(was) : id
	}
	return firstId
}

/** The full list, open below the focus cards: scroll past them to see everything. */
export function Everything({ state, now, ...actions }: Props) {
	const [renaming, setRenaming] = useState<string | null>(null)
	const open = listGoals(
		state,
		(g) =>
			['shaping', 'ready', 'split', 'agreed'].includes(g.status) &&
			!(g.parentId && isNotForAList(g, state)),
	)
	if (!open.length) return null
	const firstId = firstIds(state)
	const children = (id: string) => open.filter((g) => g.parentId === id)
	const leftAlone = open.filter((g) => isNotForAList(g, state))
	const top = open.filter(
		(g) => !g.parentId || !state.goals[g.parentId] || state.goals[g.parentId]?.status === 'removed',
	)
	const row = (goal: Goal) => (
		<Row
			goal={goal}
			now={now}
			isQuiet={leftAlone.includes(goal)}
			isRenaming={renaming === firstId(goal.id)}
			onRenamed={() => setRenaming(null)}
			isPaused={isResting(goal.id, state, now)}
			{...actions}
		/>
	)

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
				{leftAlone[0] && (
					<p className="mt-2 text-sm text-muted">
						Nudge is leaving{' '}
						{leftAlone.length === 1 ? 'one of these' : `${leftAlone.length} of these`} alone,
						because of {leftAlone.length === 1 ? 'its name' : 'their names'}.{' '}
						<button
							type="button"
							className="btn-link text-sm"
							onClick={() => setRenaming(firstId(leftAlone[0]?.id ?? ''))}
						>
							Rename it
						</button>
					</p>
				)}
				<ul className="mt-4 space-y-2">
					{top.map((goal) => (
						<li key={firstId(goal.id)}>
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
	isQuiet,
	isPaused,
	isRenaming,
	onRenamed,
	onPick,
	onRemove,
	onEdit,
	onComplete,
	onKeepWanting,
	onType,
}: {
	goal: Goal
	/** Just its name and a way to remove it, for words that were never for a list. */
	isQuiet: boolean
	/** Its steps have stopped for a while, as the last few were never started. */
	isPaused: boolean
	/** Open to change its name, from the line above the list. */
	isRenaming: boolean
	onRenamed: () => void
} & Omit<Props, 'state'>) {
	const [isOpen, setIsOpen] = useState(false)
	const editing = isOpen || isRenaming
	const setEditing = (opens: boolean) => {
		setIsOpen(opens)
		if (!opens) onType(goal.id, null)
		onRenamed()
	}
	const isBigger = goal.status === 'split'
	const name = startOf(goal.title)
	const line = isQuiet ? name : goalLine({ ...goal, title: name }, now)
	const status = isBigger ? whereItStands(goal, now) : STATUS[goal.status]
	const isUnclear = !isQuiet && !goal.parentId && isDayUnclear(goal, now)
	const asksAgain = isBigger && !isQuiet && isTimeToLookAgain(goal, now)

	return (
		<div className="rounded-2xl bg-paper px-4 py-3 @max-[14rem]:px-0">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="min-w-0">
					<button
						type="button"
						id={nameId(goal.id)}
						className="max-w-full text-left font-bold underline-offset-4 wrap-anywhere hover:underline"
						aria-expanded={editing}
						onClick={() => setEditing(!editing)}
					>
						{line}
					</button>
					{isUnclear && (
						<p className="text-sm text-muted">
							There’s a day in this that Nudge couldn’t read. Tap the name to set it.
						</p>
					)}
					{status && !isQuiet && <p className="text-sm text-muted">{status}</p>}
				</div>
				<div className="flex flex-wrap gap-1">
					{goal.status === 'ready' && !isQuiet && (
						<button type="button" className="btn-ghost text-sm" onClick={() => onPick(goal.id)}>
							Do this
						</button>
					)}
					{isBigger && !isQuiet && (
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
			{isPaused && !isQuiet && !asksAgain && (
				<button type="button" className="btn-link text-sm" onClick={() => onKeepWanting(goal.id)}>
					Give me a small step for this
				</button>
			)}
			{editing && (
				<EditGoal
					goal={goal}
					startsInName={isRenaming}
					onSave={(change) => {
						const problem = onEdit(goal.id, change)
						if (problem === null) setEditing(false)
						return problem
					}}
					onCancel={() => setEditing(false)}
					onType={(change) => onType(goal.id, change)}
				/>
			)}
		</div>
	)
}

const finishedWords = (goal: Goal) => (kindOf(goal) === 'goal' ? 'I’ve got there' : 'All done')
