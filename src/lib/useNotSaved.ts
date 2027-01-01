import { useEffect, useMemo, useState } from 'react'
import { whatIsNotSaved } from '@/core/notSaved'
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

/** What they can do themselves. */
const OTHERWISE = {
	new: 'If it won’t go, add it again in other words, then remove this one.',
	change: 'If it won’t go, make the change again.',
	ranOut: 'There’s nothing you need to do.',
}

/** What the server wouldn't take, in words, and whether that's news. */
export function useNotSaved(changes: NudgeEvent[], state: NudgeState) {
	const [told, setTold] = useState(readTold)
	const notSaved = useMemo(() => whatIsNotSaved(changes, state), [changes, state])

	useEffect(() => {
		if (notSaved) keepTold(notSaved.changeIds)
	}, [notSaved])

	return {
		notSaved: notSaved && {
			what: notSaved.what,
			about: notSaved.changeIds.join(),
			otherwise: OTHERWISE[notSaved.kind],
			isNews: notSaved.changeIds.some((id) => !told.includes(id)),
		},
		understood: () => setTold(notSaved?.changeIds ?? []),
	}
}
