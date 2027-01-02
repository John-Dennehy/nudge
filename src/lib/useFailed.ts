import {
	ALL_BACK,
	ALL_GONE,
	afterFailing,
	failedToLookAt,
	type GoOn,
	kindWords,
} from '@/core/afterFailing'
import { isNotForAList, setAside } from '@/core/distress'
import { failedLine, halfSaidLine, isHalfSaid } from '@/core/failedLine'
import { listGoals } from '@/core/journal'
import type { GotInTheWay, Reflection } from '@/core/types'
import { keep, keptNow } from './keptHere'
import type { useDoing } from './useDoing'
import type { useJournal } from './useJournal'
import { useKept } from './useKept'
import type { useLookingBack } from './useLookingBack'
import type { useUndo } from './useUndo'

interface Options {
	journal: ReturnType<typeof useJournal>
	undoing: ReturnType<typeof useUndo>
	doing: ReturnType<typeof useDoing>
	lookingBack: ReturnType<typeof useLookingBack>
	startOfToday: Date
	announce: (words: string) => void
}

/** What each reason leads to. */
const LEADS_TO: Record<GotInTheWay, GoOn> = {
	'too-big': 'smaller',
	'too-tired': 'again',
	distracted: 'again',
	'not-wanted': 'let-go',
}

/** What failed, and what comes next: its own two screens, and one line above the notes. */
export function useFailed(options: Options) {
	const { journal, undoing, doing, lookingBack, startOfToday, announce } = options
	const { state } = journal
	const { about, notToday } = useKept()
	const today = startOfToday.toDateString()

	const halfSaid = listGoals(
		state,
		(goal) => isHalfSaid(goal, lookingBack.noteFor(goal.id), state) && !isNotForAList(goal, state),
	)
	const toLookAt = failedToLookAt(state)
	// One line at a time. What they were in the middle of saying comes first.
	const first = halfSaid[0] ?? toLookAt[0]
	const isWaiting = first !== undefined && notToday !== today

	const isShown = doing.screen === 'failed' || doing.screen === 'why'
	const goal = isShown && about ? state.goals[about] : undefined

	const goOn = (goalId: string, how: GoOn, { note, ...rest }: Reflection = {}) =>
		lookingBack.checkNote(note ?? '', (note) => {
			const reflection = lookingBack.withTheirs(goalId, { ...rest, ...(note ? { note } : {}) })
			doing.goHome(() => {
				undoing.undoably(goalId, () =>
					journal.dispatch({ type: 'reflect', goalId, reflection, goOn: how }),
				)
				lookingBack.forget(goalId)
			})
			const now = journal.stateNow()
			const after = now.goals[goalId]
			if (after?.reflection) announce(kindWords(after, after.reflection, now))
		})

	/** Words half written about one of them are saved with the answer, unless Nudge should ask first. */
	const halfWritten = (goalId: string): Reflection => {
		const note = lookingBack.noteFor(goalId).trim()
		const isFine = note && !setAside(note, new Set(keptNow().notMeant)).found.length
		return isFine ? { note } : {}
	}
	const all = (how: GoOn) => {
		doing.goHome(() =>
			undoing.undoablyAll(
				toLookAt.map(({ id }) => id),
				(goalId) => {
					const reflection = halfWritten(goalId)
					journal.dispatch({ type: 'reflect', goalId, reflection, goOn: how })
					if (reflection.note) lookingBack.forget(goalId)
				},
			),
		)
		announce(how === 'let-go' ? ALL_GONE : ALL_BACK)
	}

	return {
		goal,
		words: goal && afterFailing(goal, state),
		note: goal ? lookingBack.noteFor(goal.id) : '',
		typeNote: (note: string) => goal && lookingBack.typeNote(goal.id, note),
		goOn: (how: GoOn) => goal && goOn(goal.id, how, { note: lookingBack.noteFor(goal.id) }),
		/** Anything half written goes with it, as it's about the go they've had. */
		tryNow: () =>
			goal &&
			lookingBack.checkNote(lookingBack.noteFor(goal.id), (note) =>
				doing.tryNow(() => {
					undoing.undoably(goal.id, () =>
						journal.dispatch({
							type: 'reflect',
							goalId: goal.id,
							reflection: note ? { note } : {},
							goOn: 'now',
						}),
					)
					lookingBack.forget(goal.id)
				}),
			),
		/** "It was something else". */
		askWhy: () => goal && doing.askWhy(goal.id),
		because: (why: GotInTheWay) =>
			goal && goOn(goal.id, LEADS_TO[why], { why, note: lookingBack.noteFor(goal.id) }),
		inTheirWords: () => goal && goOn(goal.id, 'again', { note: lookingBack.noteFor(goal.id) }),

		/** What to say above the notes. Empty if nothing is waiting, or they've said "Not now" today. */
		line: !isWaiting
			? ''
			: halfSaid[0]
				? halfSaidLine(halfSaid[0], state)
				: failedLine(toLookAt, state),
		about: (halfSaid.length ? 'halfSaid' : toLookAt.length > 1 ? 'several' : 'one') as
			| 'halfSaid'
			| 'several'
			| 'one',
		look: () => first && doing.lookAtFailed(first.id, halfSaid.length > 0),
		putAllBack: () => all('again'),
		letAllGo: () => all('let-go'),
		notNow: () => keep(() => ({ notToday: today })),
	}
}
