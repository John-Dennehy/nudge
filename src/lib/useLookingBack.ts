import { useEffect, useState } from 'react'
import { bothReflections } from '@/core/crossed'
import type { Command } from '@/core/decide'
import { saysPlainly, setAside } from '@/core/distress'
import { doneToAskAbout } from '@/core/doneToAskAbout'
import { isOpen, listGoals } from '@/core/journal'
import type { Goal } from '@/core/types'
import { GONE_MS, keep, keptNow, type LookingBack } from './keptHere'
import type { useAside } from './useAside'
import type { useJournal } from './useJournal'
import { useKept } from './useKept'

interface Options {
	journal: ReturnType<typeof useJournal>
	aside: ReturnType<typeof useAside>
	/** Makes a change that swaps the screen, then carries on from whatever is now at the top. */
	changeScreen: (command: Command) => void
	startOfToday: Date
}

const NOT_ANSWERED: LookingBack = { reflection: {} }

const isResult = ({ status }: Goal) => status === 'succeeded' || status === 'failed'

/**
 * Questions on how something went, and the answers until they're saved. That's the form for what's
 * done, and the words someone can add about what failed (useFailed.ts). If the same questions are
 * answered on another device first, a note that's half written here stays until it's saved too.
 */
export function useLookingBack({ journal, aside, changeScreen, startOfToday }: Options) {
	const { state, tell, status } = journal
	const { lookingBack } = useKept()
	const done = doneToAskAbout(state)

	const noteFor = (goalId: string) => lookingBack[goalId]?.reflection.note ?? ''
	const halfWritten = listGoals(
		state,
		(goal) =>
			goal.status === 'succeeded' &&
			!goal.isClosed &&
			noteFor(goal.id).trim() !== '' &&
			!done.includes(goal),
	)
	/** The one they asked to answer about. */
	const [asked, setAsked] = useState<string | null>(null)
	// None of it comes up by itself. It waits to be asked about.
	const goals = [...halfWritten, ...done]
		.filter(({ id }) => lookingBack[id])
		.sort((a, b) => Number(b.id === asked) - Number(a.id === asked))
	const [goal] = goals
	const latest = done.find(({ id }) => !lookingBack[id])
	const isFromToday = Date.parse(latest?.finishedAt ?? '') >= startOfToday.getTime()

	const forget = (goalId: string) =>
		keep((before) => ({ lookingBack: { ...before.lookingBack, [goalId]: undefined } }))

	const moveTo = (from: string, to: string) =>
		keep(({ lookingBack: { [from]: looking, ...others } }) => ({
			lookingBack: { ...others, [to]: others[to] ?? looking },
		}))

	// Answers about things on a list this browser has since left.
	useEffect(() => {
		if (status !== 'saved') return
		const here = Object.entries(lookingBack).filter(([id, looking]) => looking && state.goals[id])
		if (here.length === Object.values(lookingBack).filter(Boolean).length) return
		const timer = setTimeout(() => keep(() => ({ lookingBack: Object.fromEntries(here) })), GONE_MS)
		return () => clearTimeout(timer)
	}, [lookingBack, state, status])

	// What it was about has come off the list, so there's nowhere to save the note.
	useEffect(() => {
		if (status === 'loading') return
		for (const [goalId, looking] of Object.entries(lookingBack)) {
			const about = state.goals[goalId]
			const note = looking?.reflection.note?.trim()
			// The list may not have loaded, or may still be catching up.
			if (!looking || !about || (isResult(about) && !about.isClosed)) continue
			// An undo: the answers go with it, and wait there for when it's finished after all.
			if (about.isUndone && about.replacedBy) {
				moveTo(goalId, about.replacedBy)
				continue
			}
			if (isOpen(about)) continue
			const isForAList = note && !setAside(note, new Set(keptNow().notMeant)).found.length
			if (isForAList && !saysPlainly(about.title)) {
				const nothing = { patch: {} }
				const { title } = about
				tell([{ goalId: null, title, change: nothing, note, instead: nothing, nowhere: 'noRoom' }])
			}
			forget(goalId)
		}
	})

	/**
	 * Checks words about how something went before they're saved. Any that the help panel holds back
	 * wait there, in case Nudge got them wrong, and `finish` is only given the rest.
	 */
	const checkNote = (note: string, finish: (note: string) => void) => {
		const notMeant = new Set(keptNow().notMeant)
		const { found, words, others, rest: kept } = setAside(note, notMeant)
		if (!found.length) return finish(kept)
		aside.show({
			found,
			words,
			others: [],
			typed: null,
			keptTheRest: false,
			whenClosed: () => finish([kept, ...others].filter(Boolean).join('\n')),
		})
	}
	/** With what was said on another device meanwhile. */
	const withTheirs = (goalId: string, reflection: LookingBack['reflection']) => {
		const there = journal.stateNow().goals[goalId]?.reflection
		return there ? bothReflections(reflection, there) : reflection
	}

	const save = (reflection: LookingBack['reflection']) => {
		if (!goal) return
		const { note = '', ...rest } = reflection
		checkNote(note, (note) => {
			forget(goal.id)
			const mine = { ...rest, ...(note ? { note } : {}) }
			changeScreen({ type: 'reflect', goalId: goal.id, reflection: withTheirs(goal.id, mine) })
		})
	}

	const answerFor = (goalId: string, { reflection }: LookingBack) =>
		keep((before) => ({ lookingBack: { ...before.lookingBack, [goalId]: { reflection } } }), {
			isTyping: true,
		})

	return {
		/** Something done today that they could say more about, if they want to. */
		mayAskAbout: (isFromToday && latest) || null,
		askAbout: (goalId: string) => {
			setAsked(goalId)
			keep((before) => ({
				lookingBack: { ...before.lookingBack, [goalId]: NOT_ANSWERED },
			}))
		},
		goal,
		waiting: goals.length - 1,
		answers: (goal && lookingBack[goal.id]) ?? NOT_ANSWERED,
		answer: (reflection: LookingBack['reflection']) => goal && answerFor(goal.id, { reflection }),
		save,

		/** Their own words about something that failed. */
		noteFor,
		typeNote: (goalId: string, note: string) => answerFor(goalId, { reflection: { note } }),
		checkNote,
		withTheirs,
		forget,
	}
}
