import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { AgreedTask, DOING_NOW_ID } from '@/components/AgreedTask'
import { BrainDump, NEW_THOUGHT_ID } from '@/components/BrainDump'
import { ClarificationDeck } from '@/components/ClarificationDeck'
import { Everything, FULL_LIST_ID } from '@/components/Everything'
import { Feedback } from '@/components/Feedback'
import { InHeader } from '@/components/molecules/HeaderSlot'
import { SavingNote } from '@/components/molecules/SavingNote'
import { NothingToPick } from '@/components/organisms/NothingToPick'
import { SaveProblem } from '@/components/organisms/SaveProblem'
import { ScatteredNotes } from '@/components/organisms/ScatteredNotes'
import { QuietProgress } from '@/components/QuietProgress'
import type { Command } from '@/core/decide'
import { listGoals, openSteps } from '@/core/journal'
import { quietProgress } from '@/core/progress'
import type { Goal, NudgeState } from '@/core/types'
import { untangleDump } from '@/lib/untangleDump'
import { type SyncStatus, useJournal } from '@/lib/useJournal'
import { useNotesToPick } from '@/lib/useNotesToPick'
import { useNotSaved } from '@/lib/useNotSaved'
import { useNudgeOnce } from '@/lib/useNudgeOnce'

export const Route = createFileRoute('/')({
	ssr: false,
	component: Goals,
	pendingComponent: Opening,
	pendingMinMs: 0,
})

function Opening() {
	return <p className="py-24 text-center text-muted">Opening your list…</p>
}

/** What the header says about saving. Trouble has a place of its own (SaveProblem). */
function savingNow(status: SyncStatus, isAnythingNotSaved: boolean) {
	if (status === 'loading') return 'opening'
	if (status === 'problem') return isAnythingNotSaved ? null : 'saved'
	return status === 'offline' ? null : status
}

/** The step that has taken the place of one that was missed, if it was for something bigger. */
function anotherWayIn({ parentId }: Goal, { goals }: NudgeState) {
	return (parentId && openSteps(goals, parentId)[0]?.title) || null
}

function useNow(everyMs = 60_000) {
	const [now, setNow] = useState(() => new Date())
	useEffect(() => {
		const timer = setInterval(() => setNow(new Date()), everyMs)
		return () => clearInterval(timer)
	}, [everyMs])
	return now
}

function Goals() {
	const { state, events, calibration, dispatch, status, couldNotSave, tryAgain, ai } = useJournal()
	const { notSaved, understood } = useNotSaved(couldNotSave, state)
	const [later, setLater] = useState<string[]>([])
	const [announcement, setAnnouncement] = useState('')
	const [opened, setOpened] = useState(false)
	const { hasNudged, nudged } = useNudgeOnce()
	const page = useRef<HTMLDivElement>(null)
	const now = useNow()
	const { notes, moreDue, canDealAgain, dealAgain } = useNotesToPick(state, calibration, now)

	const agreed = state.agreedId ? state.goals[state.agreedId] : undefined
	const asking = listGoals(state, (g) => g.card !== null)
	const deckGoal = asking.find((g) => !later.includes(g.id)) ?? asking[0]
	const parents = new Set(
		Object.values(state.goals).flatMap((g) => (g.parentId ? [g.parentId] : [])),
	)
	const unreflected = listGoals(
		state,
		(g) =>
			(g.status === 'succeeded' || g.status === 'failed') && !g.reflection && !parents.has(g.id),
	).reverse()
	const startOfToday = useMemo(() => new Date(new Date(now).setHours(0, 0, 0, 0)), [now])
	const progress = useMemo(
		() => quietProgress(events, state, startOfToday),
		[events, state, startOfToday],
	)
	const isEmpty = state.order.length === 0

	const onDump = async (text: string) => {
		const drafts = await untangleDump(text, calibration, ai)
		const result = dispatch({ type: 'dump', text, drafts })
		if (result.ok) {
			setAnnouncement(
				drafts.length === 1
					? 'Got it: one thing.'
					: `Untangled into ${drafts.length} separate things.`,
			)
		}
	}

	/** Makes a change that swaps the screen, then carries on from whatever is now at the top. */
	const changeScreen = (command: Command) => {
		const result = flushSync(() => dispatch(command))
		const heading = page.current?.querySelector<HTMLElement>('h1, h2')
		if (!result.ok || !heading) return
		window.scrollTo(0, 0)
		heading.tabIndex = -1
		heading.focus({ preventScroll: true })
	}
	const start = (goalId: string) => changeScreen({ type: 'agree', goalId })

	// Only before the first list shows. If another tab swaps the list later, whatever is half typed
	// here has to stay.
	const opening = status === 'loading' && isEmpty
	if (!opening && !opened) setOpened(true)
	if (opening && !opened) {
		return <Opening />
	}

	return (
		<div ref={page} className="space-y-6 *:mx-auto *:max-w-3xl [&>[data-wide]]:max-w-none">
			<InHeader>
				<SavingNote saving={savingNow(status, notSaved !== null)} />
			</InHeader>
			<SaveProblem
				isOffline={status === 'offline'}
				notSaved={notSaved}
				isBrief={agreed !== undefined}
				isTrying={status === 'saving'}
				onTryAgain={tryAgain}
				onUnderstood={understood}
			/>
			{/* Before any older questions: it's what a tap on a note leads to. */}
			{agreed && (
				<AgreedTask
					key={agreed.id}
					goal={agreed}
					state={state}
					now={now}
					onDone={() => changeScreen({ type: 'finish', goalId: agreed.id, outcome: 'succeeded' })}
					onFailed={() => changeScreen({ type: 'finish', goalId: agreed.id, outcome: 'failed' })}
					onPutBack={() => changeScreen({ type: 'putBack', goalId: agreed.id })}
				/>
			)}

			<p className="sr-only" role="status" aria-live="polite">
				{announcement}
			</p>

			{unreflected[0] && (
				<Feedback
					key={unreflected[0].id}
					goal={unreflected[0]}
					waiting={unreflected.length - 1}
					anotherWayIn={anotherWayIn(unreflected[0], state)}
					onSave={(reflection, retry) =>
						changeScreen({ type: 'reflect', goalId: unreflected[0]?.id ?? '', reflection, retry })
					}
				/>
			)}

			{deckGoal && (
				<ClarificationDeck
					goal={deckGoal}
					waiting={asking.length - 1}
					onChoose={(optionId) => {
						dispatch({ type: 'answer', goalId: deckGoal.id, optionId })
					}}
					onWriteIn={(text) => {
						const result = dispatch({ type: 'writeIn', goalId: deckGoal.id, text })
						return result.ok ? null : result.message
					}}
					onLater={() => setLater((l) => [...l.filter((id) => id !== deckGoal.id), deckGoal.id])}
				/>
			)}

			{!agreed && !isEmpty && notes.length === 0 && <NothingToPick />}
			{!agreed && notes.length > 0 && (
				<ScatteredNotes
					notes={notes}
					moreDue={moreDue}
					canDealAgain={canDealAgain}
					onDealAgain={() => {
						dealAgain()
						setAnnouncement('No problem. How about these?')
					}}
					onStart={start}
					startsInId={DOING_NOW_ID}
					hasNudged={hasNudged}
					onNudged={nudged}
					fullListHref={`#${FULL_LIST_ID}`}
					onAdd={() => document.getElementById(NEW_THOUGHT_ID)?.focus()}
				/>
			)}

			<BrainDump onDump={onDump} ai={ai} first={isEmpty} />

			<QuietProgress today={progress.today} />

			<Everything
				state={state}
				now={now}
				onPick={start}
				onRemove={(goalId) => dispatch({ type: 'remove', goalId })}
				onEdit={(goalId, change) => {
					const result = dispatch({ type: 'edit', goalId, ...change })
					return result.ok ? null : result.message
				}}
				onComplete={(goalId) => {
					dispatch({ type: 'complete', goalId })
					setAnnouncement(`Done: ${state.goals[goalId]?.title}`)
					document.getElementById(FULL_LIST_ID)?.focus()
				}}
				onKeepWanting={(goalId) => {
					dispatch({ type: 'keepWanting', goalId })
					setAnnouncement('Kept. Nudge will ask again another time.')
				}}
			/>
		</div>
	)
}
