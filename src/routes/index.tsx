import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { AgreedTask, DOING_NOW_ID } from '@/components/AgreedTask'
import { Button } from '@/components/atoms/Button'
import { Everything, FULL_LIST_ID, focusOnName } from '@/components/Everything'
import { Feedback } from '@/components/Feedback'
import { LeftOutBox } from '@/components/LeftOutBox'
import { InHeader } from '@/components/molecules/HeaderSlot'
import { SavingNote } from '@/components/molecules/SavingNote'
import { StartTrouble } from '@/components/molecules/StartTrouble'
import { CheckThings } from '@/components/organisms/CheckThings'
import { Forgotten } from '@/components/organisms/Forgotten'
import { GoalForm } from '@/components/organisms/GoalForm'
import { IsThatAll } from '@/components/organisms/IsThatAll'
import { NotForAList } from '@/components/organisms/NotForAList'
import { NothingToPick } from '@/components/organisms/NothingToPick'
import { SaveProblem } from '@/components/organisms/SaveProblem'
import { ScatteredNotes } from '@/components/organisms/ScatteredNotes'
import { TipOut } from '@/components/organisms/TipOut'
import { WentBy } from '@/components/organisms/WentBy'
import { QuietProgress } from '@/components/QuietProgress'
import { SecondTapGuard } from '@/components/SecondTapGuard'
import { useSwapScreen } from '@/components/useSwapScreen'
import type { Command } from '@/core/decide'
import { isNotForAList } from '@/core/distress'
import { listGoals, openSteps } from '@/core/journal'
import { quietProgress } from '@/core/progress'
import { shortName } from '@/core/shortName'
import { isNearlyDue, isResting } from '@/core/steps'
import type { Goal, NudgeState } from '@/core/types'
import { keep } from '@/lib/keptHere'
import { useAside } from '@/lib/useAside'
import { useChangingGoals } from '@/lib/useChangingGoals'
import { useChecking } from '@/lib/useChecking'
import { type SyncStatus, useJournal } from '@/lib/useJournal'
import { useJustAppeared } from '@/lib/useJustAppeared'
import { useKept } from '@/lib/useKept'
import { useLookingBack } from '@/lib/useLookingBack'
import { useNotesToPick } from '@/lib/useNotesToPick'
import { useNotSaved } from '@/lib/useNotSaved'
import { useNudgeOnce } from '@/lib/useNudgeOnce'
import { useTippingOut } from '@/lib/useTippingOut'

export const Route = createFileRoute('/')({ component: Goals })

/** What the header says about saving. Trouble has a place of its own (SaveProblem). */
function savingNow(status: SyncStatus, isAnythingNotSaved: boolean) {
	if (status === 'loading') return 'opening'
	if (status === 'problem') return isAnythingNotSaved ? null : 'saved'
	return status === 'offline' ? null : status
}

/** Where new thoughts go to be read. Null until the server has said. */
function privacy(ai: boolean | null) {
	if (ai === null) return null
	return ai
		? 'To help untangle it, what you write is sent to Google’s Gemini AI once you’re done. Nothing else is shared.'
		: 'Untangled right here, by Nudge’s own rules. Nothing is sent to an AI.'
}

/** The step that has taken the place of one that was missed, if it was for something bigger. */
function anotherWayIn({ parentId }: Goal, { goals }: NudgeState) {
	return (parentId && openSteps(goals, parentId)[0]?.title) || null
}

const A_DAY = 24 * 60 * 60 * 1000

function useNow(everyMs = 60_000) {
	const [now, setNow] = useState(() => new Date())
	useEffect(() => {
		const timer = setInterval(() => setNow(new Date()), everyMs)
		return () => clearInterval(timer)
	}, [everyMs])
	return now
}

/**
 * One of three screens: the box for new thoughts, what Nudge understood from them, or home, with
 * something to pick and the full list. Only home ever has more than one thing going on.
 */
function Goals() {
	const journal = useJournal()
	const { state, events, calibration, dispatch, status, ai } = journal
	const { notSaved, understood } = useNotSaved(journal.couldNotSave, state)
	const kept = useKept()
	const [announcement, setAnnouncement] = useState('')
	const [opened, setOpened] = useState(false)
	const { hasNudged, nudged } = useNudgeOnce()
	const page = useRef<HTMLDivElement>(null)
	const now = useNow()
	const { notes, moreDue, canDealAgain, dealAgain } = useNotesToPick(state, calibration, now)
	const { swapScreen, goToTop } = useSwapScreen(page)

	/** Makes a change that swaps the screen, then carries on from whatever is now at the top. */
	const changeScreen = (command: Command) => {
		checking.letGo()
		const result = flushSync(() => dispatch(command))
		if (result.ok) goToTop()
	}
	const announce = setAnnouncement
	const aside = useAside(journal.notBroughtOver, goToTop)
	const changing = useChangingGoals({ journal, aside, announce })
	const lookingBack = useLookingBack({ journal, aside, changeScreen })
	const { isSetAside } = aside
	const checking = useChecking({ journal, changing, isSetAside, swapScreen, announce, now })
	const { start: startChecking, fixing } = checking
	const tippingOut = useTippingOut({ journal, aside, startChecking, announce })
	// Words that change under the finger count too, as from another device.
	const isCheckSettling = useJustAppeared(JSON.stringify([checking.cards, fixing.goal?.id]))

	const doingNow = state.agreedId ? state.goals[state.agreedId] : undefined
	const agreed = doingNow && !isNotForAList(doingNow, state) ? doingNow : undefined
	const mayBeFinished = listGoals(
		state,
		(goal) => goal.card !== null && goal.status === 'split' && !isNotForAList(goal, state),
	)[0]
	const isAskSettling = useJustAppeared(mayBeFinished?.id)
	const startOfToday = useMemo(() => new Date(new Date(now).setHours(0, 0, 0, 0)), [now])
	const progress = useMemo(
		() => quietProgress(events, state, startOfToday),
		[events, state, startOfToday],
	)
	const isEmpty = state.order.length === 0
	const bigger = listGoals(state, (g) => g.status === 'split' && !isNotForAList(g, state))
	const isAnyDueSoon = bigger.some((goal) => isNearlyDue(goal, now, A_DAY))

	// Only before the first list shows. If another tab swaps the list later, nothing starts again.
	const isOpening = status === 'loading' && isEmpty && !opened
	if (!isOpening && !opened) setOpened(true)
	const isTippingOut = isOpening || isEmpty || kept.screen === 'typing'
	const isChecking = !isTippingOut && kept.screen === 'checking'
	const isHome = !isTippingOut && !isChecking

	const start = (goalId: string) => changeScreen({ type: 'agree', goalId })
	const addSomething = () => swapScreen(() => keep(() => ({ screen: 'typing' })))
	/** Puts back everything that went by, or lets it go. Either way, it isn't brought up again. */
	const lookBackOnAll = (retry: boolean) => {
		for (const { id } of lookingBack.wentBy)
			dispatch({ type: 'reflect', goalId: id, reflection: {}, retry })
		document.getElementById(FULL_LIST_ID)?.focus({ preventScroll: true })
	}

	const saveProblem = (
		<SaveProblem
			isOffline={status === 'offline'}
			notSaved={notSaved}
			isBrief={agreed !== undefined}
			isTrying={status === 'saving'}
			onTryAgain={journal.tryAgain}
			onUnderstood={understood}
		/>
	)
	const forgotten = <Forgotten name={checking.forgotten} onUndo={checking.undoForget} />
	const leftOutBox = (
		<LeftOutBox
			leftOut={changing.stillOut}
			state={state}
			now={now}
			onAddAgain={(left) => {
				const goalId = flushSync(() => changing.addLeftOut(left))
				// Words with nowhere to go are in the box now, on a screen of its own.
				if (goalId) focusOnName(goalId)
				else goToTop()
			}}
			onLeave={journal.putAway}
		/>
	)

	return (
		<div ref={page} className="space-y-6 *:mx-auto *:max-w-3xl [&>[data-wide]]:max-w-none">
			<InHeader>
				<SavingNote saving={savingNow(status, notSaved !== null)} />
			</InHeader>
			<p className="sr-only" role="status" aria-live="polite">
				{announcement}
			</p>
			{aside.aside && (
				<NotForAList
					key={aside.aside.at}
					about={aside.aside.found}
					keptTheRest={aside.aside.keptTheRest}
					hasOthers={aside.aside.others.length > 0}
					isFromBefore={aside.aside.isFromBefore}
					isAgain={aside.isAgain}
					onPutBack={aside.putBackOthers}
					onClose={aside.close}
					onNotMeant={aside.wasNotMeant}
				/>
			)}

			{isTippingOut && (
				// Hidden while a list this browser has is opening. It's the same box after that, words and all.
				<div className={isOpening ? 'has-list:hidden' : undefined}>
					<TipOut
						text={kept.thought}
						onType={tippingOut.type}
						onDone={tippingOut.done}
						isReading={tippingOut.isReading}
						news={tippingOut.news}
						privacy={privacy(ai)}
						onBack={isEmpty ? undefined : () => swapScreen(() => keep(() => ({ screen: null })))}
					/>
				</div>
			)}
			{isOpening && (
				<div className="hidden space-y-4 py-24 text-center has-list:block">
					<p className="text-muted">Opening your list…</p>
					<StartTrouble isList />
				</div>
			)}
			{/* With no list there's no home to show these on. */}
			{isTippingOut && isEmpty && !isOpening && leftOutBox}

			{isChecking && (
				<>
					<div>
						{fixing.goal && fixing.view ? (
							<GoalForm
								key={fixing.goal.id}
								name={`Put this right: “${shortName(fixing.goal.title)}”`}
								heading="What should it be?"
								{...fixing.view}
								onAnswer={fixing.answer}
								onKind={fixing.pickKind}
								saveWords={fixing.isGone ? 'Add it again' : 'That’s better'}
								onSave={checking.fixed}
								leaveWords={fixing.isGone ? 'Leave it out' : 'Back'}
								onLeave={checking.leaveForm}
								onForget={fixing.isGone ? undefined : checking.forget}
								isSettling={isCheckSettling}
							/>
						) : (
							<CheckThings
								things={checking.cards}
								place={checking.place}
								isLast={checking.isLast}
								isStarted={checking.isStarted}
								news={checking.news}
								notice={forgotten}
								isSettling={isCheckSettling}
								onYes={checking.yes}
								onFix={checking.fix}
								onLater={checking.later}
							/>
						)}
					</div>
					{/* Underneath, so that it never moves what's being checked. */}
					{saveProblem}
				</>
			)}

			{isHome && (
				<>
					{checking.hasJustFinished && <SecondTapGuard />}
					{forgotten}
					{saveProblem}
					{leftOutBox}
					{/* Before any questions: it's what a tap on a note leads to. */}
					{agreed && (
						<AgreedTask
							key={agreed.id}
							goal={agreed}
							state={state}
							now={now}
							onDone={() =>
								changeScreen({ type: 'finish', goalId: agreed.id, outcome: 'succeeded' })
							}
							onFailed={() =>
								changeScreen({ type: 'finish', goalId: agreed.id, outcome: 'failed' })
							}
							onPutBack={() => changeScreen({ type: 'putBack', goalId: agreed.id })}
						/>
					)}

					{lookingBack.goal && (
						<Feedback
							key={lookingBack.goal.id}
							goal={lookingBack.goal}
							waiting={lookingBack.waiting}
							anotherWayIn={anotherWayIn(lookingBack.goal, state)}
							isResting={
								lookingBack.goal.parentId !== null &&
								isResting(lookingBack.goal.parentId, state, now)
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

					{mayBeFinished && (
						<IsThatAll
							key={mayBeFinished.id}
							name={shortName(mayBeFinished.title)}
							isSettling={isAskSettling}
							onAnswer={(isAll) => {
								const wanted = isAll ? 'complete' : 'step'
								const option = mayBeFinished.card?.options.find(
									({ effect }) => effect.kind === wanted,
								)
								if (!option) return
								changeScreen({ type: 'answer', goalId: mayBeFinished.id, optionId: option.id })
							}}
						/>
					)}

					{!agreed && notes.length === 0 && !isAnyDueSoon && (
						<NothingToPick
							resting={bigger
								.filter(({ id }) => isResting(id, state, now))
								.map(({ title }) => shortName(title))}
							fullListHref={`#${FULL_LIST_ID}`}
						/>
					)}
					{!agreed && notes.length > 0 ? (
						<ScatteredNotes
							notes={notes}
							moreDue={moreDue}
							canDealAgain={canDealAgain}
							onDealAgain={() => {
								dealAgain()
								announce('No problem. How about these?')
							}}
							onStart={start}
							startsInId={DOING_NOW_ID}
							hasNudged={hasNudged}
							onNudged={nudged}
							fullListHref={`#${FULL_LIST_ID}`}
							addWords={addWords(kept.thought)}
							onAdd={addSomething}
						/>
					) : (
						<p>
							<Button look="quiet" onClick={addSomething}>
								{addWords(kept.thought)}
							</Button>
						</p>
					)}

					<QuietProgress today={progress.today} />

					<Everything
						state={state}
						now={now}
						onPick={start}
						onRemove={(goalId) => dispatch({ type: 'remove', goalId })}
						onEdit={(goalId, change) => {
							const changed = changing.change(goalId, change)
							if (!changed.ok) return changed.problem
							setTimeout(() => focusOnName(changed.goalId))
							return null
						}}
						onCheck={checking.startAgain}
						onComplete={(goalId) => {
							dispatch({ type: 'complete', goalId })
							announce(`Done: ${state.goals[goalId]?.title}`)
							document.getElementById(FULL_LIST_ID)?.focus()
						}}
						onKeepWanting={(goalId) => {
							flushSync(() => dispatch({ type: 'keepWanting', goalId }))
							announce('Kept. Nudge will ask again another time.')
							focusOnName(goalId)
						}}
					/>
				</>
			)}
		</div>
	)
}

const addWords = (thought: string) => (thought.trim() ? 'Carry on typing' : 'Add something')
