import { describe, expect, it } from 'vitest'
import { calibrate } from '../calibration'
import { CARD_QUESTIONS } from '../cards'
import { KIND_NAMES } from '../kinds'
import { curateNudges, moreDueSoon, passOver, readyGoals } from '../nudges'
import { isPlainEnglish } from '../plainEnglish'
import { allPlaybookText } from '../playbooks'
import { quietProgress } from '../progress'
import { allTaskText } from '../smallTasks'
import { NOW, session } from './helpers'

const at = (days: number) => new Date(NOW.getTime() + days * 86_400_000)

/** n quick goals, each agreed and then either done or left to run out of time. */
function history(outcomes: ('done' | 'missed' | 'never')[]) {
	const s = session()
	outcomes.forEach((outcome, i) => {
		s.setNow(at(i * 2))
		s.dump(`call person${i} today`)
		const title = `Call person${i}`
		if (outcome !== 'never') s.run({ type: 'agree', goalId: s.goal(title).id })
		if (outcome === 'done')
			s.run({ type: 'finish', goalId: s.goal(title).id, outcome: 'succeeded' })
		if (outcome === 'missed') s.run({ type: 'putBack', goalId: s.goal(title).id })
		s.setNow(at(i * 2 + 1))
		s.run({ type: 'expire' })
	})
	return s
}

describe('learning from patterns', () => {
	it('waits for enough results before adjusting anything', () => {
		expect(calibrate(history(['done', 'done', 'done']).state())).toMatchObject({
			pitch: 'steady',
			notes: [],
		})
	})

	it('stretches when nearly everything gets done', () => {
		const c = calibrate(history(Array(6).fill('done')).state())
		expect(c).toMatchObject({
			pitch: 'bigger',
			comfortMinutes: 30,
			dueShiftDays: -1,
			successRate: 1,
		})
		expect(c.notes[0]).toMatch(/slightly bigger/)
	})

	it('eases off when a lot runs out of time, and notices when starting is the hard part', () => {
		const c = calibrate(history(['never', 'never', 'missed', 'never', 'done', 'never']).state())
		expect(c.pitch).toBe('smaller')
		expect(c.neverStartedShare).toBeCloseTo(0.8)
		expect(c.notes.join(' ')).toMatch(/Starting seems to be the hard part/)
	})

	it('stays steady inside the stretch band', () => {
		expect(
			calibrate(history(['done', 'done', 'missed', 'done', 'done', 'missed', 'done']).state())
				.pitch,
		).toBe('steady')
	})
})

describe('focus cards', () => {
	function readyList() {
		const s = session()
		s.dump('call mum today\nwrite the report next week\ntidy the desk by Friday\nsort out my taxes')
		return s
	}
	const cards = (s: ReturnType<typeof session>, now = NOW) =>
		curateNudges(s.state(), calibrate(s.state()), now)
	const minutesOf = (s: ReturnType<typeof session>, id: string) =>
		s.state().goals[id]?.smart.minutes ?? 0

	it('runs from a quick win, through a step, to the frog, each with a plain reason', () => {
		const s = readyList()
		const picked = cards(s)
		expect(picked.length).toBeGreaterThanOrEqual(3)
		expect(picked.length).toBeLessThanOrEqual(5)
		expect(picked[0]?.kind).toBe('quick')
		expect(picked.at(-1)?.kind).toBe('frog')
		expect(picked.slice(1, -1).length).toBeGreaterThanOrEqual(1)
		expect(new Set(picked.map((n) => n.goalId)).size).toBe(picked.length)
		const smallest = Math.min(
			...Object.values(s.state().goals)
				.filter((g) => g.status === 'ready')
				.map((g) => g.smart.minutes ?? 15),
		)
		expect(minutesOf(s, picked[0]?.goalId ?? '')).toBe(smallest)
		for (const n of picked) {
			expect(n.smallPrint.length).toBeGreaterThan(0)
			expect(isPlainEnglish(n.smallPrint)).toBe(true)
		}
	})

	it('makes the thing that keeps getting put back the frog', () => {
		const s = readyList()
		const desk = s.goal('Tidy the desk')
		s.run({ type: 'agree', goalId: desk.id })
		s.run({ type: 'putBack', goalId: desk.id })
		expect(cards(s).at(-1)).toMatchObject({ goalId: desk.id, kind: 'frog' })
	})

	it('always shows anything urgent or important, up to five cards', () => {
		const s = session()
		s.dump(
			'text Jo today\nbook the boiler service today\npay the council tax today\nwrite the report next week\nsort out my taxes\ntidy the desk by Friday',
		)
		const picked = cards(s)
		expect(picked.length).toBeGreaterThan(3)
		expect(picked.length).toBeLessThanOrEqual(5)
		const urgent = Object.values(s.state().goals).filter(
			(g) =>
				g.status === 'ready' &&
				g.smart.dueAt &&
				Date.parse(g.smart.dueAt) - NOW.getTime() <= 86_400_000,
		)
		expect(urgent.length).toBe(3)
		const shown = new Set(picked.map((n) => n.goalId))
		expect(urgent.filter((g) => !shown.has(g.id))).toEqual([])
		expect(picked.at(-1)?.kind).toBe('frog')
		expect(picked.some((n) => n.kind === 'urgent' && / Due today\.$/.test(n.smallPrint))).toBe(true)
	})

	describe('when little fits on the screen', () => {
		const deal = (s: ReturnType<typeof session>, count: number, now = NOW) => {
			const shown = curateNudges(s.state(), calibrate(s.state()), now, { count })
			const titles = shown.map((n) => s.state().goals[n.goalId]?.title)
			const more = moreDueSoon(
				s.state(),
				shown.map((n) => n.goalId),
				now,
			)
			return { titles, more }
		}

		it('gives every place to urgent goals if there are more than fit, and says how many more', () => {
			const s = session()
			s.dump('write the report next week\ncall mum today\ncall dad today\ncall Jo today')
			s.dump('call Sam today\ncall Priya today\ntidy the desk by Friday')
			const { titles, more } = deal(s, 3)
			expect(titles).toHaveLength(3)
			for (const title of titles) expect(title).toMatch(/^Call /)
			expect(more).toBe('2 more due today')
			expect(deal(s, 5).more).toBeNull()
		})

		it('never leaves out an urgent goal for one that can wait', () => {
			const s = session()
			// The report is the frog, and the desk isn't urgent either.
			s.dump('write the report next week\ntidy the desk by Friday\ncall mum today')
			for (const count of [2, 3]) {
				expect(deal(s, count).titles).toContain('Call mum')
				expect(deal(s, count).more).toBeNull()
			}
		})

		it('says so for tomorrow too, and for a mix of days', () => {
			const lateOn = new Date(2025, 10, 5, 23, 59, 0)
			const s = session()
			s.dump('call mum tomorrow\ncall dad tomorrow\ncall Jo tomorrow')
			expect(deal(s, 2, lateOn).more).toBe('1 more due tomorrow')
			const lateAtNight = new Date(2025, 10, 5, 23, 59, 30)
			const mixed = session()
			mixed.dump('call mum today\ncall dad tomorrow')
			mixed.events.push({
				id: 'soon',
				at: NOW.toISOString(),
				type: 'edited',
				goalId: mixed.goal('Call mum').id,
				patch: { dueAt: new Date(2025, 10, 5, 23, 59, 45).toISOString() },
			})
			expect(moreDueSoon(mixed.state(), [], lateAtNight)).toBe('2 more due by tomorrow')
		})
	})

	it('keeps a second try on the cards because it still matters', () => {
		const s = readyList()
		s.dump('hoover the stairs next week')
		const desk = s.goal('Tidy the desk')
		s.run({ type: 'agree', goalId: desk.id })
		s.run({ type: 'putBack', goalId: desk.id })
		s.run({ type: 'agree', goalId: desk.id })
		s.run({ type: 'putBack', goalId: desk.id })
		const stairs = s.goal('Hoover the stairs')
		s.run({ type: 'agree', goalId: stairs.id })
		s.run({ type: 'putBack', goalId: stairs.id })
		s.run({ type: 'agree', goalId: stairs.id })
		s.run({ type: 'putBack', goalId: stairs.id })
		const shown = cards(s).map((n) => n.goalId)
		expect(shown).toContain(desk.id)
		expect(shown).toContain(stairs.id)
	})

	it.each([2, 3, 5])('fills a screen with room for %i, from the quick win to the frog', (count) => {
		const s = readyList()
		s.dump('post the parcel\nwater the plants\nring the dentist')
		const picked = curateNudges(s.state(), calibrate(s.state()), NOW, { count })
		expect(picked).toHaveLength(count)
		expect(picked[0]?.kind).toBe('quick')
		expect(picked.at(-1)?.kind).toBe('frog')
	})

	it('deals different ones until they run out, then brings them round again', () => {
		const s = readyList()
		s.dump('post the parcel\nwater the plants\nring the dentist')
		const ready = readyGoals(s.state()).map((g) => g.id)
		let passedOver: string[] = []
		const deal = () => {
			const ids = curateNudges(s.state(), calibrate(s.state()), NOW, { count: 3, passedOver }).map(
				(n) => n.goalId,
			)
			passedOver = passOver(passedOver, ids, ready)
			return ids
		}
		const firstRound = Array.from({ length: Math.ceil(ready.length / 3) }, deal)
		expect(firstRound.flat().sort()).toEqual([...ready].sort())
		expect(deal()).toEqual(firstRound[0])
		expect(deal()).toEqual(firstRound[1])
	})

	it('says when something is due, and never brings up what already ran out', () => {
		const s = session()
		s.dump('call mum today\ncall dad today')
		expect(moreDueSoon(s.state(), [], NOW)).toBe('2 more due today')
		// Before Nudge has noticed that their time is up.
		expect(moreDueSoon(s.state(), [], at(1))).toBeNull()
	})

	it('gives short reasons, even for a step of a goal with a very long name', () => {
		const s = session()
		s.dump(
			`sort out the ${'very '.repeat(12)}untidy garage\ntext Jo today\nring the bank\npost the parcel`,
		)
		for (const n of cards(s)) {
			expect(n.smallPrint.length).toBeLessThanOrEqual(65)
			expect(isPlainEnglish(n.smallPrint)).toBe(true)
		}
	})

	it('shows the one thing there is when there is only one', () => {
		const s = session()
		s.dump('text Jo tomorrow')
		expect(cards(s).map((n) => n.kind)).toEqual(['quick'])
	})
})

describe('quiet progress', () => {
	it('counts wins and lessons, today and all time', () => {
		const s = history(['done', 'missed', 'done'])
		const { today, allTime } = quietProgress(
			s.events,
			s.state(),
			new Date(at(4).setHours(0, 0, 0, 0)),
		)
		expect(allTime).toMatchObject({ done: 2, lessons: 1 })
		expect(allTime.untangled).toBeGreaterThanOrEqual(3)
		expect(today).toMatchObject({ done: 1, lessons: 0 })
	})
})

describe('plain English', () => {
	it('holds for every suggestion and question Nudge can show', () => {
		const text = [
			...allPlaybookText(),
			...allTaskText(),
			...Object.values(KIND_NAMES),
			...CARD_QUESTIONS,
		]
		expect(text.filter((t) => !isPlainEnglish(t))).toEqual([])
	})

	it('holds for every learning note', () => {
		const notes = [
			calibrate(history(Array(6).fill('done')).state()).notes,
			calibrate(history(['never', 'never', 'missed', 'never', 'done', 'never']).state()).notes,
		].flat()
		expect(notes.length).toBeGreaterThan(0)
		expect(notes.filter((t) => !isPlainEnglish(t))).toEqual([])
	})
})
