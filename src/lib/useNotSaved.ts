import { useEffect, useMemo, useState } from 'react'
import { whatIsNotSaved } from '@/core/notSaved'
import type { NudgeEvent, NudgeState } from '@/core/types'

/** The goals someone has already been told about, so that a later visit doesn't raise it afresh. */
const TOLD_KEY = 'nudge_told_v1'

function readTold(): string[] {
	try {
		const told = JSON.parse(localStorage.getItem(TOLD_KEY) ?? '[]')
		return Array.isArray(told) ? told : []
	} catch {
		return []
	}
}

function keepTold(goalIds: string[]) {
	try {
		localStorage.setItem(TOLD_KEY, JSON.stringify(goalIds))
	} catch {
		// Full or blocked: they're told again next time, which does no harm.
	}
}

/** What the server wouldn't take, in words, and whether that's news. */
export function useNotSaved(changes: NudgeEvent[], state: NudgeState) {
	const [told, setTold] = useState(readTold)
	const notSaved = useMemo(() => whatIsNotSaved(changes, state), [changes, state])

	useEffect(() => {
		if (notSaved) keepTold(notSaved.goalIds)
	}, [notSaved])

	return {
		notSaved: notSaved && {
			what: notSaved.what,
			otherwise: notSaved.isNew
				? 'If it won’t go, add it again in other words, then remove this one.'
				: 'If it won’t go, make the change again.',
			isNews: notSaved.goalIds.some((id) => !told.includes(id)),
		},
		understood: () => setTold(notSaved?.goalIds ?? []),
	}
}
