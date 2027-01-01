import { useRouter } from '@tanstack/react-router'
import { useEffect, useRef } from 'react'
import type { DoingScreen } from './keptHere'

/** Which screen of checking a step in the browser's history is for. */
export interface CheckingAt {
	place: number
	fixing: string | null
}

/** From starting something to stopping for now, and what it's about. */
export interface DoingAt {
	doing: DoingScreen
	goalId: string | null
}

type Somewhere = 'typing' | CheckingAt | DoingAt
/** Where a step in the browser's history leads: one of those, or home. */
export type Step = Somewhere | null

export const isDoingAt = (step: Step): step is DoingAt =>
	step !== null && step !== 'typing' && 'doing' in step

declare module '@tanstack/react-router' {
	interface HistoryState {
		/** `depth` is how many steps back home is. */
		nudge?: { step: Somewhere; depth: number }
	}
}

/**
 * Gives every screen but home a step of its own in the browser's
 * history, so that the phone's Back button goes to the one before rather than out of Nudge.
 */
export function useBackSteps(onArrive: (at: Step) => void) {
	const { history } = useRouter()
	useEffect(
		() => () => {
			window.history.scrollRestoration = 'auto'
		},
		[],
	)
	const arrive = useRef(onArrive)
	useEffect(() => {
		arrive.current = onArrive
	})
	useEffect(
		() =>
			history.subscribe(({ location, action }) => {
				const isBackOrForward = action.type !== 'PUSH' && action.type !== 'REPLACE'
				if (isBackOrForward && location.pathname === '/')
					arrive.current(location.state.nudge?.step ?? null)
			}),
		[history],
	)
	const here = () => history.location.state.nudge
	const depth = () => here()?.depth ?? 0
	const at = (): CheckingAt | null => {
		const step = here()?.step
		return step && step !== 'typing' && !isDoingAt(step) ? step : null
	}
	const replace = (step: CheckingAt | DoingAt) =>
		history.replace('/', { nudge: { step, depth: depth() } })
	const push = (step: Somewhere) => {
		// Every screen starts at its top. Otherwise the browser puts back how far down the list they'd
		// been, after Nudge has gone back to the notes.
		window.history.scrollRestoration = 'manual'
		// Otherwise it's rolled into whatever came just before, as one step.
		history.flush()
		history.push('/', { nudge: { step, depth: depth() + 1 } })
	}
	return {
		/** Whether this is one of these steps at all. */
		isOnOne: () => here() !== undefined,
		at,
		push,
		replace,
		/** The next screen of doing takes the place of the one before, so that Back is always home. */
		showDoing: (step: DoingAt) => (isDoingAt(here()?.step ?? null) ? replace(step) : push(step)),
		/** The first screen of checking takes the place of the box, so that Back from it is home. */
		start: (step: CheckingAt) => (here()?.step === 'typing' ? replace(step) : push(step)),
		/**
		 * From a form to the card it was opened from. If the form came first, as after a look at
		 * another page, going back would be out of Nudge, so the card takes its place.
		 */
		closeForm: (card: CheckingAt) => {
			if (at()?.fixing && depth() > 0) history.back()
			else replace(card)
		},
		/** Drops all of these steps, so that Back from home is out of Nudge, as ever. */
		leave: () => {
			if (depth() > 0) history.go(-depth())
		},
	}
}
