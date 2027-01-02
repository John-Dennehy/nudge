import { nextMorning } from './arranging'
import { isNotForAList } from './distress'
import { isGuess, minutesOf, parentOf } from './kinds'
import { isAllOrdinary } from './ordinary'
import { reaching } from './reaching'
import { PART_OF } from './steps'
import { typedWords } from './typedWords'
import type { Goal, NudgeEvent, NudgeState } from './types'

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

type Trait = keyof Leanings
const TRAITS: readonly Trait[] = ['shorter', 'calls', 'steps']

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

const sizeOf = (goal: Goal) => SIZES.filter((most) => minutesOf(goal) > most).length

const traitOf: Record<Trait, (goal: Goal) => number> = {
	shorter: (goal) => 1 - sizeOf(goal),
	calls: ({ title }) => Number(reaching(title)?.how === 'call'),
	steps: ({ parentId }) => Number(parentId !== null),
}

/**
 * What's been read already, by everything it goes by. Reading is slow on a phone, and each change
 * makes the goals afresh, so remembering it by goal would read all the words again after every tap.
 */
const known = new Map<string, boolean>()

const wordsIn = ({ title, isOrdinary, guesses, smart, parentId, dumpedAs }: Goal) => {
	const { specific, relevant } = smart
	return { title, isOrdinary, guesses, specific, relevant, isStep: parentId !== null, dumpedAs }
}

/**
 * Whether Nudge knows every word about it, and none is about loss, illness or anything else that
 * matters more than it says. Anything else is never learned from, and learning never moves it. So a
 * medicine or a name that Nudge has never heard of is safe without being on any list (ADR 14).
 */
function isEveryday(goal: Goal, state: NudgeState): boolean {
	const parent = parentOf(goal, state)
	const words = JSON.stringify([wordsIn(goal), parent && wordsIn(parent)])
	const before = known.get(words)
	if (before !== undefined) return before
	const isIt = readsAsEveryday(goal, state)
	known.set(words, isIt)
	return isIt
}

function readsAsEveryday(goal: Goal, state: NudgeState): boolean {
	if (isNotForAList(goal, state)) return false
	const parent = parentOf(goal, state)
	const words = [goal, ...(parent ? [parent] : [])].flatMap((each) => {
		const theirs = (['specific', 'relevant'] as const).flatMap((part) => {
			const said = each.smart[part]
			const isOurs = !each.guesses || isGuess(each, part) || said?.startsWith(PART_OF)
			return said && !isOurs ? [said] : []
		})
		const typed = typedWords(each)
		// A step Nudge thought of says nothing that what it's for doesn't.
		const isOurStep = each.parentId !== null && isGuess(each, 'specific')
		return [
			...(isOurStep ? [] : [each.title]),
			...theirs,
			...(typed ? [typed.here, typed.around] : []),
		]
	})
	return words.filter(Boolean).every(isAllOrdinary)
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
	let used = 0
	for (const { goalId, at, over } of choices) {
		if (used === MOST_CHOICES) break
		const goal = state.goals[goalId]
		const others = [...over].flatMap(([id, way]) => {
			const other = state.goals[id]
			return other && way && isEveryday(other, state) ? [{ other, way: Math.sign(way) }] : []
		})
		if (!goal || !others.length || !isEveryday(goal, state)) continue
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

const isAnyLeaning = (leanings: Leanings) => TRAITS.some((trait) => leanings[trait] !== 0)

/** Learning looks no further than this down what would be offered next. */
const LOOKS_AT = 12
/** The most places it can move something up or down by itself. */
const MOST_PLACES = 4

/** A day they gave comes before anything learned. */
const hasRealDay = (goal: Goal) => goal.smart.dueAt !== null && !isGuess(goal, 'dueAt')

/** How well it suits them, from -1 to 1. */
function suits(goal: Goal, leanings: Leanings): number {
	const sum = TRAITS.reduce((all, trait) => all + leanings[trait] * traitOf[trait](goal), 0)
	return Math.max(-1, Math.min(1, sum))
}

/**
 * What's next in line, with what suits them a few places sooner. Anything with a day they gave, and
 * anything Nudge can't be sure is an everyday thing, keeps exactly the place it had.
 */
export function suitedFirst(line: readonly Goal[], leanings: Leanings, state: NudgeState): Goal[] {
	if (!isAnyLeaning(leanings)) return [...line]
	const near = line.slice(0, LOOKS_AT)
	const mayMove = near.map((goal) => !hasRealDay(goal) && isEveryday(goal, state))
	const moving = near
		.map((goal, place) => ({ goal, place, goesBy: place - MOST_PLACES * suits(goal, leanings) }))
		.filter(({ place }) => mayMove[place])
		.sort((a, b) => a.goesBy - b.goesBy || a.place - b.place)
		.map(({ goal }) => goal)
	return [
		...near.map((goal, place) => (mayMove[place] ? (moving.shift() as Goal) : goal)),
		...line.slice(LOOKS_AT),
	]
}

/**
 * The smallest thing there is, or another just as small that suits them better. One with a day they
 * gave still comes first.
 */
export function quickWin(
	smallestFirst: readonly Goal[],
	leanings: Leanings,
	state: NudgeState,
): Goal | undefined {
	const [smallest] = smallestFirst
	if (!smallest || !isAnyLeaning(leanings)) return smallest
	const asSmall = smallestFirst
		.filter((goal) => sizeOf(goal) === sizeOf(smallest))
		.slice(0, LOOKS_AT)
	const score = (goal: Goal) => {
		if (hasRealDay(goal)) return 1
		return isEveryday(goal, state) ? suits(goal, leanings) : 0
	}
	return asSmall.map((goal) => ({ goal, score: score(goal) })).sort((a, b) => b.score - a.score)[0]
		?.goal
}

const SOONER: Record<Trait, [more: string, less: string]> = {
	shorter: ['shorter things come up a bit sooner', 'longer things come up a bit sooner'],
	calls: ['phone calls come up a bit sooner', 'phone calls come up a bit later'],
	steps: [
		'steps towards bigger things come up a bit sooner',
		'one-off things come up a bit sooner',
	],
}

/** One plain line about the strongest of them, and what it changes. Null when there's nothing. */
export function learnedLine(leanings: Leanings): string | null {
	const [strongest] = [...TRAITS].sort((a, b) => Math.abs(leanings[b]) - Math.abs(leanings[a]))
	if (!strongest || !leanings[strongest]) return null
	return `Going by what you’ve picked lately, ${SOONER[strongest][leanings[strongest] > 0 ? 0 : 1]}.`
}
