import {
	ALL_BACK,
	ALL_GONE,
	afterFailing,
	canLookAt,
	failedToLookAt,
	type GoOn,
	isGentle,
	kindWords,
} from '@/core/afterFailing'
import { listGoals } from '@/core/journal'
import { shortName } from '@/core/shortName'
import type { GotInTheWay, Reflection } from '@/core/types'
import { keep } from './keptHere'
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

	// Words half written here are never left behind, even if it was answered on another device.
	const halfSaid = listGoals(
		state,
		(goal) =>
			goal.status === 'failed' &&
			!goal.isClosed &&
			lookingBack.noteFor(goal.id).trim() !== '' &&
			!canLookAt(goal, state),
	)
	const toLookAt = [...halfSaid, ...failedToLookAt(state)]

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

	const all = (how: GoOn) => {
		doing.goHome(() =>
			undoing.undoablyAll(
				toLookAt.map(({ id }) => id),
				(goalId) => journal.dispatch({ type: 'reflect', goalId, reflection: {}, goOn: how }),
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
		/** "It was something else". */
		askWhy: () => goal && doing.askWhy(goal.id),
		because: (why: GotInTheWay) =>
			goal && goOn(goal.id, LEADS_TO[why], { why, note: lookingBack.noteFor(goal.id) }),
		inTheirWords: () => goal && goOn(goal.id, 'again', { note: lookingBack.noteFor(goal.id) }),

		/** What to say above the notes, unless they've said "Not now" today. Empty if nothing is waiting. */
		names:
			notToday === today && !halfSaid.length ? [] : toLookAt.map(({ title }) => shortName(title)),
		/** With just one, whether its name is a hard one. */
		isGentle: toLookAt[0] !== undefined && isGentle(toLookAt[0], state),
		look: () => toLookAt[0] && doing.lookAtFailed(toLookAt[0].id, halfSaid.length > 0),
		putAllBack: () => all('again'),
		letAllGo: () => all('let-go'),
		notNow: () => keep(() => ({ notToday: today })),
	}
}
