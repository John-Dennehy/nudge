import { describe, expect, it } from 'vitest'
import { whatIsNotSaved } from '../notSaved'
import { NOW, session } from './helpers'

describe('what could not be saved', () => {
	it('is named by the goal that was added', () => {
		const s = session()
		s.dump('paint the fence')
		expect(whatIsNotSaved(s.events, s.state())).toMatchObject({
			what: '“Paint the fence”',
			isNew: true,
		})
	})

	it('counts a bigger goal and its first step as one', () => {
		const s = session()
		s.dump('sort out the garage')
		expect(whatIsNotSaved(s.events, s.state())?.what).toBe('“Sort out the garage”')
		s.dump('call mum\ncall dad')
		expect(whatIsNotSaved(s.events, s.state())?.what).toBe('“Sort out the garage” and 2 more')
	})

	it('is a change, when the goal itself was saved before', () => {
		const s = session()
		s.dump('call the bank')
		const goalId = s.goal('Call the bank').id
		const changes = s.run({ type: 'agree', goalId })
		expect(whatIsNotSaved(changes, s.state())).toEqual({
			goalIds: [goalId],
			what: 'Your change to “Call the bank”',
			isNew: false,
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

	it('has words even when the name is too long to use', () => {
		const s = session()
		s.dump(`read https://example.com/${'long'.repeat(30)}`)
		expect(whatIsNotSaved(s.events, s.state())?.what).toBe('Something you added')
	})
})
