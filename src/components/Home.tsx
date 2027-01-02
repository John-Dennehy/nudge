import { type ReactNode, useDeferredValue } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/atoms/Button'
import type { Above } from '@/core/aboveNotes'
import { callIt, isNotForAList } from '@/core/distress'
import { listGoals } from '@/core/journal'
import type { ProgressCounts } from '@/core/progress'
import { shortName } from '@/core/shortName'
import { isNearlyDue, isResting } from '@/core/steps'
import type { Goal } from '@/core/types'
import type { useArranging } from '@/lib/useArranging'
import type { useChangingGoals } from '@/lib/useChangingGoals'
import type { useChecking } from '@/lib/useChecking'
import type { useDoing } from '@/lib/useDoing'
import type { useFailed } from '@/lib/useFailed'
import type { useJournal } from '@/lib/useJournal'
import { useKept } from '@/lib/useKept'
import type { useLookingBack } from '@/lib/useLookingBack'
import type { useNotesToPick } from '@/lib/useNotesToPick'
import { useNudgeOnce } from '@/lib/useNudgeOnce'
import type { useUndo } from '@/lib/useUndo'
import { Everything, FULL_LIST_ID, focusOnName } from './Everything'
import { FEEDBACK_ID, Feedback } from './Feedback'
import { UndoSlip } from './molecules/UndoSlip'
import { DOING_ID } from './organisms/Doing'
import { FailedLine } from './organisms/FailedLine'
import { NothingToPick } from './organisms/NothingToPick'
import { ScatteredNotes } from './organisms/ScatteredNotes'
import { StillWanted } from './organisms/StillWanted'
import { QuietProgress } from './QuietProgress'
import { slipWords } from './slipWords'
import { useIsHugeText } from './useIsHugeText'

interface Props {
	journal: ReturnType<typeof useJournal>
	doing: ReturnType<typeof useDoing>
	undoing: ReturnType<typeof useUndo>
	failed: ReturnType<typeof useFailed>
	/** Which one thing has the place above the notes. */
	above: Above | null
	/** Something whose guessed days have run out. */
	stillWanted: Goal | undefined
	/** Whatever they said, that's the only one today. */
	onStillWantedAnswered: () => void
	checking: ReturnType<typeof useChecking>
	changing: ReturnType<typeof useChangingGoals>
	lookingBack: ReturnType<typeof useLookingBack>
	picking: ReturnType<typeof useNotesToPick>
	arranging: ReturnType<typeof useArranging>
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

/** Something to pick, and everything else below it. */
export function Home(props: Props) {
	const { journal, doing, undoing, failed, above, checking, changing, lookingBack, now, announce } =
		props
	const { state, dispatch } = journal
	const { thought } = useKept()
	const isHugeText = useIsHugeText()
	const { hasNudged, nudged } = useNudgeOnce()
	const { notes, moreDue, canDealAgain, dealAgain } = props.picking
	const shown = notes.map(({ id }) => id)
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

	const middleOf = doing.doing && (
		<p data-wide className="wrap-anywhere">
			You’re in the middle of {callIt(doing.doing, state)}.{' '}
			<Button look="link" onClick={doing.carryOn}>
				Carry on with it
			</Button>
		</p>
	)
	const undoSlip = slip && !isInTheList && (
		<UndoSlip words={slipWords(slip, state)} onUndo={isFromChecking ? checking.undo : doing.undo} />
	)
	const stepOf = ({ parentId }: Goal) => {
		const parent = parentId ? state.goals[parentId] : undefined
		return parent ? callIt(parent, state) : null
	}
	const letGoOf = (goalId: string) =>
		undoing.undoably(goalId, () => dispatch({ type: 'remove', goalId }))
	const keepWanting = (goalId: string) => {
		flushSync(() => dispatch({ type: 'keepWanting', goalId }))
		announce('Kept. No rush.')
	}

	/** About days gone by, so with huge text the notes come first. */
	const canWait = (
		<>
			{above === 'failed' && (
				<FailedLine
					words={failed.line}
					about={failed.about}
					onLook={failed.look}
					onPutBack={failed.putAllBack}
					onLetGo={failed.letAllGo}
					onNotNow={() => {
						flushSync(failed.notNow)
						props.goToTop()
					}}
				/>
			)}
			{above === 'stillWanted' && props.stillWanted && (
				<StillWanted
					name={callIt(props.stillWanted, state)}
					stepOf={stepOf(props.stillWanted)}
					onKeep={() => {
						props.onStillWantedAnswered()
						keepWanting((props.stillWanted as Goal).id)
						props.goToTop()
					}}
					onLetGo={() => {
						props.onStillWantedAnswered()
						flushSync(() => letGoOf((props.stillWanted as Goal).id))
						props.goToTop()
					}}
					onNotNow={() => {
						flushSync(props.onStillWantedAnswered)
						props.goToTop()
					}}
				/>
			)}
		</>
	)

	return (
		<>
			{/* Only ever one of these: see core/aboveNotes.ts. News is still read out if it's outranked. */}
			<p
				data-wide
				role="status"
				className={`font-bold wrap-anywhere empty:hidden ${above === 'news' ? '' : 'sr-only'}`}
			>
				{!props.isKindly && props.news}
			</p>
			{props.isKindly && above === 'news' && (
				<p data-wide className="text-sm text-muted">
					{props.news}
				</p>
			)}
			{props.notices}
			{above === 'undo' && undoSlip}
			{above === 'middleOf' && middleOf}
			{!isHugeText && canWait}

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
					onStart={(goalId, colour) => doing.start(goalId, shown, colour)}
					onMove={props.arranging.move}
					onAtTheEnd={props.arranging.sayItIsAtTheEnd}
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

			{isHugeText && canWait}
			{/* Nothing here asks for an answer, so it's all below the notes, where it's no interruption. */}
			{above !== 'undo' && undoSlip}
			{above !== 'middleOf' && middleOf}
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
								const heading = document.getElementById(FEEDBACK_ID)
								if (heading) heading.tabIndex = -1
								heading?.focus()
							}}
						>
							How did {callIt(mayAskAbout, state)} go?
						</Button>
					)}
				</div>
			)}

			{lookingBack.goal && (
				<Feedback
					key={lookingBack.goal.id}
					goal={lookingBack.goal}
					waiting={lookingBack.waiting}
					{...lookingBack.answers}
					onAnswer={lookingBack.answer}
					onSave={lookingBack.save}
				/>
			)}

			<QuietProgress today={props.today} />

			{isListIn && (
				<Everything
					state={state}
					now={now}
					onPick={(goalId) => doing.start(goalId, shown)}
					onRemove={letGoOf}
					onEdit={(goalId, change) => {
						const changed = undoing.undoably(goalId, () => changing.change(goalId, change))
						if (!changed.ok) return changed.problem
						setTimeout(() => focusOnName(changed.goalId))
						return null
					}}
					onCheck={checking.startAgain}
					onComplete={doing.complete}
					onKeepWanting={(goalId) => {
						keepWanting(goalId)
						focusOnName(goalId)
					}}
					slip={isInTheList ? slip : null}
					onUndo={doing.undo}
				/>
			)}
		</>
	)
}
