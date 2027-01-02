import { type Leanings, sizeOf, TRAITS, type Trait, traitOf } from './leanings'
import { toneOf } from './tone'
import type { Goal, NudgeState } from './types'
import { hasRealDay } from './urgent'

/**
 * What learning changes about the notes on the screen (ADR 15). They're dealt first as if nothing had
 * been learned. All learning can do then is swap an everyday one for another, in the same place. So
 * whatever it mustn't touch is safe because it's never swapped, and there's nowhere else to check.
 */

/** The most places up or down the line that learning can move anything. */
const MOST_PLACES = 4

/** One that's shown in place of another, as it suits them better. */
export interface Swap {
	out: Goal
	in: Goal
}

interface Dealt {
	/** The goals dealt without learning that it may swap. */
	swappable: readonly Goal[]
	/** The one that has to be tiny, so it's only swapped for one just as small. */
	quickWin: Goal | undefined
	/** All that's on the screen, then what would be offered next. */
	line: readonly Goal[]
	/** What would be offered next, by itself. */
	spares: readonly Goal[]
	/** Whether everything else would still be in its place. */
	isSafe: (swaps: readonly Swap[]) => boolean
}

/** How well it suits them, from -1 to 1. */
function suits(goal: Goal, leanings: Leanings): number {
	const sum = TRAITS.reduce((all, trait) => all + leanings[trait] * traitOf[trait](goal), 0)
	return Math.max(-1, Math.min(1, sum))
}

/** Learning leaves alone anything with a day they gave, and anything Nudge can't be sure is everyday. */
const mayBeSwapped = (goal: Goal, state: NudgeState) =>
	!hasRealDay(goal) && toneOf(goal, state) === 'usual'

/**
 * The two change places in the line, and each only once, so neither can go further than the limit.
 * How far depends on how much better it suits them: a weak leaning changes nothing at all.
 */
export function swapsToSuit(
	{ swappable, quickWin, line, spares, isSafe }: Dealt,
	leanings: Leanings,
	state: NudgeState,
): Swap[] {
	if (TRAITS.every((trait) => leanings[trait] === 0)) return []
	const swaps: Swap[] = []
	for (const [place, out] of line.entries()) {
		if (!swappable.includes(out) || !mayBeSwapped(out, state)) continue
		const better = line
			.slice(place + 1, place + 1 + MOST_PLACES)
			.map((goal, at) => ({
				goal,
				gain: suits(goal, leanings) - suits(out, leanings),
				far: at + 1,
			}))
			.filter(
				({ goal, gain, far }) =>
					far <= gain * MOST_PLACES &&
					spares.includes(goal) &&
					!swaps.some((swap) => swap.in === goal) &&
					(out !== quickWin || sizeOf(goal) === sizeOf(out)) &&
					mayBeSwapped(goal, state) &&
					isSafe([...swaps, { out, in: goal }]),
			)
			.sort((a, b) => b.gain - a.gain || a.far - b.far)[0]
		if (better) swaps.push({ out, in: better.goal })
	}
	return swaps
}

const SOONER: Record<Trait, [more: string, less: string]> = {
	shorter: ['shorter things come up a bit sooner', 'longer things come up a bit sooner'],
	calls: ['phone calls come up a bit sooner', 'phone calls come up a bit later'],
	steps: [
		'steps towards bigger things come up a bit sooner',
		'one-off things come up a bit sooner',
	],
}

/**
 * One plain line about what these swaps change. Null unless it's true of what's on the screen now:
 * at least one of them goes that way, and none goes the other.
 */
export function learnedLine(swaps: readonly Swap[], leanings: Leanings): string | null {
	const isTrue = (trait: Trait) => {
		const ways = swaps.map(
			(swap) => (traitOf[trait](swap.in) - traitOf[trait](swap.out)) * Math.sign(leanings[trait]),
		)
		return ways.some((way) => way > 0) && ways.every((way) => way >= 0)
	}
	const [strongest] = TRAITS.filter(isTrue).sort(
		(a, b) => Math.abs(leanings[b]) - Math.abs(leanings[a]),
	)
	if (!strongest) return null
	return `Going by what you’ve picked lately, ${SOONER[strongest][leanings[strongest] > 0 ? 0 : 1]}.`
}
