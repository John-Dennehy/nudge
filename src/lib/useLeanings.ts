import { useMemo } from 'react'
import { leaningsFrom } from '@/core/leanings'
import type { NudgeEvent, NudgeState } from '@/core/types'

/** How often to look again at what they've picked, as older choices slowly count for less. */
const LOOK_AGAIN_MS = 60 * 60_000

/** What they tend to pick first. The same on every screen, so what's said about it is what's shown. */
export function useLeanings(events: readonly NudgeEvent[], state: NudgeState, now: Date) {
	const hour = Math.floor(now.getTime() / LOOK_AGAIN_MS)
	return useMemo(
		() => leaningsFrom(events, state, new Date(hour * LOOK_AGAIN_MS)),
		[events, state, hour],
	)
}
