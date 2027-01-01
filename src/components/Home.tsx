import { type ReactNode, useDeferredValue } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/atoms/Button'
import { callIt, isNotForAList } from '@/core/distress'
import { listGoals, openSteps } from '@/core/journal'
import type { ProgressCounts } from '@/core/progress'
import { shortName } from '@/core/shortName'
import { isNearlyDue, isResting } from '@/core/steps'
import type { Goal, NudgeState } from '@/core/types'
import type { useChangingGoals } from '@/lib/useChangingGoals'
import type { useChecking } from '@/lib/useChecking'
import type { useDoing } from '@/lib/useDoing'
import type { useJournal } from '@/lib/useJournal'
import { useKept } from '@/lib/useKept'
import type { useLookingBack } from '@/lib/useLookingBack'
import type { useNotesToPick } from '@/lib/useNotesToPick'
import { useNudgeOnce } from '@/lib/useNudgeOnce'
import type { useUndo } from '@/lib/useUndo'
import { Everything, FULL_LIST_ID, focusOnName } from './Everything'
import { Feedback } from './Feedback'
import { UndoSlip } from './molecules/UndoSlip'
import { DOING_ID } from './organisms/Doing'
import { NothingToPick } from './organisms/NothingToPick'
import { ScatteredNotes } from './organisms/ScatteredNotes'
import { WentBy } from './organisms/WentBy'
import { QuietProgress } from './QuietProgress'
import { slipWords } from './slipWords'

interface Props {
	journal: ReturnType<typeof useJournal>
	doing: ReturnType<typeof useDoing>
	undoing: ReturnType<typeof useUndo>
	checking: ReturnType<typeof useChecking>
	changing: ReturnType<typeof useChangingGoals>
	lookingBack: ReturnType<typeof useLookingBack>
	picking: ReturnType<typeof useNotesToPick>
	now: Date
	today: ProgressCounts
	/** What happened elsewhere, or why something didn't work. */
	news: string
	/** It's only kind, so it's said quietly. Screen readers are told of it another way. */
	isKindly: boolean
	/** Trouble with saving, and words that lost their place. */
	notices: ReactNode
	announce: (words: string) => void
	goToTop: () => void
}

const A_DAY = 24 * 60 * 60 * 1000

/** The step that has taken the place of one that was missed, if it was for something bigger. */
function anotherWayIn({ parentId }: Goal, { goals }: NudgeState) {
	return (parentId && openSteps(goals, parentId)[0]?.title) || null
}

/** Something to pick, and everything else below it. */
export function Home(props: Props) {
	const { journal, doing, undoing, checking, changing, lookingBack, now, announce } = props
	const { state, dispatch } = journal
	const { thought } = useKept()
	const { hasNudged, nudged } = useNudgeOnce()
	const { notes, moreDue, canDealAgain, dealAgain } = props.picking
	const bigger = listGoals(state, (g) => g.status === 'split' && !isNotForAList(g, state))
	const isAnyDueSoon = bigger.some((goal) => isNearlyDue(goal, now, A_DAY))
	const mayBeAll = bigger.find(({ card }) => card !== null)
	const addWords = thought.trim() ? 'Carry on typing' : 'Add something'
	const { slip } = undoing
	/** A long list takes a while to draw, and it's the notes they've come back to. */
	const isListIn = useDeferredValue(true, false)
	const isFromChecking = checking.slip !== null
	const isInTheList = !isFromChecking && (slip?.what === 'removed' || slip?.what === 'becameATask')
	const { mayAskAbout } = lookingBack

	/** Puts back everything that went by, or lets it go. Either way, it isn't brought up again. */
	const lookBackOnAll = (retry: boolean) => {
		for (const { id } of lookingBack.wentBy)
			dispatch({ type: 'reflect', goalId: id, reflection: {}, retry })
		document.getElementById(FULL_LIST_ID)?.focus({ preventScroll: true })
	}

	return (
		<>
			<p data-wide role="status" className="font-bold wrap-anywhere empty:hidden">
				{!props.isKindly && props.news}
			</p>
			{props.isKindly && (
				<p data-wide className="text-sm text-muted">
					{props.news}
				</p>
			)}
			{props.notices}
			{doing.doing && (
				<p data-wide className="wrap-anywhere">
					You’re in the middle of {callIt(doing.doing, state)}.{' '}
					<Button look="link" onClick={doing.carryOn}>
						Carry on with it
					</Button>
				</p>
			)}
			{slip?.what === 'failed' && <UndoSlip words={slipWords(slip)} onUndo={doing.undo} />}

			{lookingBack.goal && (
				<Feedback
					key={lookingBack.goal.id}
					goal={lookingBack.goal}
					waiting={lookingBack.waiting}
					anotherWayIn={anotherWayIn(lookingBack.goal, state)}
					isResting={
						lookingBack.goal.parentId !== null && isResting(lookingBack.goal.parentId, state, now)
					}
					{...lookingBack.answers}
					onAnswer={lookingBack.answer}
					onSave={lookingBack.save}
				/>
			)}

			<WentBy
				names={lookingBack.wentBy.map(({ title }) => shortName(title))}
				onPutBack={() => {
					lookBackOnAll(true)
					announce(
						lookingBack.wentBy.length === 1
							? 'It’s back on your list.'
							: 'They’re back on your list.',
					)
				}}
				onLetGo={() => {
					lookBackOnAll(false)
					announce('That’s fine. They’re on Progress if you ever want to look.')
				}}
			/>

			{!doing.doing && notes.length === 0 && !isAnyDueSoon && (
				<NothingToPick
					resting={bigger
						.filter(({ id }) => isResting(id, state, now))
						.map(({ title }) => shortName(title))}
					fullListHref={`#${FULL_LIST_ID}`}
				/>
			)}
			{notes.length > 0 ? (
				<ScatteredNotes
					notes={notes}
					moreDue={moreDue}
					canDealAgain={canDealAgain}
					onDealAgain={() => {
						dealAgain()
						announce('No problem. How about these?')
					}}
					onStart={doing.start}
					startsInId={DOING_ID}
					hasNudged={hasNudged}
					onNudged={nudged}
					fullListHref={`#${FULL_LIST_ID}`}
					addWords={addWords}
					onAdd={checking.openBox}
				/>
			) : (
				<p>
					<Button look="quiet" onClick={checking.openBox}>
						{addWords}
					</Button>
				</p>
			)}

			{/* Nothing here asks for an answer, so it's all below the notes, where it's no interruption. */}
			{slip && slip.what !== 'failed' && !isInTheList && (
				<UndoSlip words={slipWords(slip)} onUndo={isFromChecking ? checking.undo : doing.undo} />
			)}
			{(mayBeAll || mayAskAbout) && (
				<div className="flex flex-wrap gap-x-6 wrap-anywhere">
					{mayBeAll && (
						<Button look="link" className="text-start" onClick={() => doing.askIfAll(mayBeAll.id)}>
							Is that all of {callIt(mayBeAll, state)}?
						</Button>
					)}
					{mayAskAbout && (
						<Button
							look="link"
							className="text-start"
							onClick={() => {
								flushSync(() => lookingBack.askAbout(mayAskAbout.id))
								props.goToTop()
							}}
						>
							How did {callIt(mayAskAbout, state)} go?
						</Button>
					)}
				</div>
			)}

			<QuietProgress today={props.today} />

			{isListIn && (
				<Everything
					state={state}
					now={now}
					onPick={doing.start}
					onRemove={(goalId) =>
						undoing.undoably(goalId, () => dispatch({ type: 'remove', goalId }))
					}
					onEdit={(goalId, change) => {
						const changed = undoing.undoably(goalId, () => changing.change(goalId, change))
						if (!changed.ok) return changed.problem
						setTimeout(() => focusOnName(changed.goalId))
						return null
					}}
					onCheck={checking.startAgain}
					onComplete={doing.complete}
					onKeepWanting={(goalId) => {
						flushSync(() => dispatch({ type: 'keepWanting', goalId }))
						announce('Kept. Nudge will ask again another time.')
						focusOnName(goalId)
					}}
					slip={isInTheList ? slip : null}
					onUndo={doing.undo}
				/>
			)}
		</>
	)
}
