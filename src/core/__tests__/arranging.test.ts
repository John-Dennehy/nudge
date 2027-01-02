import { describe, expect, it } from 'vitest'
import { acceptBatch } from '@/server/accept'
import {
	afterMoving,
	dateMove,
	heldToday,
	inTheirOrder,
	joinOrders,
	nextMorning,
	withRealDates,
} from '../arranging'
import { calibrate } from '../calibration'
import { eventSchema, type NudgeEvent } from '../events'
import { apply, replay } from '../journal'
import { whatIsNotSaved } from '../notSaved'
import { curateNudges, passOver, readyGoals } from '../nudges'
import { untangle } from '../untangle'
import { replay as replayBefore75 } from './before75/journal'
import saved from './before75/saved.json'
import { check, device, MINUTE, numbers } from './devices'
import { NOW, session } from './helpers'

const HOUR = 60 * MINUTE
const later = (hours: number) => new Date(NOW.getTime() + hours * HOUR)
const LIST = [
	'water the plants next week',
	'buy milk next week',
	'post the parcel next week',
	'hoover the stairs next week',
	'write the report next week',
	'clean the oven next week',
	'tidy the desk next week',
]

type Session = ReturnType<typeof session>
const dealt = (s: Pick<Session, 'state'>, count = 3, now = NOW, passedOver: string[] = []) =>
	curateNudges(s.state(), calibrate(s.state()), now, { count, passedOver }).map((n) => n.goalId)
const move = (s: Session, goalId: string, to: number, count = 3) =>
	s.run({ type: 'arrange', goalId, shown: dealt(s, count), to })
function list(text = LIST.join('\n')) {
	const s = session()
	s.dump(text)
	return s
}

describe('the order someone chose', () => {
	it('is what shows, with the same notes and each in its own colour', () => {
		const s = list()
		const before = curateNudges(s.state(), calibrate(s.state()), NOW, { count: 3 })
		const [a, b, c] = before.map((n) => n.goalId) as [string, string, string]
		move(s, c, 0)
		expect(dealt(s)).toEqual([c, a, b])
		const after = curateNudges(s.state(), calibrate(s.state()), NOW, { count: 3 })
		for (const note of before) expect(after).toContainEqual(note)
	})

	it('can be changed back, and then it’s as if nothing had moved', () => {
		const s = list()
		const before = dealt(s)
		move(s, before[0] as string, 2)
		move(s, before[0] as string, 0)
		expect(dealt(s)).toEqual(before)
	})

	it('holds on a screen with room for more, and on one with room for fewer', () => {
		const s = list()
		const five = dealt(s, 5)
		move(s, five[4] as string, 0, 5)
		const theirs = [five[4], ...five.slice(0, 4)]
		expect(dealt(s, 5)).toEqual(theirs)
		expect(dealt(s, 3)).toEqual(theirs.slice(0, 3))
		// What they move on the phone goes before the two it has no room for.
		move(s, theirs[2] as string, 0)
		expect(dealt(s, 5)).toEqual([theirs[2], theirs[0], theirs[1], theirs[3], theirs[4]])
	})

	it('lasts until the next morning, and the notes still there keep their order after that', () => {
		const s = list()
		const [a, b, c] = dealt(s) as [string, string, string]
		move(s, c, 0)
		expect(dealt(s, 3, later(18))).toEqual([c, a, b])
		const nextDay = dealt(s, 3, later(24))
		const stillThere = nextDay.filter((id) => [a, b, c].includes(id))
		expect(stillThere).toEqual([c, a, b].filter((id) => stillThere.includes(id)))
	})

	it('never changes at midnight, while someone may be looking', () => {
		const lateAtNight = new Date(2025, 10, 5, 23, 50)
		expect(nextMorning(lateAtNight)).toEqual(new Date(2025, 10, 6, 5))
		expect(nextMorning(new Date(2025, 10, 6, 5))).toEqual(new Date(2025, 10, 7, 5))
		const arranged = { ids: ['a'], at: lateAtNight.toISOString() }
		expect(heldToday(arranged, new Date(2025, 10, 6, 0, 5))).toEqual(['a'])
		expect(heldToday(arranged, new Date(2025, 10, 6, 5))).toEqual([])
	})

	it('has new notes join after theirs, and anything due soon go first', () => {
		const s = list()
		const [a, b, c] = dealt(s) as [string, string, string]
		move(s, c, 0)
		s.run({ type: 'agree', goalId: a })
		s.run({ type: 'finish', goalId: a, outcome: 'succeeded' })
		const refilled = dealt(s)
		expect(refilled.slice(0, 2)).toEqual([c, b])
		expect(refilled).toHaveLength(3)
		s.dump('ring the garage today')
		const urgent = s.goal('Ring the garage').id
		expect(dealt(s)[0]).toBe(urgent)
		expect(dealt(s).slice(1)).toEqual([c, b])
	})

	it('goes back to Nudge’s own once only one of them is left', () => {
		const note = (id: string) => ({ id, isUrgent: false })
		const notes = ['x', 'a', 'y'].map(note)
		const arranged = { ids: ['a', 'b', 'c'], at: NOW.toISOString() }
		expect(inTheirOrder(notes, arranged, NOW)).toEqual(notes)
	})

	it('puts something first on the day it’s due, unless they’ve put it there that day', () => {
		const s = session()
		s.dump('ring the bank on Friday\nbuy milk\nwater the plants')
		const bank = s.goal('Ring the bank').id
		const shown = dealt(s)
		expect(shown).toContain(bank)
		move(s, bank, 2)
		expect(dealt(s).at(-1)).toBe(bank)
		const due = new Date(s.state().goals[bank]?.smart.dueAt ?? '')
		const onTheDay = new Date(due.getTime() - 10 * HOUR)
		expect(dealt(s, 3, onTheDay)[0]).toBe(bank)
		s.setNow(onTheDay)
		s.run({ type: 'arrange', goalId: bank, shown: dealt(s, 3, onTheDay), to: 2 })
		expect(dealt(s, 3, onTheDay).at(-1)).toBe(bank)
	})

	it('never keeps anything urgent off the screen', () => {
		const s = list()
		const [, , c] = dealt(s) as [string, string, string]
		move(s, c, 0)
		s.dump('ring mum today\nring dad today\nring the bank today')
		const now = curateNudges(s.state(), calibrate(s.state()), NOW, { count: 3 })
		expect(now.map(({ heading }) => heading).sort()).toEqual([
			'Ring dad',
			'Ring mum',
			'Ring the bank',
		])
	})

	it('doesn’t get in the way of “Not these”: everything still comes round once', () => {
		const s = list()
		move(s, dealt(s)[2] as string, 0)
		const ready = readyGoals(s.state()).map((g) => g.id)
		let passedOver: string[] = []
		const seen: string[] = []
		for (let i = 0; i < Math.ceil(ready.length / 3); i++) {
			const ids = dealt(s, 3, NOW, passedOver)
			passedOver = passOver(passedOver, ids, ready)
			seen.push(...ids)
		}
		expect(seen.sort()).toEqual(ready.sort())
	})

	it('comes back with an undo, in the place it had', () => {
		const s = list()
		const [a, b, c] = dealt(s) as [string, string, string]
		move(s, c, 0)
		const did = s.run({ type: 'finish', goalId: a, outcome: 'succeeded' })
		s.undo(did)
		const back = s.state().goals[a]?.replacedBy
		expect(dealt(s)).toEqual([c, back, b])
	})

	it('says nothing about the goal itself, so an undo never mistakes it for a change', () => {
		const s = list()
		const [a, b] = dealt(s) as [string, string, string]
		const did = s.run({ type: 'finish', goalId: a, outcome: 'succeeded' })
		const before = s.state().goals
		move(s, dealt(s)[2] as string, 0)
		expect(s.state().goals).toEqual(before)
		s.undo(did)
		expect(s.state().goals[a]?.replacedBy).toBeTruthy()
		expect(s.state().goals[b]?.status).toBe('ready')
	})
})

describe('moves that arrive late, twice or not at all', () => {
	const one = { ids: ['a', 'b', 'c'], at: later(0).toISOString() }
	const two = { ids: ['c', 'a', 'd'], at: later(1).toISOString() }

	it('keeps the newer order, whichever comes in first', () => {
		expect(joinOrders(one, two)).toEqual(joinOrders(two, one))
		expect(joinOrders(one, two).ids).toEqual(['c', 'a', 'd', 'b'])
		expect(joinOrders(joinOrders(one, two), two)).toEqual(joinOrders(one, two))
	})

	it('has a move stick on a device whose clock is slow', () => {
		const s = list()
		const [a, b, c] = dealt(s) as [string, string, string]
		move(s, c, 0)
		s.setNow(later(-1))
		move(s, b, 0)
		expect(dealt(s)).toEqual([b, c, a])
		expect(Date.parse(dateMove(later(-1), one))).toBeGreaterThan(Date.parse(one.at))
	})

	it('refuses one for a note that’s gone, or with a note twice', () => {
		const s = list()
		const [a, b] = dealt(s) as [string, string]
		const event = (order: string[], goalId = a): NudgeEvent => ({
			...{ id: 'm', at: NOW.toISOString(), type: 'arranged', goalId, order, from: 0 },
		})
		expect(apply(s.state(), event([b, a])).ok).toBe(true)
		// Another that's gone does no harm.
		expect(apply(s.state(), event([b, 'gone', a])).ok).toBe(true)
		expect(apply(s.state(), event([b, b, a])).ok).toBe(false)
		expect(apply(s.state(), event([b, 'x'])).ok).toBe(false)
		s.run({ type: 'finish', goalId: a, outcome: 'succeeded' })
		expect(apply(s.state(), event([b, a])).ok).toBe(false)
	})

	it('records nothing when it’s put down where it was', () => {
		const s = list()
		expect(move(s, dealt(s)[1] as string, 1)).toEqual([])
		expect(afterMoving(['a', 'b'], 'a', 9)).toEqual(['b', 'a'])
	})

	it('is never something to tell them wasn’t saved', () => {
		const s = list()
		const did = move(s, dealt(s)[1] as string, 0)
		expect(did).toHaveLength(1)
		expect(whatIsNotSaved(did, s.state())).toBeNull()
	})

	it('is taken by the server, and passes over an older version’s head', () => {
		const s = list()
		const before = [...s.events]
		const did = [
			...move(s, dealt(s)[2] as string, 0),
			...s.run({ type: 'agree', goalId: dealt(s)[0] as string, among: dealt(s) }),
		]
		for (const event of did) expect(eventSchema.parse(event)).toEqual(event)
		expect(acceptBatch(before, did, NOW).ok).toBe(true)
		const { arranged: _, ...without } = s.state()
		expect(Object.keys(replayBefore75(s.events).goals)).toEqual(Object.keys(without.goals))
	})

	it('works on a list saved before any of this', () => {
		const at = new Date(Date.UTC(2025, 10, 7, 12))
		const s = session(at, saved as NudgeEvent[])
		expect(s.state().arranged).toBeUndefined()
		const shown = dealt(s, 3, at)
		s.run({ type: 'arrange', goalId: shown[2] as string, shown, to: 0 })
		expect(dealt(s, 3, at)).toEqual([shown[2], shown[0], shown[1]])
	})
})

describe('two devices putting notes in order at random', () => {
	it('end up with the same order, whatever happens to the notes meanwhile', () => {
		let bothMoved = 0
		for (let seed = 1; seed <= 120; seed++) {
			const random = numbers(seed * 7919)
			const oneOf = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)] as T
			const clock = { now: NOW }
			const server: NudgeEvent[] = []
			const first = device('both', server, clock)
			const text = LIST.join('\n')
			first.act({ type: 'dump', text, drafts: untangle(text, { now: NOW }) })
			first.save(99)
			const phone = device('phone', server, clock)
			const laptop = device('laptop', server, clock)
			const moves = { phone: 0, laptop: 0 }
			for (let i = 0; i < 8; i++) {
				clock.now = new Date(clock.now.getTime() + Math.floor(random() * 40) * MINUTE)
				const isPhone = random() < 0.5
				const who = isPhone ? phone : laptop
				const shown = dealt(who, isPhone ? 3 : 5, clock.now)
				if (!shown.length) continue
				const goalId = oneOf(shown)
				const what = random()
				if (what < 0.6) {
					const to = Math.floor(random() * shown.length)
					const expected = afterMoving(shown, goalId, to)
					if (who.act({ type: 'arrange', goalId, shown, to })?.length)
						moves[isPhone ? 'phone' : 'laptop']++
					// It shows at once, whatever else is going on.
					expect(dealt(who, isPhone ? 3 : 5, clock.now), `seed ${seed}`).toEqual(expected)
				} else if (what < 0.75) who.act({ type: 'agree', goalId, among: shown })
				else if (what < 0.85) who.act({ type: 'finish', goalId, outcome: 'succeeded' }, goalId)
				else if (what < 0.92) who.act({ type: 'remove', goalId }, goalId)
				else who.undo()
				if (random() < 0.3) who.save(oneOf([1, 2, 99]))
			}
			for (let i = 0; i < 20 && !(phone.isSaved() && laptop.isSaved()); i++)
				for (const who of [phone, laptop]) who.save(oneOf([1, 2, 99]))
			expect(phone.isSaved() && laptop.isSaved(), `seed ${seed} settles`).toBe(true)
			expect(phone.state()).toEqual(laptop.state())
			expect(dealt(phone, 3, clock.now)).toEqual(dealt(laptop, 3, clock.now))
			check(server)
			expect(replay(server).arranged?.ids.length ?? 0).toBeLessThanOrEqual(30)
			if (moves.phone && moves.laptop) bothMoved++
		}
		expect(bothMoved).toBeGreaterThan(40)
	}, 60_000)
})

describe('moves from a clock that was days ahead', () => {
	const SLACK = 5 * MINUTE
	const DAYS = 72
	const real = (saved: NudgeEvent[], waiting: NudgeEvent[], now = NOW) =>
		withRealDates(waiting, replay(saved).arranged, now.getTime(), now.getTime() + SLACK)
	const orderAfter = (events: NudgeEvent[]) => replay(events).arranged?.ids

	it('count as made now, in the order they were made, and the server takes them', () => {
		const s = list()
		const saved = [...s.events]
		s.setNow(later(DAYS))
		const [a, , c] = dealt(s) as [string, string, string]
		const waiting = [...move(s, c, 0), ...move(s, a, 2)]
		const then = orderAfter(s.events)
		expect(acceptBatch(saved, waiting, NOW).ok).toBe(false)
		const dated = real(saved, waiting)
		expect(acceptBatch(saved, dated, NOW)).toEqual({ ok: true })
		expect(orderAfter([...saved, ...dated])).toEqual(then)
	})

	it('never hold up a later move, here or on another device', () => {
		const s = list()
		const saved = [...s.events]
		s.setNow(later(DAYS))
		const [, , c] = dealt(s) as [string, string, string]
		const dated = real(saved, move(s, c, 0))
		const other = session(later(1), [...saved, ...dated])
		const [d] = dealt(other) as [string]
		const next = move(other, d, 2)
		expect(acceptBatch([...saved, ...dated], next, later(1))).toEqual({ ok: true })
		expect(orderAfter(other.events)?.indexOf(d)).toBe(2)
	})

	it('give way to an order another device has saved since', () => {
		const s = list()
		const saved = [...s.events]
		const other = session(later(1), saved)
		const [, , c] = dealt(other) as [string, string, string]
		move(other, c, 0)
		s.setNow(later(DAYS))
		const [a] = dealt(s) as [string]
		const dated = real(other.events, move(s, a, 2), later(2))
		expect(orderAfter([...other.events, ...dated])).toEqual(orderAfter(other.events))
	})

	it('are the same moves when two tabs both date them again', () => {
		const s = list()
		const saved = [...s.events]
		s.setNow(later(DAYS))
		const waiting = move(s, dealt(s)[2] as string, 0)
		const ids = (all: NudgeEvent[]) => all.map(({ id }) => id)
		expect(ids(real(saved, waiting, later(1)))).toEqual(ids(real(saved, waiting)))
	})
})
