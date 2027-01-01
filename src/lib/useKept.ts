import { useEffect, useSyncExternalStore } from 'react'
import { keptNow, NOTHING_KEPT, onKept, openKept } from './keptHere'

/** What's half typed, and where the person had got to. Change it with `keep`. */
export function useKept() {
	useEffect(openKept, [])
	return useSyncExternalStore(onKept, keptNow, () => NOTHING_KEPT)
}
