import { useEffect, useRef, useState } from 'react'
import { planChecks } from '@/core/checking'
import { listGoals } from '@/core/journal'
import { type Piece, type Read, readDump } from '@/core/untangle'
import { keep, keptNow, withoutWords } from './keptHere'
import { nextPaint } from './nextPaint'
import { takeEarlyDone } from './starting'
import { untangleDump } from './untangleDump'
import type { useAside } from './useAside'
import type { useJournal } from './useJournal'
import { useKept } from './useKept'

interface Options {
	journal: ReturnType<typeof useJournal>
	aside: ReturnType<typeof useAside>
	/** Shows the first of these to check, with the movement that goes with it. */
	startChecking: (screens: string[][]) => void
	/** Drops the step that Back would have gone to from the box. */
	leaveBox: () => void
	announce: (words: string) => void
}

/** What's being read. It's out here as a look at another page mustn't stop it, or start it twice. */
let reading: { said: string; read: Read; pieces: Promise<Piece[]> } | null = null

const TOO_LONG =
	'That’s too long for one thing (over 4,000 letters), so it’s still here. On a few lines, it’ll fit.'

const both = (one: string, other: string) => [one, other].filter((words) => words.trim()).join('\n')

/** The box for new thoughts. Nothing happens to them until the person says they're done. */
export function useTippingOut({ journal, aside, startChecking, leaveBox, announce }: Options) {
	const { dispatch, calibration, ai } = journal
	const { isReading } = useKept()
	const [news, setNews] = useState('')
	const isHere = useRef(true)

	const type = (thought: string) => {
		setNews('')
		// Someone who has started isn't moved on by a list that arrives meanwhile.
		keep(() => ({ thought, screen: 'typing' }), { isTyping: true })
	}

	/** Puts what was read on the list, once it's all in. */
	const finish = async () => {
		if (!reading) return
		const { said, read } = reading
		const pieces = await reading.pieces
		// They're on another page. It waits there until they're back.
		if (!isHere.current || reading?.said !== said) return
		reading = null

		const ids = new Set<string>()
		const left = [...read.tooLong]
		let problem = ''
		for (const { text, drafts } of pieces) {
			const result = problem ? null : dispatch({ type: 'dump', text, drafts })
			if (result?.ok)
				for (const event of result.events)
					if (event.type === 'dumped')
						for (const { id, parentId } of event.goals) if (!parentId) ids.add(id)
			if (result && !result.ok) problem = result.message
			if (problem) left.push(text)
		}
		const isAside = read.found.length > 0
		if (!pieces.length && !isAside && !left.length) {
			problem = 'There was nothing to untangle there.'
			left.push(said)
		}
		const isStuck = left.length > 0
		if (isStuck) setNews(problem || TOO_LONG)
		else if (ids.size && isAside) aside.keptTheRest()
		keep(({ thought }) => ({
			thought: both(left.join('\n'), withoutWords(thought, said)),
			isReading: false,
		}))
		if (!ids.size) return
		announce(ids.size === 1 ? 'Got it: one thing.' : `Untangled into ${ids.size} separate things.`)
		if (isStuck) return
		// With the panel open, this is no time for questions. What's on the list works as it is.
		if (isAside) {
			keep(() => ({ screen: null, checking: null }))
			return leaveBox()
		}
		const goals = listGoals(journal.stateNow(), ({ id }) => ids.has(id))
		startChecking(planChecks(goals, new Date()))
	}

	const start = () => {
		const said = keptNow().thought.trim()
		const options = { now: new Date(), comfortMinutes: calibration.comfortMinutes }
		const read = readDump(said, options, new Set(keptNow().notMeant))
		const { found, words, others, typed, rest } = read
		if (found.length) {
			// What isn't for a list leaves the box now, as the panel is all there is to say about it.
			const left = [rest, ...read.tooLong.filter((each) => !rest.includes(each))].join('\n').trim()
			keep(({ thought }) => ({ thought: both(left, withoutWords(thought, said)) }))
			aside.show({ found, words, others, typed, keptTheRest: false })
			reading = { said: left, read, pieces: untangleDump(read.pieces, calibration, ai) }
		} else reading = { said, read, pieces: untangleDump(read.pieces, calibration, ai) }
	}

	const done = async () => {
		if (keptNow().isReading) return
		if (!keptNow().thought.trim()) return setNews('Nothing there yet. No rush.')
		setNews('')
		keep(() => ({ isReading: true }), { isTyping: true })
		// Reading can hold up a slow phone for a moment, so what they pressed shows that first.
		await nextPaint()
		try {
			start()
			await finish()
		} catch (error) {
			reading = null
			keep(() => ({ isReading: false }))
			throw error
		}
	}

	// biome-ignore lint/correctness/useExhaustiveDependencies: only when this shows
	useEffect(() => {
		isHere.current = true
		if (takeEarlyDone()) void done()
		else void finish()
		return () => {
			isHere.current = false
		}
	}, [])

	return { isReading, news, type, done }
}
