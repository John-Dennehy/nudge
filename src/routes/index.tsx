import { createFileRoute } from '@tanstack/react-router'
import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { CheckingScreen } from '@/components/CheckingScreen'
import { DoingScreens } from '@/components/DoingScreens'
import { focusOnName } from '@/components/Everything'
import { Home } from '@/components/Home'
import { LeftOutBox } from '@/components/LeftOutBox'
import { InHeader } from '@/components/molecules/HeaderSlot'
import { SavingNote } from '@/components/molecules/SavingNote'
import { StartTrouble } from '@/components/molecules/StartTrouble'
import { NotForAList } from '@/components/organisms/NotForAList'
import { SaveProblem } from '@/components/organisms/SaveProblem'
import { TipOut } from '@/components/organisms/TipOut'
import { SecondTapGuard } from '@/components/SecondTapGuard'
import { useSwapScreen } from '@/components/useSwapScreen'
import { mostImportant } from '@/core/aboveNotes'
import type { Command } from '@/core/decide'
import { type News, newsNow } from '@/core/elsewhere'
import { toAskIfWanted } from '@/core/guessedDays'
import { quietProgress } from '@/core/progress'
import { useAnnouncements } from '@/lib/useAnnouncements'
import { useArranging } from '@/lib/useArranging'
import { useAside } from '@/lib/useAside'
import { useAskedToday } from '@/lib/useAskedToday'
import { useChangingGoals } from '@/lib/useChangingGoals'
import { useChecking } from '@/lib/useChecking'
import { useDoing } from '@/lib/useDoing'
import { useFailed } from '@/lib/useFailed'
import { type SyncStatus, useJournal } from '@/lib/useJournal'
import { useKept } from '@/lib/useKept'
import { useLookingBack } from '@/lib/useLookingBack'
import { useNotesToPick } from '@/lib/useNotesToPick'
import { useNotSaved } from '@/lib/useNotSaved'
import { useTippingOut } from '@/lib/useTippingOut'
import { useUndo } from '@/lib/useUndo'

export const Route = createFileRoute('/')({ component: Goals })

/**
 * What the header says about saving. Trouble has a place of its own (SaveProblem), and being offline
 * is only said up here when something more important has that place.
 */
function savingNow(
	status: SyncStatus,
	isAnythingNotSaved: boolean,
	isOutranked: boolean,
	isOnlyOnPage: boolean,
) {
	if (status === 'loading') return 'opening'
	if (status === 'offline' && isOutranked) return isOnlyOnPage ? 'onlyOnPage' : 'offline'
	if (status === 'offline') return null
	if (status === 'problem') return isAnythingNotSaved ? null : 'saved'
	return status
}

/** Where new thoughts go to be read. Null until the server has said. */
function privacy(ai: boolean | null) {
	if (ai === null) return null
	return ai
		? 'To help untangle it, what you write is sent to Google’s Gemini AI once you’re done. Nothing else is shared.'
		: 'Untangled right here, by Nudge’s own rules. Nothing is sent to an AI.'
}

function useNow(everyMs = 60_000) {
	const [now, setNow] = useState(() => new Date())
	useEffect(() => {
		const timer = setInterval(() => setNow(new Date()), everyMs)
		return () => clearInterval(timer)
	}, [everyMs])
	return now
}

/**
 * One screen at a time: the box for new thoughts, what Nudge understood from them, what's being done
 * and what comes after, or home, with something to pick and the full list.
 */
function Goals() {
	const stored = useJournal()
	const { state, events, calibration, status, ai } = stored
	const { notSaved, understood } = useNotSaved(stored.couldNotSave, stored.whyRefused, state)
	const kept = useKept()
	const [announcement, announce] = useAnnouncements()
	/** Said on the screen itself, until they do something else. */
	const [news, setNews] = useState<News>('')
	const [opened, setOpened] = useState(false)
	const page = useRef<HTMLDivElement>(null)
	const now = useNow()
	const undoing = useUndo(stored, now, setNews)
	const change = undoing.dispatch
	const dispatch = useCallback(
		(command: Command) => {
			setNews('')
			return change(command)
		},
		[change],
	)
	const journal = { ...stored, dispatch }
	const { swapScreen, goToTop } = useSwapScreen(page)

	/** Makes a change that swaps the screen, then carries on from whatever is now at the top. */
	const changeScreen = (command: Command) => {
		const result = flushSync(() => dispatch(command))
		if (result.ok) goToTop()
	}
	const startOfToday = useMemo(() => new Date(new Date(now).setHours(0, 0, 0, 0)), [now])
	const { today } = useMemo(
		() => quietProgress(events, state, startOfToday),
		[events, state, startOfToday],
	)
	const isEmpty = state.order.length === 0
	// Only before the first list shows. If another tab swaps the list later, nothing starts again.
	const isOpening = status === 'loading' && isEmpty && !opened
	if (!isOpening && !opened) setOpened(true)

	const aside = useAside(stored.notBroughtOver, goToTop)
	const { isSetAside } = aside
	const changing = useChangingGoals({ journal, aside, announce })
	const lookingBack = useLookingBack({ journal, aside, changeScreen, startOfToday })
	const checking = useChecking({
		...{ journal, undoing, changing, isSetAside, swapScreen, announce, now },
	})
	const doing = useDoing({
		...{ journal, undoing, isOpening, swapScreen, goToTop, announce, focusOnName },
		tell: setNews,
	})
	const failed = useFailed({ journal, undoing, doing, lookingBack, startOfToday, announce })
	const { start: startChecking, leaveBox, fixing } = checking
	const tippingOut = useTippingOut({ journal, aside, startChecking, leaveBox, announce })

	const isTippingOut = isOpening || isEmpty || kept.screen === 'typing'
	const isChecking = !isTippingOut && kept.screen === 'checking'
	const isDoing = !isTippingOut && !isChecking && doing.screen !== null
	const isHome = !isTippingOut && !isChecking && !isDoing
	// Out here, so that it still knows which notes they've passed over when they're back from one.
	const picking = useNotesToPick(state, events, calibration, now, isHome)
	// Straight to the journal, as moving a note is no reason to take away an undo or some news.
	const arranging = useArranging(stored, picking.notes, announce)
	const words = newsNow(news, state)
	const { hasAsked, answered } = useAskedToday(startOfToday)
	const stillWanted = hasAsked ? undefined : toAskIfWanted(state, now)
	const above = mostImportant(
		{
			notSaved: status !== 'offline' && notSaved !== null,
			leftOut: changing.stillOut.length > 0,
			news: words !== '',
			// Until they've said what next, that's the thing to ask about.
			undo:
				undoing.slip?.what === 'failed' && Boolean(state.goals[undoing.slip.goalId]?.reflection),
			middleOf: doing.doing !== undefined,
			offline: status === 'offline',
			failed: failed.line !== '',
			stillWanted: stillWanted !== undefined,
		},
		notSaved?.isNews === false,
	)
	// Words that change under the finger count too, as from another device.
	const toPress = [
		isTippingOut,
		isDoing && [doing.screen, kept.about, status === 'offline', notSaved?.isNews],
		isHome && [above, doing.doing?.id, lookingBack.goal?.id, failed.line, stillWanted?.id],
		isChecking && [checking.cards, fixing.goal?.id],
		undoing.slip?.goalId,
		changing.stillOut[0],
	]

	const isOfflineOutranked = isHome && status === 'offline' && above !== 'offline'
	const saveProblem = (
		<SaveProblem
			isOffline={status === 'offline'}
			isOnlyOnPage={journal.isOnlyOnPage}
			notSaved={notSaved}
			isOutranked={isOfflineOutranked}
			isBrief={isDoing}
			isTrying={status === 'saving'}
			onTryAgain={journal.tryAgain}
			onUnderstood={understood}
		/>
	)
	const leftOutBox = (
		<LeftOutBox
			// It has words in it that are nowhere else, so it waits its turn rather than going.
			leftOut={isHome && above !== 'leftOut' ? [] : changing.stillOut}
			state={state}
			now={now}
			isOnlyOnPage={journal.isLeftOutOnPage}
			onAddAgain={(left) => {
				const goalId = flushSync(() => changing.addLeftOut(left))
				// Words with nowhere to go are in the box now, on a screen of its own.
				if (goalId) focusOnName(goalId)
				else if (goalId === null) goToTop()
				return goalId
			}}
			onLeave={journal.putAway}
		/>
	)

	return (
		<div ref={page} className="space-y-6 *:mx-auto *:max-w-3xl [&>[data-wide]]:max-w-none">
			<InHeader>
				<SavingNote
					saving={savingNow(status, notSaved !== null, isOfflineOutranked, journal.isOnlyOnPage)}
				/>
			</InHeader>
			<p className="sr-only" role="status" aria-live="polite">
				{announcement}
			</p>
			<SecondTapGuard shown={isOpening ? null : JSON.stringify(toPress)} />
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
						onBack={isEmpty ? undefined : checking.closeBox}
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

			{isChecking && <CheckingScreen checking={checking} state={state} saveProblem={saveProblem} />}
			{isDoing && (
				<DoingScreens
					doing={doing}
					failed={failed}
					state={state}
					doneToday={today.done}
					news={words}
					canUndo={undoing.slip !== null}
					saveProblem={saveProblem}
				/>
			)}
			{isHome && (
				<Home
					{...{
						journal,
						doing,
						undoing,
						failed,
						above,
						stillWanted,
						onStillWantedAnswered: answered,
						checking,
						changing,
						lookingBack,
						picking,
						arranging,
					}}
					{...{ now, today, announce, goToTop }}
					news={words}
					isKindly={typeof news === 'object' && 'kindly' in news}
					notices={
						<>
							{saveProblem}
							{leftOutBox}
						</>
					}
				/>
			)}
		</div>
	)
}
