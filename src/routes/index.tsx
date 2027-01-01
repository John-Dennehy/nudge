import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { AgreedTask, DOING_NOW_ID } from '@/components/AgreedTask'
import { BrainDump, NEW_THOUGHT_ID } from '@/components/BrainDump'
import { ClarificationDeck } from '@/components/ClarificationDeck'
import { Everything, FULL_LIST_ID, focusOnName } from '@/components/Everything'
import { Feedback } from '@/components/Feedback'
import { InHeader } from '@/components/molecules/HeaderSlot'
import { SavingNote } from '@/components/molecules/SavingNote'
import { LeftOutBox } from '@/components/organisms/LeftOutBox'
import { NotForAList } from '@/components/organisms/NotForAList'
import { NothingToPick } from '@/components/organisms/NothingToPick'
import { SaveProblem } from '@/components/organisms/SaveProblem'
import { ScatteredNotes } from '@/components/organisms/ScatteredNotes'
import { QuietProgress } from '@/components/QuietProgress'
import { addAgain, type LeftOut, wordsIn } from '@/core/crossed'
import type { Change, Command } from '@/core/decide'
import { type Distress, distressIn, setAside } from '@/core/distress'
import { listGoals, openSteps } from '@/core/journal'
import { missesToShow } from '@/core/misses'
import { quietProgress } from '@/core/progress'
import { isResting } from '@/core/steps'
import type { Goal, NudgeState, Reflection } from '@/core/types'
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

interface Aside {
	found: Distress[]
	/** Given back if Nudge got it wrong. Null when they're still where the person typed them. */
	words: string | null
	keptTheRest: boolean
	/** Where the keyboard goes back to. */
	from: HTMLElement | null
	/** Tells one time from the next. */
	at: number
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
	const journal = useJournal()
	const { state, events, calibration, dispatch, status, couldNotSave, tryAgain, ai } = journal
	const { leftOut, putAway } = journal
	const { notSaved, understood } = useNotSaved(couldNotSave, state)
	const [later, setLater] = useState<string[]>([])
	const [announcement, setAnnouncement] = useState('')
	const [opened, setOpened] = useState(false)
	const [thought, setThought] = useState('')
	/** Words that aren't for a list. They're only ever here, and gone once the panel is closed. */
	const [aside, setAsideWords] = useState<Aside | null>(null)
	const { hasNudged, nudged } = useNudgeOnce()
	const page = useRef<HTMLDivElement>(null)
	const now = useNow()
	const { notes, moreDue, canDealAgain, dealAgain } = useNotesToPick(state, calibration, now)

	const agreed = state.agreedId ? state.goals[state.agreedId] : undefined
	const asking = listGoals(state, (g) => g.card !== null)
	const deckGoal = asking.find((g) => !later.includes(g.id)) ?? asking[0]
	const { toLookAt, wentBy } = missesToShow(state)
	const startOfToday = useMemo(() => new Date(new Date(now).setHours(0, 0, 0, 0)), [now])
	const progress = useMemo(
		() => quietProgress(events, state, startOfToday),
		[events, state, startOfToday],
	)
	const isEmpty = state.order.length === 0

	const showAside = (what: Omit<Aside, 'at'>) => setAsideWords({ ...what, at: performance.now() })
	const theBox = () => document.getElementById(NEW_THOUGHT_ID)

	const onDump = async (said: string) => {
		const { found, words, rest: text } = setAside(said)
		if (found.length) {
			setThought('')
			showAside({ found, words, keptTheRest: text !== '', from: theBox() })
			if (!text) return
		}
		const drafts = await untangleDump(text, calibration, ai)
		const result = dispatch({ type: 'dump', text, drafts })
		if (!found.length) setThought('')
		if (result.ok) {
			setAnnouncement(
				drafts.length === 1
					? 'Got it: one thing.'
					: `Untangled into ${drafts.length} separate things.`,
			)
		}
	}

	/** Shows the panel if anything typed about a goal isn't for a list. Nothing is saved then. */
	const isSetAside = (typed: (string | undefined)[]) => {
		const found = typed.flatMap((words) => distressIn(words ?? '') ?? [])
		const from = document.activeElement as HTMLElement | null
		if (found.length) showAside({ found, words: null, keptTheRest: false, from })
		return found.length > 0
	}

	const editGoal = (goalId: string, change: Change) => {
		const { title, pace, patch } = change
		if (isSetAside([title, pace, patch.specific, patch.measurable, patch.relevant])) return ''
		const result = flushSync(() => dispatch({ type: 'edit', goalId, ...change }))
		if (!result.ok) return result.message
		// Another kind of thing is a new goal, in the same place on the list.
		const replacement = result.events.find((event) => event.type === 'dumped')?.goals[0]?.id
		setTimeout(() => focusOnName(replacement ?? goalId))
		return null
	}

	/** Gives back words that have nowhere to go, above anything half typed. */
	const giveBack = (words: string) =>
		setThought((typed) => [words, typed].filter(Boolean).join('\n'))

	const addLeftOut = (left: LeftOut) => {
		const command = addAgain(left, new Date())
		const result = command && flushSync(() => dispatch(command))
		const { pace } = left.change
		if (result?.ok) {
			const added = result.events.find((event) => event.type === 'dumped')?.goals[0]
			// A draft has no place for a pace, so that goes on after.
			if (added && pace) dispatch({ type: 'edit', goalId: added.id, pace, patch: {} })
			setAnnouncement('That’s back on your list.')
			const goalId = added?.id ?? left.goalId
			if (goalId) setTimeout(() => focusOnName(goalId))
		} else {
			giveBack(wordsIn(left))
			theBox()?.focus()
		}
		putAway(left)
	}

	const reflect = (goalId: string, { note = '', ...rest }: Reflection, retry: boolean) => {
		const { found, words, rest: kept } = setAside(note)
		const reflection = { ...rest, ...(kept ? { note: kept } : {}) }
		changeScreen({ type: 'reflect', goalId, reflection, retry })
		if (found.length) showAside({ found, words, keptTheRest: false, from: theBox() })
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
			<LeftOutBox leftOut={leftOut} now={now} onAddAgain={addLeftOut} onLeave={putAway} />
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

			{toLookAt[0] && (
				<Feedback
					key={toLookAt[0].id}
					goal={toLookAt[0]}
					waiting={toLookAt.length - 1}
					wentBy={wentBy.length}
					onPutBackAll={() => {
						for (const { id } of wentBy)
							dispatch({ type: 'reflect', goalId: id, reflection: {}, retry: true })
						setAnnouncement('They’re back on your list.')
					}}
					anotherWayIn={anotherWayIn(toLookAt[0], state)}
					isResting={toLookAt[0].parentId !== null && isResting(toLookAt[0].parentId, state)}
					onSave={(reflection, retry) => reflect(toLookAt[0]?.id ?? '', reflection, retry)}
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
						if (isSetAside([text])) return ''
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

			{aside && (
				<NotForAList
					key={aside.at}
					about={aside.found}
					keptTheRest={aside.keptTheRest}
					onClose={() => {
						setAsideWords(null)
						aside.from?.focus()
					}}
					onNotMeant={() => {
						const { words, from } = aside
						if (words) giveBack(words)
						setAsideWords(null)
						from?.focus()
					}}
				/>
			)}

			<BrainDump text={thought} onType={setThought} onDump={onDump} ai={ai} first={isEmpty} />

			<QuietProgress today={progress.today} />

			<Everything
				state={state}
				now={now}
				onPick={start}
				onRemove={(goalId) => dispatch({ type: 'remove', goalId })}
				onEdit={editGoal}
				onComplete={(goalId) => {
					dispatch({ type: 'complete', goalId })
					setAnnouncement(`Done: ${state.goals[goalId]?.title}`)
					document.getElementById(FULL_LIST_ID)?.focus()
				}}
				onKeepWanting={(goalId) => {
					flushSync(() => dispatch({ type: 'keepWanting', goalId }))
					setAnnouncement('Kept. Nudge will ask again another time.')
					focusOnName(goalId)
				}}
			/>
		</div>
	)
}
