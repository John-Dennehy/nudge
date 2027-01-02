import type { Arrangement } from './types'

/**
 * The order someone puts their notes in (ADR 15). It's kept as the order of the notes that were on
 * the screen, so a phone with three and a computer with five can both follow it.
 */

/** Far more than are ever offered, and few enough that it never grows with the journal. */
const MOST_KEPT = 30

/** When nobody is likely to be looking, so nothing moves by itself in front of them. */
const EARLY_HOUR = 5

/** The same notes with one of them moved to another place. */
export function afterMoving(shown: readonly string[], id: string, to: number): string[] {
	const others = shown.filter((each) => each !== id)
	const place = Math.max(0, Math.min(to, others.length))
	return [...others.slice(0, place), id, ...others.slice(place)]
}

/**
 * The newer order, then whatever only the older one had. It goes by when they were made, so one from
 * a phone that has been offline for days doesn't undo today's, and the same one twice changes nothing.
 */
export function joinOrders(before: Arrangement | undefined, next: Arrangement): Arrangement {
	if (!before) return next
	const isLate = Date.parse(next.at) < Date.parse(before.at)
	const [newer, older] = isLate ? [before, next] : [next, before]
	const ids = [...new Set([...newer.ids, ...older.ids])].slice(0, MOST_KEPT)
	return { ids, at: newer.at }
}

/**
 * The time to put on a move: always after the last one. With a clock that's a little slow, it would
 * otherwise count as the older of the two, and the note would jump straight back.
 */
export function dateMove(now: Date, before: Arrangement | undefined): string {
	const last = before ? Date.parse(before.at) + 1 : 0
	return new Date(Math.max(now.getTime(), last)).toISOString()
}

/** The first early morning after that. */
export function nextMorning(at: Date): Date {
	const morning = new Date(at)
	morning.setHours(EARLY_HOUR, 0, 0, 0)
	if (morning <= at) morning.setDate(morning.getDate() + 1)
	return morning
}

/** Notes they've put in order since this morning. These keep their places until the next one. */
export const heldToday = (arranged: Arrangement | undefined, now: Date): string[] =>
	arranged && now < nextMorning(new Date(arranged.at)) ? arranged.ids : []

/**
 * Notes in the order they chose. New ones go after those, unless one is due soon, which goes first.
 * With only one of theirs left there's no order to keep, so Nudge's own is used.
 */
export function inTheirOrder<T extends { id: string; isUrgent: boolean }>(
	notes: readonly T[],
	arranged: Arrangement | undefined,
): T[] {
	const place = new Map(arranged?.ids.map((id, at) => [id, at]))
	const theirs = notes.filter(({ id }) => place.has(id))
	if (theirs.length < 2) return [...notes]
	theirs.sort((a, b) => (place.get(a.id) ?? 0) - (place.get(b.id) ?? 0))
	const joining = notes.filter(({ id }) => !place.has(id))
	return [
		...joining.filter(({ isUrgent }) => isUrgent),
		...theirs,
		...joining.filter(({ isUrgent }) => !isUrgent),
	]
}
