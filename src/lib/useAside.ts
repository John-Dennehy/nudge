import { useEffect, useRef, useSyncExternalStore } from 'react'
import { asNotMeant, type Distress, setAside } from '@/core/distress'
import type { Draft } from '@/core/untangle'
import { forgetStored, giveBack, keep, keptNow } from './keptHere'

/** Words that aren't for a list. They're only ever here, and gone once the panel is closed. */
export interface Aside {
	found: Distress[]
	words: string[]
	/** Left off too, to be safe, until the person asks for them back. */
	others: string[]
	/** What to give back to the box if Nudge got it wrong. Null if the words are still where they were. */
	typed: string | null
	/** True once everything else they wrote is on the list. */
	keptTheRest: boolean
	/** True for what was on the first version's list, rather than typed just now. */
	isFromBefore?: true
	/** For what has to wait until the panel closes. */
	whenClosed?: () => void
	/** Where the keyboard goes back to. */
	from: HTMLElement | null
	/** Tells one time from the next. */
	at: number
}

/**
 * It outlasts the page, so that a look at Progress doesn't take away the numbers to ring. Only ever
 * in memory: what it says about not being saved has to stay true (ADR 11).
 */
let shown: Aside | null = null
const listeners = new Set<() => void>()
const setWords = (next: Aside | null | ((before: Aside | null) => Aside | null)) => {
	shown = typeof next === 'function' ? next(shown) : next
	for (const tell of listeners) tell()
}
const onChange = (tell: () => void) => {
	listeners.add(tell)
	return () => void listeners.delete(tell)
}
const shownNow = () => shown
const noneYet = () => null

const notMeant = () => new Set(keptNow().notMeant)

/** The panel for words that aren't for a list, and everything that can be done from it. */
export function useAside(notBroughtOver: Draft[], goToTop: () => void) {
	const aside = useSyncExternalStore(onChange, shownNow, noneYet)
	const from = useRef<HTMLElement | null>(null)
	const show = (what: Omit<Aside, 'at' | 'from'>) => {
		// The panel says none of it is saved, so the start of it mustn't be either.
		forgetStored()
		from.current = document.activeElement as HTMLElement | null
		setWords({ ...what, from: from.current, at: performance.now() })
	}

	// What was waiting for it belongs to the page they've left. What they typed is still in its box.
	useEffect(
		() => () => setWords((panel) => panel && { ...panel, from: null, whenClosed: undefined }),
		[],
	)

	// From the first version of Nudge's own list, which is only brought over once.
	useEffect(() => {
		if (!notBroughtOver.length) return
		const words = notBroughtOver.map(({ title }) => title)
		setWords({
			found: notBroughtOver.flatMap(({ distress }) => distress ?? []),
			words,
			others: [],
			typed: words.join('\n'),
			keptTheRest: false,
			isFromBefore: true,
			from: null,
			at: performance.now(),
		})
	}, [notBroughtOver])

	/** Back to where they were, or the top of whatever is there now. */
	const goBack = () =>
		setTimeout(() => {
			if (from.current?.isConnected && from.current !== document.body) from.current.focus()
			else goToTop()
		})

	return {
		aside,
		show,
		keptTheRest: () => setWords((panel) => panel && { ...panel, keptTheRest: true }),
		/** Shows the panel if any of these aren't for a list. Nothing is saved then. */
		isSetAside: (boxes: (string | undefined)[]) => {
			const each = boxes.map((words) => setAside(words ?? '', notMeant()))
			const found = each.flatMap((one) => one.found)
			const words = each.flatMap((one) => one.words)
			if (found.length) show({ found, words, others: [], typed: null, keptTheRest: false })
			return found.length > 0
		},
		isAgain: aside?.words.some((words) => notMeant().has(asNotMeant(words))) ?? false,
		putBackOthers: () => {
			if (!aside) return
			giveBack(aside.others.join('\n'))
			setWords({ ...aside, others: [], typed: aside.words.join('\n') })
		},
		close: () => {
			setWords(null)
			goBack()
			aside?.whenClosed?.()
		},
		wasNotMeant: () => {
			if (!aside) return
			const words = aside.words.map(asNotMeant)
			keep((before) => ({ notMeant: [...new Set([...before.notMeant, ...words])] }))
			setWords(null)
			if (aside.typed === null) return goBack()
			// They're back in the box, so that's the place to carry on.
			giveBack(aside.typed)
			setTimeout(goToTop)
		},
	}
}
