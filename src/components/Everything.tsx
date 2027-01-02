import { useEffect, useState } from 'react'
import { EditGoal } from '@/components/EditGoal'
import { firstIds, uncheckedGoals } from '@/core/checking'
import type { Change } from '@/core/decide'
import { isNotForAList } from '@/core/distress'
import { type Form, goneFrom, hasTyped, newForm } from '@/core/goalForm'
import { goalLine, isDayUnclear, isTimeToLookAgain, whereItStands } from '@/core/guess'
import { isStillWantedAsked } from '@/core/guessedDays'
import { isOpen, listGoals } from '@/core/journal'
import { isGuess, kindOf } from '@/core/kinds'
import { isResting } from '@/core/steps'
import type { Goal, NudgeState } from '@/core/types'
import { keep } from '@/lib/keptHere'
import { useKept } from '@/lib/useKept'
import type { Slip } from '@/lib/useUndo'
import { UndoSlip } from './molecules/UndoSlip'
import { slipWords } from './slipWords'

/** Links to this go straight to the full list. */
export const FULL_LIST_ID = 'everything'

const nameId = (goalId: string) => `goal-${goalId}`
/** A name to move to as soon as the list is there. */
let isNext: string | null = null

/** Moves the keyboard to a goal's name, so that it carries on from there after a change. */
export function focusOnName(goalId: string) {
	if (document.getElementById(FULL_LIST_ID)) document.getElementById(nameId(goalId))?.focus()
	// The list comes a moment after the notes: see Home.tsx.
	else isNext = goalId
}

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
	/** Goes through what Nudge guessed, one thing at a time. */
	onCheck: () => void
	/** Something taken off or changed here that can be undone, which shows where it was. */
	slip: Slip | null
	onUndo: () => void
}

/** The full list, open below the focus cards: scroll past them to see everything. */
export function Everything({ state, now, onCheck, slip, onUndo, ...actions }: Props) {
	/** Open forms, by the first id of what they're for. */
	const { forms } = useKept()
	const [renaming, setRenaming] = useState<string | null>(null)
	useEffect(() => {
		if (isNext) document.getElementById(nameId(isNext))?.focus()
		isNext = null
	}, [])
	const firstId = firstIds(state)
	const setForm = (goal: Goal, form?: Form) => {
		keep((all) => ({ forms: { ...all.forms, [firstId(goal.id)]: form } }), {
			isTyping: Boolean(form),
		})
		if (!form) setRenaming(null)
	}
	/** Taken off or finished elsewhere, with words in its form that aren't saved anywhere. */
	const isHeldOpen = (goal: Goal) => {
		const form = forms[firstId(goal.id)]
		return !isOpen(goal) && !goal.replacedBy && form !== undefined && hasTyped(goal, form)
	}
	/** It has gone, or something else has its place, and this can be undone. */
	const wasHere = (goal: Goal) => goal.id === slip?.goalId && !goal.replacedBy
	const slipAt = slip && (state.goals[slip.goalId]?.replacedBy ?? slip.goalId)
	/** With a worrying name for the whole thing, that's all that's shown, to rename or take off. */
	const isUnderOne = ({ parentId }: Goal) => {
		const bigger = parentId ? state.goals[parentId] : undefined
		return bigger !== undefined && isNotForAList(bigger, state)
	}
	const shown = listGoals(
		state,
		(g) => (isOpen(g) && !isUnderOne(g)) || isHeldOpen(g) || wasHere(g),
	)
	if (!shown.length) return null
	const open = shown.filter(isOpen)
	// That was the last thing on it, so there's no list, only a way to take that back.
	if (slip && shown.every(wasHere))
		return <UndoSlip words={slipWords(slip, state)} onUndo={onUndo} />
	const children = (id: string) => shown.filter((g) => g.parentId === id)
	const leftAlone = open.filter((g) => isNotForAList(g, state))
	/** Everything with steps. Nothing else can have stopped, and asking goes through the whole list. */
	const hasSteps = new Set(Object.values(state.goals).map(({ parentId }) => parentId))
	const top = shown.filter((g) => !shown.some(({ id }) => id === g.parentId))
	/** What they take off or finish here goes, with its steps and whatever was half typed. */
	const closeAll = (goalId: string) => {
		for (const goal of Object.values(state.goals))
			if (goal.id === goalId || goal.parentId === goalId) setForm(goal)
	}
	const row = (goal: Goal) => (
		<>
			{slip && slipAt === goal.id && <UndoSlip words={slipWords(slip, state)} onUndo={onUndo} />}
			{(isOpen(goal) || isHeldOpen(goal)) && rowOf(goal)}
		</>
	)
	const rowOf = (goal: Goal) => (
		<Row
			goal={goal}
			now={now}
			isQuiet={leftAlone.includes(goal)}
			form={forms[firstId(goal.id)]}
			onForm={(form) => setForm(goal, form)}
			isRenaming={renaming === firstId(goal.id)}
			isPaused={hasSteps.has(goal.id) && isResting(goal.id, state, now)}
			{...actions}
			onRemove={(goalId) => {
				actions.onRemove(goalId)
				closeAll(goalId)
				// The button they pressed has gone, so the keyboard carries on from here.
				setTimeout(() => document.querySelector<HTMLElement>('[data-slip]')?.focus())
			}}
			onComplete={(goalId) => {
				actions.onComplete(goalId)
				closeAll(goalId)
			}}
		/>
	)
	const rename = (goal: Goal) => {
		setForm(goal, forms[firstId(goal.id)] ?? newForm(goal))
		setRenaming(firstId(goal.id))
	}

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
				{uncheckedGoals(state).length > 0 && (
					<button type="button" className="btn-link text-start text-sm" onClick={onCheck}>
						Check the guesses, one at a time
					</button>
				)}
				{leftAlone[0] && (
					<p className="mt-2 text-sm text-muted">
						Nudge is leaving{' '}
						{leftAlone.length === 1 ? 'one of these' : `${leftAlone.length} of these`} alone,
						because of {leftAlone.length === 1 ? 'its name' : 'their names'}.{' '}
						<button
							type="button"
							className="btn-link text-sm"
							onClick={() => leftAlone[0] && rename(leftAlone[0])}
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
	ready: '',
	agreed: 'Doing now',
}

function Row({
	goal,
	now,
	isQuiet,
	isPaused,
	form,
	onForm,
	isRenaming,
	onPick,
	onRemove,
	onEdit,
	onComplete,
	onKeepWanting,
}: {
	goal: Goal
	/** Just its name and a way to remove it, for words that were never for a list. */
	isQuiet: boolean
	/** Its steps have stopped for a while, as the last few were never started. */
	isPaused: boolean
	/** What's in its form, when that's open. */
	form: Form | undefined
	onForm: (form?: Form) => void
	/** Open to change its name, from the line above the list. */
	isRenaming: boolean
} & Omit<Props, 'state' | 'onCheck' | 'slip' | 'onUndo'>) {
	const gone = goneFrom(goal)
	const isBigger = goal.status === 'split'
	const name = startOf(goal.title)
	const line = isQuiet ? name : goalLine({ ...goal, title: name }, now)
	const status = isBigger ? whereItStands(goal, now) : STATUS[goal.status]
	const isUnclear = !isQuiet && !goal.parentId && isDayUnclear(goal, now)
	const asksAgain =
		!isQuiet && (isBigger ? isTimeToLookAgain(goal, now) : isStillWantedAsked(goal, now))

	return (
		<div className="rounded-2xl bg-paper px-4 py-3 @max-[14rem]:px-0">
			<div className="flex flex-wrap items-center justify-between gap-2">
				<div className="min-w-0">
					<button
						type="button"
						id={nameId(goal.id)}
						className="max-w-full text-left font-bold underline-offset-4 wrap-anywhere hover:underline"
						aria-expanded={form !== undefined}
						// Something that's gone only has its form left, and that closes with its own buttons.
						onClick={() => gone || onForm(form ? undefined : newForm(goal))}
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
					{!gone && (
						<button
							type="button"
							className="btn-ghost text-sm"
							onClick={() => onRemove(goal.id)}
							aria-label={`Remove “${goal.title}”`}
						>
							Remove
						</button>
					)}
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
			{form && (
				<EditGoal
					goal={goal}
					form={form}
					now={now}
					onForm={onForm}
					startsInName={isRenaming}
					onSave={(change) => {
						const problem = onEdit(goal.id, change)
						if (problem === null) onForm()
						return problem
					}}
					onCancel={() => onForm()}
				/>
			)}
		</div>
	)
}

const finishedWords = (goal: Goal) => (kindOf(goal) === 'goal' ? 'I’ve got there' : 'All done')
