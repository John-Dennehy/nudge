import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useMemo, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { AgreedTask, DOING_NOW_ID } from '@/components/AgreedTask'
import { BrainDump, NEW_THOUGHT_ID } from '@/components/BrainDump'
import { ClarificationDeck } from '@/components/ClarificationDeck'
import { Everything, FULL_LIST_ID, focusOnName } from '@/components/Everything'
import { Feedback } from '@/components/Feedback'
import { LeftOutBox } from '@/components/LeftOutBox'
import { InHeader } from '@/components/molecules/HeaderSlot'
import { SavingNote } from '@/components/molecules/SavingNote'
import { NotForAList } from '@/components/organisms/NotForAList'
import { NothingToPick } from '@/components/organisms/NothingToPick'
import { SaveProblem } from '@/components/organisms/SaveProblem'
import { ScatteredNotes } from '@/components/organisms/ScatteredNotes'
import { WentBy } from '@/components/organisms/WentBy'
import { QuietProgress } from '@/components/QuietProgress'
import { addAgain, type LeftOut, wordsIn } from '@/core/crossed'
import type { Change, Command } from '@/core/decide'
import { asNotMeant, type Distress, distressIn, isNotForAList, setAside } from '@/core/distress'
import { listGoals, openSteps } from '@/core/journal'
import { missesToShow } from '@/core/misses'
import { quietProgress } from '@/core/progress'
import { shortName } from '@/core/shortName'
import { isNearlyDue, isResting } from '@/core/steps'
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

/** The same, with the person's word that its name is nothing worrying (ADR 11). */
const asOrdinary = <T,>(named: T) => ({ ...named, isOrdinary: true as const })

/** The step that has taken the place of one that was missed, if it was for something bigger. */
function anotherWayIn({ parentId }: Goal, { goals }: NudgeState) {
	return (parentId && openSteps(goals, parentId)[0]?.title) || null
}

interface Aside {
	found: Distress[]
	words: string[]
	/** Whether the words go back in the box if Nudge got it wrong, or are still where they were. */
	isFromBox: boolean
	/** Left off too, to be safe, until the person asks for them back. */
	others: string[]
	/** True once everything else they wrote is on the list. */
	keptTheRest: boolean
	/** True for what was on the first version's list, rather than typed just now. */
	isFromBefore?: true
	/** For what has to wait until the panel closes. */
	whenClosed?: () => void
	/** Where the keyboard goes back to. */
	from: HTMLElement | null
	/** Tells one time from the next. */
	at: number
}

const wordsOf = ({ title, pace, patch }: Change) => [
	title,
	pace,
	patch.specific,
	patch.measurable,
	patch.relevant,
]

const A_DAY = 24 * 60 * 60 * 1000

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
	const { leftOut, tell, putAway, notBroughtOver } = journal
	const { notSaved, understood } = useNotSaved(couldNotSave, state)
	const [later, setLater] = useState<string[]>([])
	const [announcement, setAnnouncement] = useState('')
	const [opened, setOpened] = useState(false)
	const [thought, setThought] = useState('')
	/** Words that aren't for a list. They're only ever here, and gone once the panel is closed. */
	const [aside, setAsideWords] = useState<Aside | null>(null)
	/** What the person says Nudge took the wrong way. It goes through the next time. */
	const notMeant = useRef(new Set<string>())
	/** What's typed in open forms, by goal. */
	const typing = useRef(new Map<string, Change>())
	const { hasNudged, nudged } = useNudgeOnce()
	const page = useRef<HTMLDivElement>(null)
	const now = useNow()
	const { notes, moreDue, canDealAgain, dealAgain } = useNotesToPick(state, calibration, now)

	const doingNow = state.agreedId ? state.goals[state.agreedId] : undefined
	const agreed = doingNow && !isNotForAList(doingNow, state) ? doingNow : undefined
	const asking = listGoals(state, (g) => g.card !== null && !isNotForAList(g, state))
	const deckGoal = asking.find((g) => !later.includes(g.id)) ?? asking[0]
	const { toLookAt, wentBy } = missesToShow(state)
	const startOfToday = useMemo(() => new Date(new Date(now).setHours(0, 0, 0, 0)), [now])
	const progress = useMemo(
		() => quietProgress(events, state, startOfToday),
		[events, state, startOfToday],
	)
	const isEmpty = state.order.length === 0
	const bigger = listGoals(state, (g) => g.status === 'split' && !isNotForAList(g, state))
	const isAnyDueSoon = bigger.some((goal) => isNearlyDue(goal, now, A_DAY))

	const showAside = (what: Omit<Aside, 'at'>) => setAsideWords({ ...what, at: performance.now() })
	const theBox = () => document.getElementById(NEW_THOUGHT_ID)

	/** Gives back words that have nowhere to go, above anything half typed. */
	const giveBack = (words: string) =>
		setThought((typed) => [words, typed].filter(Boolean).join('\n'))

	const onDump = async (said: string) => {
		const { found, words, others, rest: text } = setAside(said, notMeant.current)
		const isAside = found.length > 0
		if (isAside) {
			setThought('')
			showAside({ found, words, others, isFromBox: true, keptTheRest: false, from: theBox() })
			if (!text) return
		}
		const drafts = (await untangleDump(text, calibration, ai)).map((draft) =>
			notMeant.current.size && distressIn(draft.title) ? asOrdinary(draft) : draft,
		)
		const result = dispatch({ type: 'dump', text, drafts })
		if (!result.ok) {
			if (isAside) giveBack(text)
			return
		}
		if (isAside) setAsideWords((panel) => panel && { ...panel, keptTheRest: true })
		else setThought('')
		setAnnouncement(
			drafts.length === 1
				? 'Got it: one thing.'
				: `Untangled into ${drafts.length} separate things.`,
		)
	}

	/** Shows the panel if anything typed about a goal isn't for a list. Nothing is saved then. */
	const isSetAside = (typed: (string | undefined)[], isFromBox = false) => {
		const each = typed.map((words) => setAside(words ?? '', notMeant.current))
		const found = each.flatMap((one) => one.found)
		const words = each.flatMap((one) => one.words)
		const from = document.activeElement as HTMLElement | null
		if (found.length) showAside({ found, words, others: [], isFromBox, keptTheRest: false, from })
		return found.length > 0
	}

	const editGoal = (goalId: string, change: Change) => {
		const { title } = change
		if (isSetAside(wordsOf(change))) return ''
		const named = title && distressIn(title) ? asOrdinary(change) : change
		const result = flushSync(() => dispatch({ type: 'edit', goalId, ...named }))
		if (!result.ok) return result.message
		// Another kind of thing is a new goal, in the same place on the list.
		const replacement = result.events.find((event) => event.type === 'dumped')?.goals[0]?.id
		setTimeout(() => focusOnName(replacement ?? goalId))
		return null
	}

	// A goal can go while its form is open, from another device or as its day passes. What was typed
	// is shown then, unless the person took it off or finished it here themselves.
	// biome-ignore lint/correctness/useExhaustiveDependencies: only a change to the list matters
	useEffect(() => {
		for (const [goalId, change] of typing.current) {
			let goal = state.goals[goalId]
			// The form carries on with what took its place.
			while (goal?.replacedBy) goal = state.goals[goal.replacedBy]
			if (goal && ['shaping', 'ready', 'agreed', 'split'].includes(goal.status)) continue
			typing.current.delete(goalId)
			if (!goal || isSetAside(wordsOf(change), true)) continue
			const nowhere = goal.status === 'removed' ? 'removed' : 'finished'
			tell([{ goalId: null, title: goal.title, change, instead: { patch: {} }, nowhere }])
		}
	}, [state])
	const stopTyping = (goalId: string) => {
		typing.current.delete(goalId)
		for (const { id } of openSteps(state.goals, goalId)) typing.current.delete(id)
	}

	// From the first version of Nudge's own list, which is only brought over once.
	useEffect(() => {
		if (!notBroughtOver.length) return
		setAsideWords({
			found: notBroughtOver.flatMap((name) => distressIn(name) ?? []),
			words: notBroughtOver,
			others: [],
			isFromBox: true,
			keptTheRest: false,
			isFromBefore: true,
			from: null,
			at: performance.now(),
		})
	}, [notBroughtOver])

	const addLeftOut = (left: LeftOut) => {
		const command = addAgain(left, state, new Date())
		const result = command && flushSync(() => dispatch(command))
		const { pace } = left.change
		if (result?.ok) {
			const added = result.events.find((event) => event.type === 'dumped')?.goals[0]
			// A draft has no place for a pace, so that goes on after.
			if (added && pace) dispatch({ type: 'edit', goalId: added.id, pace, patch: {} })
			setAnnouncement('That’s back on your list.')
			const goalId = added?.id ?? (command?.type === 'edit' ? command.goalId : null)
			if (goalId) setTimeout(() => focusOnName(goalId))
		} else {
			giveBack(wordsIn(left))
			theBox()?.focus()
		}
		putAway(left)
	}

	const reflect = (goalId: string, { note = '', ...rest }: Reflection, retry: boolean) => {
		const { found, words, others, rest: kept } = setAside(note, notMeant.current)
		const save = (note: string) => {
			const reflection = { ...rest, ...(note ? { note } : {}) }
			changeScreen({ type: 'reflect', goalId, reflection, retry })
		}
		if (!found.length) return save(kept)
		// It waits with their words in it, in case Nudge got them wrong.
		showAside({
			found,
			words,
			others: [],
			isFromBox: false,
			keptTheRest: false,
			whenClosed: () => save([kept, ...others].filter(Boolean).join('\n')),
			from: document.activeElement as HTMLElement | null,
		})
	}

	/** Makes a change that swaps the screen, then carries on from whatever is now at the top. */
	const changeScreen = (command: Command) => {
		if (command.type === 'finish') stopTyping(command.goalId)
		const result = flushSync(() => dispatch(command))
		const heading = page.current?.querySelector<HTMLElement>('h1, h2')
		if (!result.ok || !heading) return
		window.scrollTo(0, 0)
		heading.tabIndex = -1
		heading.focus({ preventScroll: true })
	}
	/** Puts back everything that went by, or lets it go. Either way, it isn't brought up again. */
	const lookBackOnAll = (retry: boolean) => {
		for (const { id } of wentBy) dispatch({ type: 'reflect', goalId: id, reflection: {}, retry })
		document.getElementById(FULL_LIST_ID)?.focus({ preventScroll: true })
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
			{aside && (
				<NotForAList
					key={aside.at}
					about={aside.found}
					keptTheRest={aside.keptTheRest}
					hasOthers={aside.others.length > 0}
					isFromBefore={aside.isFromBefore}
					isAgain={aside.words.some((words) => notMeant.current.has(asNotMeant(words)))}
					onPutBack={() => {
						giveBack(aside.others.join('\n'))
						setAsideWords({ ...aside, others: [] })
					}}
					onClose={() => {
						setAsideWords(null)
						aside.from?.focus()
						aside.whenClosed?.()
					}}
					onNotMeant={() => {
						for (const words of aside.words) notMeant.current.add(asNotMeant(words))
						if (aside.isFromBox) giveBack(aside.words.join('\n'))
						setAsideWords(null)
						aside.from?.focus()
					}}
				/>
			)}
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
					anotherWayIn={anotherWayIn(toLookAt[0], state)}
					isResting={toLookAt[0].parentId !== null && isResting(toLookAt[0].parentId, state, now)}
					onSave={(reflection, retry) => reflect(toLookAt[0]?.id ?? '', reflection, retry)}
				/>
			)}

			<WentBy
				names={wentBy.map(({ title }) => shortName(title))}
				onPutBack={() => {
					lookBackOnAll(true)
					setAnnouncement(
						wentBy.length === 1 ? 'It’s back on your list.' : 'They’re back on your list.',
					)
				}}
				onLetGo={() => {
					lookBackOnAll(false)
					setAnnouncement('That’s fine. They’re on Progress if you ever want to look.')
				}}
			/>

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

			{!agreed && !isEmpty && notes.length === 0 && !isAnyDueSoon && (
				<NothingToPick
					resting={bigger
						.filter(({ id }) => isResting(id, state, now))
						.map(({ title }) => shortName(title))}
					fullListHref={`#${FULL_LIST_ID}`}
				/>
			)}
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

			<BrainDump text={thought} onType={setThought} onDump={onDump} ai={ai} first={isEmpty} />

			<QuietProgress today={progress.today} />

			<Everything
				state={state}
				now={now}
				onPick={start}
				onRemove={(goalId) => {
					stopTyping(goalId)
					dispatch({ type: 'remove', goalId })
				}}
				onType={(goalId, change) => {
					if (change) typing.current.set(goalId, change)
					else typing.current.delete(goalId)
				}}
				onEdit={editGoal}
				onComplete={(goalId) => {
					stopTyping(goalId)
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
