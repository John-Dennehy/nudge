import { useMemo } from 'react'
import { leaningsFrom, NO_LEANINGS } from '@/core/leanings'
import type { NudgeEvent, NudgeState } from '@/core/types'

/** How often to look again at what they've picked, as older choices slowly count for less. */
const LOOK_AGAIN_MS = 60 * 60_000

/**
 * What they tend to pick first. The same on every screen, so what's said about it is what's shown.
 * Nothing is worked out while it isn't needed.
 */
export function useLeanings(
	events: readonly NudgeEvent[],
	state: NudgeState,
	now: Date,
	isNeeded = true,
) {
	const hour = Math.floor(now.getTime() / LOOK_AGAIN_MS)
	return useMemo(
		() => (isNeeded ? leaningsFrom(events, state, new Date(hour * LOOK_AGAIN_MS)) : NO_LEANINGS),
		[events, state, hour, isNeeded],
	)
}
