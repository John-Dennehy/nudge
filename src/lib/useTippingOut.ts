import { useEffect, useState } from 'react'
import { planChecks } from '@/core/checking'
import { listGoals } from '@/core/journal'
import { readDump } from '@/core/untangle'
import { takeEarlyDone } from './earlyDone'
import { keep, keptNow } from './keptHere'
import { untangleDump } from './untangleDump'
import type { useAside } from './useAside'
import type { useJournal } from './useJournal'

interface Options {
	journal: ReturnType<typeof useJournal>
	aside: ReturnType<typeof useAside>
	/** Swaps what's on the screen, with the movement that goes with it. */
	swapScreen: (change: () => void) => void
	announce: (words: string) => void
}

/** The box for new thoughts. Nothing happens to them until the person says they're done. */
export function useTippingOut({ journal, aside, swapScreen, announce }: Options) {
	const { dispatch, calibration, ai } = journal
	const [isReading, setIsReading] = useState(false)
	const [news, setNews] = useState('')

	const type = (thought: string) => {
		setNews('')
		// Someone who has started isn't moved on by a list that arrives meanwhile.
		keep(() => ({ thought, screen: 'typing' }), { isTyping: true })
	}

	const read = async () => {
		const said = keptNow().thought
		if (!said.trim()) return setNews('Nothing there yet. No rush.')
		const options = { now: new Date(), comfortMinutes: calibration.comfortMinutes }
		const read = readDump(said.trim(), options, new Set(keptNow().notMeant))
		const { found, words, others, typed, rest: text } = read
		const isAside = found.length > 0
		if (isAside) {
			keep(() => ({ thought: text }))
			aside.show({ found, words, others, typed, keptTheRest: false })
			if (!read.drafts.length) return
		}
		const drafts = await untangleDump(read, calibration, ai)
		const result = dispatch({ type: 'dump', text, drafts })
		if (!result.ok) return setNews(result.message)

		const added = result.events.flatMap((event) => (event.type === 'dumped' ? event.goals : []))
		const ids = new Set(added.filter(({ parentId }) => !parentId).map(({ id }) => id))
		const goals = listGoals(journal.stateNow(), ({ id }) => ids.has(id))
		announce(
			drafts.length === 1
				? 'Got it: one thing.'
				: `Untangled into ${drafts.length} separate things.`,
		)
		// With the panel open, this is no time for questions. What's on the list works as it is.
		if (isAside) {
			keep(() => ({ thought: '', screen: null, checking: null }))
			aside.keptTheRest()
			return
		}
		const screens = planChecks(goals, new Date())
		swapScreen(() =>
			keep(() => ({
				thought: '',
				screen: 'checking',
				checking: { screens, fixing: null, again: null },
			})),
		)
	}

	const done = async () => {
		if (isReading) return
		setIsReading(true)
		try {
			await read()
		} finally {
			setIsReading(false)
		}
	}

	// biome-ignore lint/correctness/useExhaustiveDependencies: only for a press before this started
	useEffect(() => {
		if (takeEarlyDone()) void done()
	}, [])

	return { isReading, news, type, done }
}
