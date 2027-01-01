import { describe, expect, it } from 'vitest'
import { calibrate } from '../calibration'
import { isUnchecked, planChecks, toCheck, uncheckedGoals } from '../checking'
import { mendCrossing } from '../crossed'
import { type Command, decide } from '../decide'
import { apply, listGoals, openSteps, replay } from '../journal'
import type { NudgeEvent } from '../types'
import { NOW, olderBigger, olderGoal, session } from './helpers'

const DAY = 86_400_000

/** Says yes to one thing, with what's one tap away in view or not. */
const yes = (s: ReturnType<typeof session>, title: string, isRestOpen = false) =>
	s.run({ type: 'confirm', each: toCheck(s.goal(title), s.state(), NOW).seen(isRestOpen) })

describe('a yes', () => {
	it('makes the guesses they saw their own, the day too', () => {
		const s = session()
		s.dump('call mum')
		expect(s.goal('Call mum').guesses?.dueAt).toBeDefined()
		const before = s.goal('Call mum').smart
		yes(s, 'Call mum')
		const { guesses, smart } = s.goal('Call mum')
		for (const part of ['kind', 'dueAt', 'minutes'] as const)
			expect(guesses?.[part]).toBeUndefined()
		expect(smart).toEqual(before)
		// What was one tap away stays a guess, as they never saw it.
		expect(guesses?.relevant).toBeDefined()
		expect(isUnchecked(s.goal('Call mum'))).toBe(false)
	})

	it('covers the rest too when that was in view', () => {
		const s = session()
		s.dump('call mum')
		yes(s, 'Call mum', true)
		expect(s.goal('Call mum').guesses).toEqual({})
	})

	it('covers something bigger and the first step for it', () => {
		const s = session()
		s.dump('learn some spanish')
		yes(s, 'Learn some spanish')
		expect(s.goal('Learn some spanish').kind).toBe('goal')
		expect(s.goal('Learn some spanish').guesses?.pace).toBeUndefined()
		expect(s.stepOf('Learn some spanish').guesses?.minutes).toBeUndefined()
	})

	it('is a date that counts as missed from then on', () => {
		const s = session()
		s.dump('call mum')
		yes(s, 'Call mum')
		s.setNow(new Date(NOW.getTime() + 20 * DAY))
		s.run({ type: 'expire' })
		expect(s.goal('Call mum').status).toBe('failed')
	})

	it('doesn’t cover what changed since they looked', () => {
		const s = session()
		s.dump('call mum')
		const { seen } = toCheck(s.goal('Call mum'), s.state(), NOW)
		s.run({ type: 'edit', goalId: s.goal('Call mum').id, patch: { minutes: 45 } })
		expect(() => s.run({ type: 'confirm', each: seen(false) })).toThrow('just changed')
		expect(isUnchecked(s.goal('Call mum'))).toBe(true)
	})

	it('still covers the others on the same screen', () => {
		const s = session()
		s.dump('call mum\nbuy milk')
		const seen = ['Call mum', 'Buy milk'].flatMap((title) =>
			toCheck(s.goal(title), s.state(), NOW).seen(false),
		)
		s.run({ type: 'edit', goalId: s.goal('Call mum').id, patch: { minutes: 45 } })
		s.run({ type: 'confirm', each: seen })
		expect(isUnchecked(s.goal('Call mum'))).toBe(true)
		expect(isUnchecked(s.goal('Buy milk'))).toBe(false)
	})

	it('never writes over what was typed on another device first', () => {
		const s = session()
		s.dump('call mum')
		const both = [...s.events]
		const goalId = s.goal('Call mum').id
		const on = (command: Command, id: string) => {
			const state = replay(both)
			let n = 0
			const context = { now: NOW, newId: () => `${id}${++n}`, calibration: calibrate(state) }
			const decision = decide(state, command, context)
			if (!decision.ok) throw new Error(decision.message)
			return decision.events
		}
		const dueAt = new Date(NOW.getTime() + 9 * DAY).toISOString()
		const phone = on({ type: 'edit', goalId, patch: { dueAt, minutes: 45 } }, 'phone')
		const each = toCheck(s.goal('Call mum'), s.state(), NOW).seen(true)
		const computer = on({ type: 'confirm', each }, 'computer')
		const after = [...both, ...phone, ...computer].reduce((state, event: NudgeEvent) => {
			const result = apply(state, event)
			return result.ok ? result.state : state
		}, replay([]))
		const { events, leftOut } = mendCrossing(
			{
				before: replay(both),
				mine: replay([...both, ...computer]),
				theirs: replay([...both, ...phone]),
				after,
			},
			{ now: NOW, newId: () => 'mended', calibration: calibrate(after) },
		)
		const end = replay([...both, ...phone, ...computer, ...events])
		expect(end.goals[goalId]?.smart).toMatchObject({ dueAt, minutes: 45 })
		expect(leftOut).toEqual([])
	})
})

describe('what goes on which screen', () => {
	const plan = (text: string) => {
		const s = session()
		s.dump(text)
		return planChecks(uncheckedGoals(s.state()), NOW).map((screen) =>
			screen.map((id) => s.state().goals[id]?.title),
		)
	}

	it('gives a few things a screen each, the least sure first', () => {
		expect(plan('call mum\nbathroom\nbuy milk')).toEqual([['Bathroom'], ['Call mum'], ['Buy milk']])
	})

	it('puts small, clear things together when there are many', () => {
		const screens = plan('call mum\nbathroom\nbuy milk\npost the letter\nwater the plants')
		expect(screens[0]).toEqual(['Bathroom'])
		expect(screens.at(-1)?.length).toBeGreaterThan(1)
		expect(screens.flat()).toHaveLength(5)
	})

	it('never takes more than six screens, however long the list is', () => {
		const rooms = Array.from({ length: 30 }, (_, i) => `learn skill number ${i + 1}`).join('\n')
		const screens = plan(rooms)
		expect(screens).toHaveLength(6)
		expect(screens.flat()).toHaveLength(30)
	})
})

describe('what’s said about a thing', () => {
	it('marks what Nudge isn’t sure of, and puts that first', () => {
		const s = session()
		s.dump('bathroom')
		const { isKindUnsure, shown } = toCheck(s.goal('Bathroom'), s.state(), NOW)
		expect(isKindUnsure).toBe(true)
		const doubts = shown.map(({ doubt }) => Boolean(doubt))
		expect(doubts[0]).toBe(true)
		expect(doubts).toEqual([...doubts].sort((a, b) => Number(b) - Number(a)))
	})
})

describe('older goals that came with questions', () => {
	it('have what’s missing filled in, and nothing they gave changes', () => {
		const s = session(NOW, [olderGoal()])
		const before = s.goal('Call the dentist').smart
		s.run({ type: 'expire' })
		const goal = s.goal('Call the dentist')
		expect(goal).toMatchObject({ status: 'ready', card: null })
		expect(goal.smart).toMatchObject({
			measurable: before.measurable,
			minutes: before.minutes,
			dueAt: before.dueAt,
		})
		expect(goal.smart.relevant).toBeTruthy()
		// Those are guesses, so they can be checked like any other.
		expect(goal.guesses?.relevant).toBeDefined()
		// Once is enough.
		expect(s.run({ type: 'expire' })).toEqual([])
	})

	it('become something bigger when that’s what they are', () => {
		const vague = olderGoal() as Extract<NudgeEvent, { type: 'dumped' }>
		const [first] = vague.goals
		if (!first) throw new Error('No goal')
		const nothing = { specific: null, measurable: null, minutes: null, relevant: null, dueAt: null }
		const s = session(NOW, [
			{ ...vague, goals: [{ ...first, title: 'Learn some spanish', smart: nothing }] },
		])
		s.run({ type: 'expire' })
		const open = listGoals(s.state(), ({ status }) => status === 'split')
		expect(open.map(({ title, kind }) => [title, kind])).toEqual([['Learn some spanish', 'goal']])
		expect(openSteps(s.state().goals, open[0]?.id ?? '')).toHaveLength(1)
	})

	it('leaves bigger things from before alone', () => {
		const s = session(NOW, [olderBigger('Sort the loft', 'Open the hatch')])
		s.run({ type: 'expire' })
		expect(uncheckedGoals(s.state())).toEqual([])
	})
})
