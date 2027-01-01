import { useRouter } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'

/** Which screen of checking a step in the browser's history is for. */
export interface CheckingAt {
	place: number
	fixing: string | null
}

declare module '@tanstack/react-router' {
	interface HistoryState {
		/** `depth` is how many steps back home is. */
		checking?: CheckingAt & { depth: number }
	}
}

/**
 * Gives each screen of checking a step of its own in the browser's history, so that the phone's Back
 * button goes to the one before rather than out of Nudge. `onArrive` gets null for home.
 */
export function useBackSteps(onArrive: (at: CheckingAt | null) => void) {
	const { history } = useRouter()
	const arrive = useRef(onArrive)
	useEffect(() => {
		arrive.current = onArrive
	})
	useEffect(
		() =>
			history.subscribe(({ location, action }) => {
				const isBackOrForward = action.type !== 'PUSH' && action.type !== 'REPLACE'
				if (isBackOrForward && location.pathname === '/')
					arrive.current(location.state.checking ?? null)
			}),
		[history],
	)
	const at = () => history.location.state.checking
	return {
		at,
		push: (next: CheckingAt) =>
			history.push('/', { checking: { ...next, depth: (at()?.depth ?? 0) + 1 } }),
		replace: (next: CheckingAt) =>
			history.replace('/', { checking: { ...next, depth: at()?.depth ?? 0 } }),
		back: () => history.back(),
		/** Drops the steps of checking, so that Back from home is out of Nudge, as ever. */
		leave: () => {
			const depth = at()?.depth
			if (depth) history.go(-depth)
		},
	}
}
