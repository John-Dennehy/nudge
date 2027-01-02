import { describe, expect, it } from 'vitest'
import { leaningsFrom, NO_LEANINGS } from '../leanings'
import { passOver, readyGoals } from '../nudges'
import type { NudgeEvent } from '../types'
import { MINUTE } from './devices'
import { NOW, session } from './helpers'

const DAY = 24 * 60 * MINUTE
const at = (days: number) => new Date(NOW.getTime() + days * DAY)

/** Everyday things whose every word Nudge knows. */
const SHORT = [
	'water the plants',
	'buy milk',
	'post the parcel',
	'make the bed',
	'do the dishes',
	'put a wash on',
]
const LONG = ['clean the oven', 'clean the car', 'bake a cake', 'do the food shop', 'cook dinner']

type Session = ReturnType<typeof session>

/** A list where how long each takes was given, so that nothing rests on a guess. */
function list(short = SHORT, long = LONG) {
	const s = session()
	s.dump([...short, ...long].join('\n'))
	const ids = (names: string[], minutes: number) =>
		names.map((name) => {
			const title = name.charAt(0).toUpperCase() + name.slice(1)
			const { id, status } = s.goal(title)
			expect(status, title).toBe('ready')
			s.run({ type: 'edit', goalId: id, patch: { minutes } })
			return id
		})
	return { s, short: ids(short, 4), long: ids(long, 45) }
}

const learn = (s: Session, now = at(1)) => leaningsFrom(s.events, s.state(), now)
/** Moves the one before the other, on a day of its own. */
function putFirst(s: Session, goalId: string, over: string, day = 0) {
	s.setNow(at(day))
	s.events.push({
		id: `move ${s.events.length}`,
		at: at(day).toISOString(),
		...{ type: 'arranged', goalId, order: [goalId, over], from: 1 },
	} as NudgeEvent)
}
const pair = (all: string[], i: number) => all[i % all.length] as string

describe('learning from what’s started and moved', () => {
	it('says nothing until there’s enough to go by', () => {
		const { s, short, long } = list()
		for (let i = 0; i < 5; i++) putFirst(s, pair(short, i), pair(long, i))
		expect(learn(s)).toEqual(NO_LEANINGS)
		putFirst(s, pair(short, 2), pair(long, 4))
		expect(learn(s).shorter).toBe(0)
		for (let i = 0; i < 5; i++) putFirst(s, pair(short, i), pair(long, i), 1)
		expect(learn(s, at(2)).shorter).toBeGreaterThan(0.3)
	})

	it('learns from starts in the same way, and not from one that was put back', () => {
		const { s, short, long } = list()
		const start = (goalId: string, isPutBack: boolean) => {
			s.run({ type: 'agree', goalId, among: [goalId, ...long.slice(0, 2)] })
			s.run(
				isPutBack ? { type: 'putBack', goalId } : { type: 'finish', goalId, outcome: 'succeeded' },
			)
		}
		for (const id of short) start(id, true)
		expect(learn(s)).toEqual(NO_LEANINGS)
		for (const id of short) start(id, false)
		s.dump('feed the cat')
		const cat = s.goal('Feed the cat').id
		s.run({ type: 'edit', goalId: cat, patch: { minutes: 3 } })
		start(cat, false)
		expect(learn(s).shorter).toBeGreaterThan(0.3)
	})

	it('learns nothing from a list saved before this, where what else was there isn’t known', () => {
		const { s, short } = list()
		for (const goalId of short) {
			s.run({ type: 'agree', goalId })
			s.run({ type: 'finish', goalId, outcome: 'succeeded' })
		}
		expect(learn(s)).toEqual(NO_LEANINGS)
	})

	it('takes moving something back as nothing at all', () => {
		const { s, short, long } = list()
		for (let i = 0; i < 12; i++) {
			const [one, other] = [pair(short, i), pair(long, i)]
			putFirst(s, one, other, i)
			s.events.push({
				id: `back ${i}`,
				at: new Date(at(i).getTime() + MINUTE).toISOString(),
				...{ type: 'arranged', goalId: one, order: [other, one], from: 0 },
			} as NudgeEvent)
		}
		expect(learn(s, at(13))).toEqual(NO_LEANINGS)
	})

	it('is never decided by one thing that keeps being moved', () => {
		const { s, short, long } = list()
		for (let i = 0; i < 20; i++) putFirst(s, pair(short, 0), pair(long, i), i)
		expect(learn(s, at(21))).toEqual(NO_LEANINGS)
	})

	it('counts a change that came in twice only once, in any order', () => {
		const { s, short, long } = list()
		for (let i = 0; i < 8; i++) putFirst(s, pair(short, i), pair(long, i), i)
		const now = at(9)
		const once = leaningsFrom(s.events, s.state(), now)
		expect(once.shorter).toBeGreaterThan(0)
		expect(leaningsFrom([...s.events, ...s.events], s.state(), now)).toEqual(once)
		const late = leaningsFrom([...s.events].reverse(), s.state(), now)
		expect(late.shorter).toBeCloseTo(once.shorter)
	})

	it('follows a change of heart, and forgets in time', () => {
		const { s, short, long } = list()
		for (let i = 0; i < 10; i++) putFirst(s, pair(short, i), pair(long, i), i)
		expect(learn(s, at(11)).shorter).toBeGreaterThan(0.3)
		expect(learn(s, at(400)).shorter).toBe(0)
		for (let i = 0; i < 12; i++) putFirst(s, pair(long, i), pair(short, i), 60 + i)
		expect(learn(s, at(73)).shorter).toBeLessThan(0)
	})

	it('waits until the next day to learn from a move, so what they’ve arranged stays put', () => {
		const { s, short, long } = list()
		for (let i = 0; i < 10; i++) putFirst(s, pair(short, i), pair(long, i))
		expect(learn(s, NOW)).toEqual(NO_LEANINGS)
		expect(learn(s, at(1)).shorter).toBeGreaterThan(0)
	})

	it('takes no single move as more than a small change', () => {
		const { s, short, long } = list()
		for (let i = 0; i < 9; i++) putFirst(s, pair(short, i), pair(long, i), i)
		let before = learn(s, at(10)).shorter
		for (let i = 0; i < 9; i++) {
			putFirst(s, pair(long, i), pair(short, i), 10)
			const now = learn(s, at(11)).shorter
			expect(Math.abs(now - before)).toBeLessThan(0.3)
			before = now
		}
	})
})

describe('what is never learned from', () => {
	const NEVER = [
		'sort the funeral flowers',
		'collect my chemo tablets',
		'take my sertraline',
		'take my tablet',
		'check my sugar',
		'order my repeat',
		'take my last one',
		'ring the hospice',
		'pay the debt collector',
		'book the vet to come and put Bella to sleep',
	]

	it('is anything about loss, illness or danger, or that Nudge doesn’t know', () => {
		const { s, long } = list(['water the plants'], LONG)
		for (const [i, text] of NEVER.entries()) {
			s.dump(text)
			const goal = Object.values(s.state().goals).at(-1)
			expect(goal?.status).toBe('ready')
			for (let n = 0; n < 4; n++) putFirst(s, goal?.id ?? '', pair(long, n), i * 4 + n)
		}
		expect(learn(s, at(60))).toEqual(NO_LEANINGS)
	})

	it('is anything that was moved past one of those', () => {
		const { s, short } = list(SHORT, [])
		s.dump('sort the funeral flowers')
		const hard = Object.values(s.state().goals).at(-1)?.id ?? ''
		s.run({ type: 'edit', goalId: hard, patch: { minutes: 45 } })
		for (let i = 0; i < 12; i++) putFirst(s, pair(short, i), hard, i)
		expect(learn(s, at(13))).toEqual(NO_LEANINGS)
	})

	it('is starting something due within a day, which had to be done then', () => {
		for (const day of ['', ' today']) {
			const s = session()
			const calls = ['gym', 'school', 'dentist', 'garage', 'library', 'nursery', 'hairdresser']
			s.dump([...calls.map((who) => `ring the ${who}${day}`), ...SHORT].join('\n'))
			const others = ['Buy milk', 'Water the plants'].map((title) => s.goal(title).id)
			for (const who of calls) {
				const { id: goalId } = s.goal(`Ring the ${who}`)
				s.run({ type: 'agree', goalId, among: [goalId, ...others] })
				s.run({ type: 'finish', goalId, outcome: 'succeeded' })
			}
			if (day) expect(learn(s)).toEqual(NO_LEANINGS)
			else expect(learn(s).calls).toBeGreaterThan(0.3)
		}
	})

	it('is turning notes down with “Not these”, which isn’t even written down', () => {
		const { s } = list()
		const before = s.events.length
		const ready = readyGoals(s.state()).map(({ id }) => id)
		passOver([], ready.slice(0, 3), ready)
		expect(s.events).toHaveLength(before)
	})
})
