import { nextMorning } from './arranging'
import { minutesOf } from './kinds'
import { reaching } from './reaching'
import { type Tone, toneOf } from './tone'
import type { Goal, NudgeEvent, NudgeState } from './types'
import { isUrgent } from './urgent'

/**
 * What someone tends to pick first, worked out from the journal each time and never stored (ADR 15).
 * Everything here is "this rather than that": a note they started out of those on the screen, or one
 * they moved past another. It only ever counts three plain things about them, and never what any of
 * it says about the person.
 */
export interface Leanings {
	/** Shorter things, or longer ones if it's below zero. Each of these is between -1 and 1. */
	shorter: number
	calls: number
	/** Steps of something bigger. */
	steps: number
}

export type Trait = keyof Leanings
export const TRAITS: readonly Trait[] = ['shorter', 'calls', 'steps']

export const NO_LEANINGS: Leanings = { shorter: 0, calls: 0, steps: 0 }

/** Fewer than this say nothing yet. Each one has to differ in the thing being learned. */
const ENOUGH_CHOICES = 6
/** And about this many different things, or one that's moved every day would decide it all. */
const ENOUGH_GOALS = 3
const MOST_CHOICES = 40
/** After this long, a choice counts half as much. */
const HALF_LIFE_DAYS = 30
/** As if there had been this many more that said nothing either way. */
const DOUBT = 2
/** Anything weaker could just be chance. Above it, it grows from nothing, so there's no sudden jump. */
const WEAKEST = 0.25

const DAY = 24 * 60 * 60 * 1000

/** One thing chosen over others, or after them if it's below zero. */
interface Choice {
	goalId: string
	at: number
	over: Map<string, number>
}

/**
 * Each choice they've made, once. A start that was put back isn't one. A note that's moved several
 * times in a day counts as one move from where it began, so moving it back leaves nothing.
 */
function choicesIn(events: readonly NudgeEvent[], now: Date): Choice[] {
	const starts = new Map<string, Choice>()
	const moves = new Map<string, Choice>()
	const seen = new Set<string>()
	for (const event of events) {
		if (event.type !== 'agreed' && event.type !== 'putBack' && event.type !== 'arranged') continue
		if (seen.has(event.id)) continue
		seen.add(event.id)
		const { goalId } = event
		const at = Date.parse(event.at)
		if (event.type === 'putBack') {
			if (!event.again) starts.delete(goalId)
		} else if (event.type === 'agreed') {
			if (event.among)
				starts.set(goalId, { goalId, at, over: new Map(event.among.map((id) => [id, 1])) })
		} else {
			// What they've arranged stays as it is today, so it's only learned from once that's over.
			const morning = nextMorning(new Date(at))
			if (morning > now) continue
			const key = `${morning.getTime()} ${goalId}`
			const move = moves.get(key) ?? { goalId, at, over: new Map<string, number>() }
			const to = event.order.indexOf(goalId)
			const passed =
				to < event.from
					? event.order.slice(to + 1, event.from + 1)
					: event.order.slice(event.from, to)
			for (const id of passed)
				move.over.set(id, (move.over.get(id) ?? 0) + (to < event.from ? 1 : -1))
			moves.set(key, { ...move, at: Math.max(move.at, at) })
		}
	}
	return [...starts.values(), ...moves.values()].sort((a, b) => b.at - a.at)
}

/** Up to this many minutes is tiny, and up to the second is little. */
const SIZES = [5, 15]

export const sizeOf = (goal: Goal) => SIZES.filter((most) => minutesOf(goal) > most).length

export const traitOf: Record<Trait, (goal: Goal) => number> = {
	shorter: (goal) => 1 - sizeOf(goal),
	calls: ({ title }) => Number(reaching(title)?.how === 'call'),
	steps: ({ parentId }) => Number(parentId !== null),
}

/** What they lean towards, or nothing at all until there's enough to go by. */
export function leaningsFrom(
	events: readonly NudgeEvent[],
	state: NudgeState,
	now: Date,
): Leanings {
	const found = new Map<Trait, { goalId: string; says: number; counts: number }[]>()
	const choices = choicesIn(events, now)
	if (choices.length < ENOUGH_CHOICES) return NO_LEANINGS
	const tones = new Map<string, Tone>()
	/** The same few come up in choice after choice, so each is only looked at once. */
	const isUsual = (goal: Goal) => {
		const tone = tones.get(goal.id) ?? toneOf(goal, state)
		tones.set(goal.id, tone)
		return tone === 'usual'
	}
	let used = 0
	for (const { goalId, at, over } of choices) {
		if (used === MOST_CHOICES) break
		const goal = state.goals[goalId]
		const others = [...over].flatMap(([id, way]) => {
			const other = state.goals[id]
			return other && way && isUsual(other) ? [{ other, way: Math.sign(way) }] : []
		})
		if (!goal || !others.length || !isUsual(goal)) continue
		// It had to be done then, whatever they'd have liked.
		if (isUrgent(goal, new Date(at))) continue
		used++
		const counts = 0.5 ** (Math.max(0, now.getTime() - at) / DAY / HALF_LIFE_DAYS)
		for (const trait of TRAITS) {
			const mine = traitOf[trait](goal)
			const differs = others.map(({ other, way }) => Math.sign(mine - traitOf[trait](other)) * way)
			const says = differs.reduce<number>((sum, each) => sum + each, 0) / others.length
			if (says) found.set(trait, [...(found.get(trait) ?? []), { goalId, says, counts }])
		}
	}
	const leaning = (trait: Trait) => {
		const all = found.get(trait) ?? []
		if (all.length < ENOUGH_CHOICES || new Set(all.map((each) => each.goalId)).size < ENOUGH_GOALS)
			return 0
		const weight = all.reduce((sum, { counts }) => sum + counts, DOUBT)
		const average = all.reduce((sum, { says, counts }) => sum + says * counts, 0) / weight
		return (Math.sign(average) * Math.max(0, Math.abs(average) - WEAKEST)) / (1 - WEAKEST)
	}
	return { shorter: leaning('shorter'), calls: leaning('calls'), steps: leaning('steps') }
}
