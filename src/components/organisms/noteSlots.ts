/** Where a note's top left corner would be, as laid out on the board. */
export interface Slot {
	left: number
	top: number
}

export const slotOf = ({ offsetLeft, offsetTop }: HTMLElement): Slot => ({
	left: offsetLeft,
	top: offsetTop,
})

/** Which side of the board a note in this place hangs on. */
export const sideOf = (place: number) => (place % 2 ? 'far' : 'near')

/**
 * Every place a note could go, by trying each one out. Notes differ in height and can wrap onto
 * another row, so there's no working it out. Nothing is drawn meanwhile, and it's all put back.
 */
export function slotsFor(held: HTMLElement, others: readonly HTMLElement[]): Slot[] {
	const all = [held, ...others]
	const was = all.map(({ style, dataset }) => ({ order: style.order, side: dataset.side }))
	const slots = all.map((_, place) => {
		for (const [at, note] of [...others.slice(0, place), held, ...others.slice(place)].entries()) {
			note.style.order = String(at)
			note.dataset.side = sideOf(at)
		}
		return slotOf(held)
	})
	for (const [at, note] of all.entries()) {
		note.style.order = was[at]?.order ?? ''
		note.dataset.side = was[at]?.side
	}
	return slots
}

/**
 * The place nearest to where the note is being held. It only goes by that, never by how the others
 * stand just now, so they can't flicker back and forth. In a single column only up and down count,
 * as every other note there hangs on the far side.
 */
export function nearestSlot(slots: readonly Slot[], held: Slot): number {
	const isColumn = slots.every(
		({ top }, place) => place === 0 || top > (slots[place - 1]?.top ?? 0) + 40,
	)
	const distances = slots.map(({ left, top }) =>
		isColumn ? Math.abs(top - held.top) : Math.hypot(left - held.left, top - held.top),
	)
	return distances.indexOf(Math.min(...distances))
}
