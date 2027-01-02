import { describe, expect, it } from 'vitest'
import { calibrate } from '../calibration'
import { type Leanings, leaningsFrom, NO_LEANINGS } from '../leanings'
import { curateNudges, passOver, readyGoals, whatLearningDoes } from '../nudges'
import { isPlainEnglish } from '../plainEnglish'
import type { NudgeState } from '../types'
import { hasRealDay, isUrgent } from '../urgent'
import { MINUTE, numbers } from './devices'
import { NOW, session } from './helpers'
import { NEVER_SWAPPED } from './neverSwapped'

/** What learning changes about the notes on the screen, and what it never does (ADR 15). */

const DAY = 24 * 60 * MINUTE
const COUNTS = [2, 3, 4, 5]
const EVERYDAY: [string, number][] = [
	['water the plants', 2],
	['buy milk', 4],
	['make the bed', 4],
	['ring the library', 4],
	['ring the dentist', 5],
	['post the parcel', 10],
	['ring the garage', 10],
	['do the dishes', 15],
	['clean the oven', 45],
	['bake a cake', 60],
	['cook dinner', 60],
]
/** What can be swapped goes by this list, and not by asking the rules that are being tested. */
const MAY_BE_SWAPPED = new Set(
	[
		...EVERYDAY.map(([text]) => text),
		'ring the school',
		'feed the cat',
		'ring the hairdresser',
	].map((text) => text.charAt(0).toUpperCase() + text.slice(1)),
)
const DAYS: [string, number][] = [
	['ring the school in 3 weeks', 3],
	['fix the dripping tap by Friday', 20],
	['empty the bins today', 5],
]
/** Some of what's never swapped, small enough to be dealt, and everyday things with a day they gave. */
const LEFT_ALONE: [string, number][] = [
	...NEVER_SWAPPED.filter((_, at) => at % 7 === 0).map((text): [string, number] => [text, 3]),
	...DAYS,
]

function list(items: [string, number][]) {
	const s = session()
	for (const [text, minutes] of items) {
		s.dump(text)
		const goal = Object.values(s.state().goals).at(-1)
		if (!goal) throw new Error(`Nothing for ${text}`)
		s.run({ type: 'edit', goalId: goal.id, patch: { minutes } })
	}
	return s
}
/** Mostly everyday things, with now and then something to leave alone. */
const someOf = (random: () => number, odd = 0.1) => [
	...EVERYDAY.filter(() => random() < 0.8),
	...LEFT_ALONE.filter(() => random() < odd),
]
const lean = (some: Partial<Leanings>): Leanings => ({ ...NO_LEANINGS, ...some })
const deal = (
	state: NudgeState,
	leanings = NO_LEANINGS,
	count = 3,
	now = NOW,
	passedOver: readonly string[] = [],
) => curateNudges(state, calibrate(state), now, { count, passedOver, leanings })
const titles = (state: NudgeState, hand: { goalId: string }[]) =>
	hand.map(({ goalId }) => state.goals[goalId]?.title)

/** The rule, on the finished hand: all that learning mustn't touch is where it would have been. */
function expectLeftAlone(state: NudgeState, leanings: Leanings, count: number, now = NOW) {
	const plain = deal(state, NO_LEANINGS, count, now)
	const learned = deal(state, leanings, count, now)
	expect(new Set(learned.map(({ goalId }) => goalId)).size).toBe(plain.length)
	for (const [place, { goalId, kind }] of plain.entries()) {
		const goal = state.goals[goalId]
		if (!goal) throw new Error('No goal')
		if (
			kind === 'frog' ||
			isUrgent(goal, now) ||
			hasRealDay(goal) ||
			!MAY_BE_SWAPPED.has(goal.title)
		)
			expect(learned[place]?.goalId, `${goal.title}, ${count} notes`).toBe(goalId)
	}
	return { plain, learned }
}

describe('what learning never touches', () => {
	/** A list of these, after seven calls in a row that were each started over two other things. */
	function afterSevenCalls(items: [string, number][]) {
		const calls = ['school', 'dentist', 'garage', 'library', 'gym', 'hairdresser', 'nursery']
		const s = session()
		s.dump([...calls.map((who) => `ring the ${who}`), 'buy milk', 'water the plants'].join('\n'))
		const others = ['Buy milk', 'Water the plants'].map((title) => s.goal(title).id)
		for (const who of calls) {
			const { id: goalId } = s.goal(`Ring the ${who}`)
			s.run({ type: 'agree', goalId, among: [goalId, ...others] })
			s.run({ type: 'finish', goalId, outcome: 'succeeded' })
		}
		const now = new Date(NOW.getTime() + 2 * DAY)
		s.setNow(now)
		for (const goalId of others) s.run({ type: 'remove', goalId })
		const ids = items.map(([text, minutes]) => {
			s.dump(text)
			const goalId = Object.values(s.state().goals).at(-1)?.id ?? ''
			s.run({ type: 'edit', goalId, patch: { minutes } })
			return goalId
		})
		const state = s.state()
		const learned = leaningsFrom(s.events, state, now)
		expect(learned.calls).toBeGreaterThan(0.3)
		/** Where each of them is on the screen, or -1 if it isn't. */
		const places = (count: number, leanings = NO_LEANINGS) => {
			const hand = deal(state, leanings, count, now).map(({ goalId }) => goalId)
			return ids.map((id) => hand.indexOf(id))
		}
		return { learned, places }
	}
	const fiveMinutes = (texts: string[]) => texts.map((text): [string, number] => [text, 5])
	const CALLS = fiveMinutes(['school', 'garage', 'dentist', 'library'].map((x) => `ring the ${x}`))
	const CHORES = fiveMinutes(['make the bed', 'post the parcel', 'feed the cat', 'buy bread'])
	const LAST: [string, number] = ['paint the bedroom', 60]

	it.each(NEVER_SWAPPED)('keeps “%s” where it is, whatever has been learned', (text) => {
		for (const others of [CALLS, CHORES]) {
			const asQuickWin = afterSevenCalls([[text, 5], ...others, LAST])
			const inTheMiddle = afterSevenCalls([[text, 5], ['ring the nursery', 2], ...others, LAST])
			for (const { learned, places } of [asQuickWin, inTheMiddle])
				for (const count of COUNTS) {
					const [place] = places(count)
					if (count > 2) expect(place).toBeGreaterThan(-1)
					for (const leanings of [learned, lean({ calls: 1 }), lean({ calls: -1 })])
						expect(places(count, leanings)[0], `${count} notes`).toBe(place)
				}
		}
	})

	it('would have swapped any of those if they’d been everyday', () => {
		const swapped = (text: string, others: [string, number][], calls: number) => {
			const { places } = afterSevenCalls([[text, 5], ...others, LAST])
			return COUNTS.filter((count) => places(count)[0] !== places(count, lean({ calls }))[0])
		}
		for (const text of ['feed the cat', 'charge my tablet', 'iron the shirts', 'buy sugar'])
			expect(swapped(text, CALLS, 1), text).toEqual(COUNTS)
		for (const text of ['ring the gym', 'ring mum'])
			expect(swapped(text, CHORES, -1), text).toEqual(COUNTS)
	})

	it('is the same for any list and anything learned, and it goes no further than it says', () => {
		let changed = 0
		for (let seed = 1; seed <= 60; seed++) {
			const random = numbers(seed * 6151)
			const s = list(someOf(random))
			const state = s.state()
			const some = () => (random() < 0.3 ? 0 : random() * 2 - 1)
			const leanings = { shorter: some(), calls: some(), steps: some() }
			for (const count of COUNTS) {
				const { plain, learned } = expectLeftAlone(state, leanings, count)
				if (titles(state, learned).join() !== titles(state, plain).join()) changed++
				// Four places at most: anything new would have been there with room for four more.
				const near = deal(state, NO_LEANINGS, count + 4).map(({ goalId }) => goalId)
				for (const { goalId } of learned) expect(near).toContain(goalId)
			}
			// Nothing disappears: “Not these” still goes through the lot.
			const ready = readyGoals(state).map(({ id }) => id)
			let passedOver: string[] = []
			const seen = new Set<string>()
			for (let i = 0; i < Math.ceil(ready.length / 3); i++) {
				const ids = deal(state, leanings, 3, NOW, passedOver).map(({ goalId }) => goalId)
				passedOver = passOver(passedOver, ids, ready)
				for (const id of ids) seen.add(id)
			}
			expect(seen.size).toBe(ready.length)
		}
		expect(changed).toBeGreaterThan(30)
	}, 60_000)

	it('is the same after real days of starting, moving and finishing things at random', () => {
		let learnedSomething = 0
		for (let seed = 1; seed <= 6; seed++) {
			const random = numbers(seed * 7919)
			const s = list([...EVERYDAY, ...LEFT_ALONE.filter(() => random() < 0.15)])
			for (let day = 1; day <= 5; day++) {
				const now = new Date(NOW.getTime() + day * DAY)
				s.setNow(now)
				s.run({ type: 'expire' })
				const leanings = leaningsFrom(s.events, s.state(), now)
				if (Object.values(leanings).some(Boolean)) learnedSomething++
				for (const count of COUNTS) expectLeftAlone(s.state(), leanings, count, now)
				for (let i = 0; i < 3; i++) {
					const state = s.state()
					const shown = deal(state, leanings, 5, now).map(({ goalId }) => goalId)
					const isCall = (id: string) => /^Ring/.test(state.goals[id]?.title ?? '')
					const goalId = shown.find((id) => isCall(id) === seed % 3 > 0) ?? shown[0] ?? ''
					if (random() < 0.5) s.run({ type: 'arrange', goalId, shown, to: 0 })
					s.run({ type: 'agree', goalId, among: shown })
					s.run({ type: 'finish', goalId, outcome: 'succeeded' })
					s.dump(['ring the hairdresser', 'feed the cat', 'ring the school'][i] ?? '')
				}
			}
		}
		expect(learnedSomething).toBeGreaterThan(8)
	}, 60_000)

	it('is anything at all while there’s next to nothing learned', () => {
		const state = list([...EVERYDAY, ...LEFT_ALONE]).state()
		for (const trait of ['shorter', 'calls', 'steps'] as const)
			for (const much of [-0.05, -0.01, 0.01, 0.05])
				for (const count of COUNTS)
					expect(deal(state, lean({ [trait]: much }), count)).toEqual(
						deal(state, NO_LEANINGS, count),
					)
	})

	it('is the order they’ve put things in', () => {
		const s = list([...EVERYDAY, ...LEFT_ALONE.slice(0, 2)])
		const shown = deal(s.state(), NO_LEANINGS, 5).map(({ goalId }) => goalId)
		s.run({ type: 'arrange', goalId: shown[4] ?? '', shown, to: 0 })
		for (const days of [0, 2])
			for (const calls of [-1, 1])
				for (const count of COUNTS)
					expectLeftAlone(s.state(), lean({ calls }), count, new Date(NOW.getTime() + days * DAY))
	})
})

describe('what learning does change', () => {
	const hand = (items: [string, number][], leanings: Leanings, count: number) => {
		const state = list(items).state()
		return titles(state, deal(state, leanings, count))
	}

	it('brings a phone call up in place of something else', () => {
		const items = EVERYDAY.slice(0, 4).concat([['bake a cake', 60]])
		expect(hand(items, NO_LEANINGS, 3)).toEqual(['Water the plants', 'Buy milk', 'Bake a cake'])
		const learned = hand(items, lean({ calls: 1 }), 3)
		expect(learned).toContain('Ring the library')
		expect(learned.at(-1)).toBe('Bake a cake')
	})

	it('offers something longer in between, and keeps the quick win tiny', () => {
		const items: [string, number][] = [
			...EVERYDAY.slice(0, 3),
			['clean the oven', 45],
			['bake a cake', 60],
		]
		const learned = hand(items, lean({ shorter: -1 }), 3)
		expect(learned).toEqual(['Water the plants', 'Clean the oven', 'Bake a cake'])
	})
})

describe('the line about it', () => {
	it('is only there when it’s true of what’s on the screen now', () => {
		let said = 0
		for (let seed = 1; seed <= 40; seed++) {
			const random = numbers(seed * 104_729)
			const state = list(someOf(random, 0.05)).state()
			const some = () => random() * 2 - 1
			const leanings = { shorter: some(), calls: some(), steps: 0 }
			for (const count of COUNTS) {
				const line = whatLearningDoes(state, NOW, leanings, count)
				const ids = (each: Leanings) => deal(state, each, count).map(({ goalId }) => goalId)
				const [plain, learned] = [ids(NO_LEANINGS), ids(leanings)]
				const goals = (some: string[], others: string[]) =>
					some.filter((id) => !others.includes(id)).flatMap((id) => state.goals[id] ?? [])
				const [came, went] = [goals(learned, plain), goals(plain, learned)]
				if (!came.length) expect(line).toBeNull()
				if (!line) continue
				said++
				expect(line).toMatch(/^Going by what you’ve picked lately, .*(sooner|later)\.$/)
				expect(isPlainEnglish(line)).toBe(true)
				expect(line).not.toMatch(/\byou (?:are|like|tend|prefer|avoid)\b/)
				const calls = (some: typeof came) => some.filter(({ title }) => /^Ring/.test(title)).length
				const long = (some: typeof came) =>
					some.reduce((sum, { smart }) => sum + (smart.minutes ?? 0), 0)
				if (/calls .*sooner/.test(line)) expect(calls(came)).toBeGreaterThan(calls(went))
				if (/calls .*later/.test(line)) expect(calls(came)).toBeLessThan(calls(went))
				if (/shorter/.test(line)) expect(long(came)).toBeLessThan(long(went))
				if (/longer/.test(line)) expect(long(came)).toBeGreaterThan(long(went))
			}
		}
		expect(said).toBeGreaterThan(20)
	}, 60_000)
})
