import { type AnimationEvent, useState } from 'react'

interface Options {
	howMany: number
	/** True once a note has given its one small nudge. */
	hasNudged: boolean
	onNudged: () => void
}

/**
 * Lets the notes move when they are dealt, and then never until the next deal, so that a change to
 * the list can't set them off again. Only the first deal ends with a nudge from one note.
 */
export function useNotesArriving({ howMany, hasNudged, onNudged }: Options) {
	const [deal, setDeal] = useState({ number: 0, endsWithNudge: !hasNudged })
	const [arriving, setArriving] = useState(true)
	const secondOrOnlyPlace = Math.min(1, howMany - 1)

	return {
		dealNumber: deal.number,
		arriving,
		/** Which note nudges, if any does. */
		nudgingPlace: arriving && deal.endsWithNudge ? secondOrOnlyPlace : null,
		landed: (event: AnimationEvent) => {
			const isLastNote = event.target === event.currentTarget.lastElementChild
			if (isLastNote && !deal.endsWithNudge) setArriving(false)
		},
		nudged: () => {
			onNudged()
			setArriving(false)
		},
		/** Puts them all in place at once, as someone has hold of one. */
		stop: () => {
			if (!arriving) return
			if (deal.endsWithNudge) onNudged()
			setArriving(false)
		},
		startDeal: () => {
			if (deal.endsWithNudge) onNudged()
			setDeal({ number: deal.number + 1, endsWithNudge: false })
			setArriving(true)
		},
	}
}
