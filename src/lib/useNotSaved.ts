import { useEffect, useMemo, useState } from 'react'
import { type NotSavedYet, whatIsNotSaved } from '@/core/notSaved'
import type { WhyRefused } from '@/core/refusals'
import type { NudgeEvent, NudgeState } from '@/core/types'

/**
 * The changes someone has already been told about, so that a later visit doesn't raise them afresh.
 * Not the goals: once one has saved, trouble with another change to the same goal is news.
 */
const TOLD_KEY = 'nudge_told_v1'

function readTold(): string[] {
	try {
		const told = JSON.parse(localStorage.getItem(TOLD_KEY) ?? '[]')
		return Array.isArray(told) ? told : []
	} catch {
		return []
	}
}

function keepTold(changeIds: string[]) {
	try {
		localStorage.setItem(TOLD_KEY, JSON.stringify(changeIds))
	} catch {
		// Full or blocked: they're told again next time, which does no harm.
	}
}

type Kind = NotSavedYet['kind']

const NOTHING_TO_DO = 'There’s nothing you need to do.'

/** What they can do themselves, when the server didn't say what was wrong. */
const OTHERWISE: Record<Kind, string> = {
	new: 'If it won’t go, add it again in other words, then remove this one.',
	change: 'If it won’t go, make the change again.',
	ranOut: NOTHING_TO_DO,
}

/** Why the server wouldn't take it, and what happens next or what they can do about it. */
const BECAUSE: Record<WhyRefused, (kind: Kind) => string> = {
	clockAhead: (kind) =>
		`This device’s clock was ahead, so it’s dated in the future. Nudge will save it by itself when that time comes. ${kind === 'ranOut' ? NOTHING_TO_DO : 'Put the clock right, and anything new will save straight away.'}`,
	full: () =>
		'Your list has had as many changes as Nudge can hold. You can download it all from your progress page, then start afresh.',
	tooBig: (kind) =>
		kind === 'new'
			? 'There’s too much in it to save in one go. Add it again in smaller pieces, then remove this one.'
			: 'There’s too much in it to save in one go. Make the change again with fewer words.',
	doesNotFit: (kind) =>
		`It may only need the newest Nudge: reload this page and it’ll try again. ${OTHERWISE[kind]}`,
}

function whatNext(kind: Kind, why: WhyRefused | undefined): string {
	if (why) return BECAUSE[why](kind)
	return `Nudge will try again next time you open it. ${OTHERWISE[kind]}`
}

/** What the server wouldn't take, in words, and whether that's news. */
export function useNotSaved(
	changes: NudgeEvent[],
	whyRefused: ReadonlyMap<string, WhyRefused>,
	state: NudgeState,
) {
	const [told, setTold] = useState(readTold)
	const notSaved = useMemo(() => whatIsNotSaved(changes, state), [changes, state])

	useEffect(() => {
		if (notSaved) keepTold(notSaved.changeIds)
	}, [notSaved])

	// One reason is only given if it's true of everything being told about.
	const reasons = new Set(notSaved?.changeIds.map((id) => whyRefused.get(id)))
	const why = reasons.size === 1 ? [...reasons][0] : undefined

	return {
		notSaved: notSaved && {
			what: notSaved.what,
			about: notSaved.changeIds.join(),
			whatNext: whatNext(notSaved.kind, why),
			isOnlyEarly: why === 'clockAhead',
			isNews: notSaved.changeIds.some((id) => !told.includes(id)),
		},
		understood: () => setTold(notSaved?.changeIds ?? []),
	}
}
