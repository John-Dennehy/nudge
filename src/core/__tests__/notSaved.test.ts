import { describe, expect, it } from 'vitest'
import { replay } from '../journal'
import { whatIsNotSaved } from '../notSaved'
import { NOW, session } from './helpers'

const decideRemoval = (goalId: string) =>
	({ id: 'gone', at: NOW.toISOString(), type: 'removed', goalId }) as const

describe('what could not be saved', () => {
	it('is named by the goal that was added', () => {
		const s = session()
		s.dump('paint the fence')
		expect(whatIsNotSaved(s.events, s.state())).toMatchObject({
			what: '“Paint the fence”',
			kind: 'new',
		})
	})

	it('counts a bigger goal and its first step as one', () => {
		const s = session()
		s.dump('sort out the garage')
		expect(whatIsNotSaved(s.events, s.state())?.what).toBe('“Sort out the garage”')
		s.dump('call mum\ncall dad')
		expect(whatIsNotSaved(s.events, s.state())?.what).toBe('“Sort out the garage” and 2 more')
	})

	it('never says a worrying name back', () => {
		const s = session()
		s.dump('call the bank')
		const { id: goalId } = s.goal('Call the bank')
		// From before there was a panel for it (ADR 11), or for these words.
		const events = s.events.map((event) =>
			event.type === 'dumped'
				? { ...event, goals: event.goals.map((goal) => ({ ...goal, title: 'I want to die' })) }
				: event,
		)
		expect(whatIsNotSaved(events, replay(events))?.what).toBe('Something you added')
		const removed = decideRemoval(goalId)
		expect(whatIsNotSaved([removed], replay(events))?.what).toBe(
			'Your change to something on your list',
		)
	})

	it('is a change, when the goal itself was saved before', () => {
		const s = session()
		s.dump('call the bank')
		const goalId = s.goal('Call the bank').id
		const changes = s.run({ type: 'agree', goalId })
		expect(whatIsNotSaved(changes, s.state())).toEqual({
			changeIds: changes.map((change) => change.id),
			what: 'Your change to “Call the bank”',
			kind: 'change',
		})
		// Taking it off the list matters too, as it's still on the list elsewhere.
		const removed = s.run({ type: 'remove', goalId })
		expect(whatIsNotSaved(removed, s.state())?.what).toBe('Your change to “Call the bank”')
	})

	it('is nothing once a goal that was never saved is removed', () => {
		const s = session(NOW)
		s.dump('call the bank')
		s.run({ type: 'remove', goalId: s.goal('Call the bank').id })
		expect(whatIsNotSaved(s.events, s.state())).toBeNull()
		expect(whatIsNotSaved([], s.state())).toBeNull()
	})

	it('is named in short when the name is very long', () => {
		const s = session()
		s.dump(`read https://example.com/${'long'.repeat(30)}`)
		expect(whatIsNotSaved(s.events, s.state())?.what).toMatch(/^“Read https:\/\/example\.com\S*…”$/)
	})

	it('is not "your change" when a goal ran out of time by itself', () => {
		const s = session()
		s.dump('call the bank today')
		s.setNow(new Date(NOW.getTime() + 2 * 86_400_000))
		const changes = s.run({ type: 'expire' })
		expect(whatIsNotSaved(changes, s.state())).toEqual({
			changeIds: changes.map((change) => change.id),
			kind: 'ranOut',
			what: 'The news that “Call the bank” ran out of time',
		})
		// Something they did themselves matters more, and doesn't become news again when time runs out.
		const goalId = s.goal('Call the bank').id
		const reflected = s.run({ type: 'reflect', goalId, reflection: {} })
		expect(whatIsNotSaved([...changes, ...reflected], s.state())).toEqual({
			changeIds: reflected.map((change) => change.id),
			kind: 'change',
			what: 'Your change to “Call the bank”',
		})
	})
})
