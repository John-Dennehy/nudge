import { useEffect, useState } from 'react'
import { bothReflections } from '@/core/crossed'
import type { Command } from '@/core/decide'
import { saysPlainly, setAside } from '@/core/distress'
import { isOpen, listGoals } from '@/core/journal'
import { missesToShow } from '@/core/misses'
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

const NOT_ANSWERED: LookingBack = { reflection: {}, wantsRetry: true }

const isResult = ({ status }: Goal) => status === 'succeeded' || status === 'failed'

/**
 * Questions on how something went, and the answers until they're saved. If the same questions are
 * answered on another device first, a note that's half written here stays until it's saved too.
 */
export function useLookingBack({ journal, aside, changeScreen, startOfToday }: Options) {
	const { state, tell, status } = journal
	const { lookingBack } = useKept()
	const { toLookAt, wentBy } = missesToShow(state)

	const hasNote = ({ id }: Goal) => Boolean(lookingBack[id]?.reflection.note?.trim())
	const isWaiting = (goal: Goal) => toLookAt.includes(goal)
	const halfWritten = listGoals(
		state,
		(goal) => isResult(goal) && !goal.isClosed && hasNote(goal) && !isWaiting(goal),
	)
	/** The one they asked to answer about. */
	const [asked, setAsked] = useState<string | null>(null)
	// A miss comes up by itself. Something that went well never does: it waits to be asked about.
	const goals = [...halfWritten, ...toLookAt]
		.filter(({ id, status }) => status === 'failed' || lookingBack[id])
		.sort((a, b) => Number(b.id === asked) - Number(a.id === asked))
	const [goal] = goals
	const latestWin = toLookAt
		.filter(({ id, status }) => status === 'succeeded' && !lookingBack[id])
		.reduce<Goal | null>(
			(best, each) => ((each.finishedAt ?? '') > (best?.finishedAt ?? '') ? each : best),
			null,
		)
	const isFromToday = Date.parse(latestWin?.finishedAt ?? '') >= startOfToday.getTime()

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

	const save = (reflection: LookingBack['reflection'], wantsRetry: boolean) => {
		if (!goal) return
		const { note = '', ...rest } = reflection
		const notMeant = new Set(keptNow().notMeant)
		const { found, words, others, rest: kept } = setAside(note, notMeant)
		const finish = (note: string) => {
			const now = journal.stateNow().goals[goal.id]
			const mine = { ...rest, ...(note ? { note } : {}) }
			const both = now?.reflection ? bothReflections(mine, now.reflection) : mine
			// If it was answered elsewhere, a fresh try was settled there as well.
			const retry = wantsRetry && !now?.reflection
			forget(goal.id)
			changeScreen({ type: 'reflect', goalId: goal.id, reflection: both, retry })
		}
		if (!found.length) return finish(kept)
		// It waits with their words in it, in case Nudge got them wrong.
		aside.show({
			found,
			words,
			others: [],
			typed: null,
			keptTheRest: false,
			whenClosed: () => finish([kept, ...others].filter(Boolean).join('\n')),
		})
	}

	return {
		/** Something done today that they could say more about, if they want to. */
		mayAskAbout: isFromToday ? latestWin : null,
		askAbout: (goalId: string) => {
			setAsked(goalId)
			keep((before) => ({
				lookingBack: { ...before.lookingBack, [goalId]: NOT_ANSWERED },
			}))
		},
		goal,
		waiting: goals.length - 1,
		answers: (goal && lookingBack[goal.id]) ?? NOT_ANSWERED,
		answer: (change: Partial<LookingBack>) => {
			if (!goal) return
			keep(
				(before) => ({
					lookingBack: {
						...before.lookingBack,
						[goal.id]: { ...NOT_ANSWERED, ...before.lookingBack[goal.id], ...change },
					},
				}),
				{ isTyping: true },
			)
		},
		save,
		wentBy,
	}
}
