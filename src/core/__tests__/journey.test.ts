import { describe, expect, it } from 'vitest'
import { apply, replay } from '../journal'
import type { NudgeEvent } from '../types'
import { NOW, olderGoal, session } from './helpers'

const at = (days: number, hours = 0) =>
	new Date(NOW.getTime() + days * 86_400_000 + hours * 3_600_000)

describe('a small goal', () => {
	it('arrives with every part guessed, so nothing is asked', () => {
		const s = session()
		s.dump('call the dentist by Friday')
		const goal = s.goal('Call the dentist')
		expect(goal.status).toBe('ready')
		expect(goal.card).toBeNull()
		expect(goal.smart).toMatchObject({
			specific: 'Call the dentist',
			measurable: expect.any(String),
			minutes: expect.any(Number),
			relevant: expect.any(String),
		})
		// The date from the dump wins over the guess.
		expect(new Date(goal.smart.dueAt ?? '').getDay()).toBe(5)
	})

	it('can have any part changed by the person', () => {
		const s = session()
		s.dump('call the dentist')
		const id = s.goal('Call the dentist').id
		s.run({
			type: 'edit',
			goalId: id,
			title: 'Ring the dentist',
			patch: { minutes: 5, relevant: 'My teeth hurt' },
		})
		expect(s.goal('Ring the dentist').smart).toMatchObject({
			minutes: 5,
			relevant: 'My teeth hurt',
		})
		expect(s.goal('Ring the dentist').status).toBe('ready')
		// Nothing changed means nothing recorded.
		expect(s.run({ type: 'edit', goalId: id, patch: { minutes: 5 } })).toEqual([])
		expect(() =>
			s.run({ type: 'edit', goalId: id, patch: { dueAt: at(-1).toISOString() } }),
		).toThrow(/today or a later day/)
	})
})

describe('a bigger goal', () => {
	it('splits into a guessed first step, and a finished one brings the next', () => {
		const s = session()
		s.dump('sort out my taxes')
		expect(s.goal('Sort out my taxes')).toMatchObject({ status: 'split', card: null })
		const step = s.goal('Find where the paperwork for my taxes is')
		expect(step).toMatchObject({ status: 'ready', parentId: s.goal('Sort out my taxes').id })
		expect(step.smart.relevant).toBe('Part of “Sort out my taxes”')

		s.run({ type: 'agree', goalId: step.id })
		s.run({ type: 'finish', goalId: step.id, outcome: 'succeeded' })
		expect(s.goal('Sort out my taxes')).toMatchObject({
			status: 'split',
			card: null,
			stepsDone: ['Find where the paperwork for my taxes is'],
		})
		expect(s.stepOf('Sort out my taxes').title).not.toBe(step.title)
	})
})

describe('an older goal with a question waiting', () => {
	it('becomes ready once the person fills in the missing part', () => {
		const s = session()
		s.events.push(olderGoal())
		expect(s.goal('Call the dentist').status).toBe('shaping')
		s.run({ type: 'edit', goalId: 'g1', patch: { relevant: 'My teeth hurt' } })
		expect(s.goal('Call the dentist')).toMatchObject({ status: 'ready', card: null })
	})
})

describe('one agreed task', () => {
	it('moves the previous one back when another is picked', () => {
		const s = session()
		s.dump('call mum today\ntext Jo today')
		s.run({ type: 'agree', goalId: s.goal('Call mum').id })
		s.run({ type: 'agree', goalId: s.goal('Text Jo').id })
		expect(s.goal('Call mum').status).toBe('ready')
		expect(s.state().agreedId).toBe(s.goal('Text Jo').id)
	})
})

describe('deadlines', () => {
	it('fail goals by themselves once the due date passes, recording whether they were started', () => {
		const s = session()
		s.dump('call mum today\ntext Jo today\nwrite the report next week')
		s.run({ type: 'agree', goalId: s.goal('Text Jo').id })
		s.run({ type: 'putBack', goalId: s.goal('Text Jo').id })

		s.setNow(at(0, 6))
		expect(s.run({ type: 'expire' })).toEqual([])

		s.setNow(at(1))
		const events = s.run({ type: 'expire' })
		expect(events.map((e) => e.type)).toEqual(['finished', 'finished'])
		expect(s.goal('Call mum')).toMatchObject({
			status: 'failed',
			auto: true,
			cause: 'never-started',
		})
		expect(s.goal('Text Jo')).toMatchObject({
			status: 'failed',
			auto: true,
			cause: 'ran-out-of-time',
		})
		expect(s.state().agreedId).toBeNull()
		expect(s.goal('Write the report').status).not.toBe('failed')
	})

	it('never fail what someone is in the middle of, even days later', () => {
		const s = session()
		s.dump('text Jo today')
		const { id } = s.goal('Text Jo')
		s.run({ type: 'agree', goalId: id })
		s.setNow(at(3))
		expect(s.run({ type: 'expire' })).toEqual([])
		expect(s.state().agreedId).toBe(id)
		// Putting it back must not fail it a moment later.
		s.run({ type: 'putBack', goalId: id })
		expect(s.run({ type: 'expire' })).toEqual([])
		expect(s.goal('Text Jo').status).toBe('ready')
	})

	it('never fail it for starting something else instead, either', () => {
		const s = session()
		s.dump('text Jo today\ncall mum')
		s.run({ type: 'agree', goalId: s.goal('Text Jo').id })
		s.setNow(at(3))
		s.run({ type: 'agree', goalId: s.goal('Call mum').id })
		s.run({ type: 'expire' })
		expect(s.goal('Text Jo').status).toBe('ready')
	})

	it('give a failed step’s bigger goal another way in', () => {
		const s = session()
		s.dump('sort out my taxes')
		s.setNow(at(3))
		s.run({ type: 'expire' })
		expect(s.goal('Sort out my taxes').status).toBe('split')
		expect(s.stepOf('Sort out my taxes').status).toBe('ready')
	})
})

describe('reflection and fresh tries', () => {
	it('offers a smaller first step after something was never started', () => {
		const s = session()
		s.dump('tidy the desk today')
		s.setNow(at(1))
		s.run({ type: 'expire' })
		s.run({
			type: 'reflect',
			goalId: s.goal('Tidy the desk').id,
			reflection: { reasonable: true, overwhelmed: false },
			retry: true,
		})
		const retry = Object.values(s.state().goals).find((g) => g.source === 'retry')
		expect(retry).toMatchObject({ status: 'ready', retryOf: s.goal('Tidy the desk').id })
		expect(retry?.title).toMatch(/^Just start: /)
		expect(retry?.smart.minutes).toBeLessThan(s.goal('Tidy the desk').smart.minutes ?? 0)
	})

	it('records a reflection on a win without a fresh try', () => {
		const s = session()
		s.dump('call mum today')
		s.run({ type: 'agree', goalId: s.goal('Call mum').id })
		s.run({ type: 'finish', goalId: s.goal('Call mum').id, outcome: 'succeeded' })
		s.run({
			type: 'reflect',
			goalId: s.goal('Call mum').id,
			reflection: { stretched: true, took: 'more' },
			retry: true,
		})
		expect(s.goal('Call mum').reflection).toEqual({ stretched: true, took: 'more' })
		expect(Object.values(s.state().goals).some((g) => g.source === 'retry')).toBe(false)
	})
})

describe('the journal refuses changes that could not happen', () => {
	const s = session()
	s.dump('call mum today')
	s.events.push(olderGoal())
	const goal = s.goal('Call mum')
	const older = s.goal('Call the dentist')
	const base = s.state()
	const event = (body: Partial<NudgeEvent>) =>
		({ id: 'x', at: NOW.toISOString(), ...body }) as NudgeEvent

	it('a goal failing by itself before its due date', () => {
		const result = apply(
			base,
			event({
				type: 'finished',
				goalId: goal.id,
				outcome: 'failed',
				auto: true,
				cause: 'never-started',
			}),
		)
		expect(result).toMatchObject({ ok: false, reason: /due date has passed/ })
	})

	it('finishing a goal that is still being shaped', () => {
		const result = apply(
			base,
			event({ type: 'finished', goalId: older.id, outcome: 'succeeded', auto: false, cause: null }),
		)
		expect(result.ok).toBe(false)
	})

	it('a miss recorded with the wrong cause', () => {
		const result = apply(
			base,
			event({
				type: 'finished',
				goalId: goal.id,
				outcome: 'failed',
				auto: false,
				cause: 'ran-out-of-time',
			}),
		)
		expect(result.ok).toBe(false)
	})

	it('answering a question twice', () => {
		const card = older.card
		const answer = event({
			type: 'answered',
			goalId: older.id,
			cardId: card?.id ?? '',
			optionId: null,
			answer: 'Because',
			effect: { kind: 'set', patch: { relevant: 'Because' } },
		})
		const once = apply(base, answer)
		expect(once.ok).toBe(true)
		if (once.ok) expect(apply(once.state, answer).ok).toBe(false)
	})

	it('and replay names the event that broke', () => {
		expect(() => replay([...s.events, event({ type: 'agreed', goalId: 'nope' })])).toThrow(
			/Event 2 \(agreed\)/,
		)
	})
})
