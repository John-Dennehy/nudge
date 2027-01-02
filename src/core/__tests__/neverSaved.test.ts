import { expect, it } from 'vitest'
import { emptyState, replay } from '../journal'
import { withoutNeverSaved } from '../neverSaved'
import { NOW, session } from './helpers'

const HOUR = 60 * 60_000
const later = (ms: number) => NOW.getTime() + ms

it('lets go of something that never saved, once it’s too late to undo taking it off', () => {
	const s = session()
	s.dump('sort the garage')
	s.run({ type: 'remove', goalId: s.goal('Sort the garage').id })
	expect(withoutNeverSaved(emptyState(), s.events, later(HOUR / 2))).toBe(s.events)
	expect(withoutNeverSaved(emptyState(), s.events, later(2 * HOUR))).toEqual([])
})

it('the same once a new name has made it another kind of thing, and never only half of it', () => {
	const s = session()
	s.dump('sort the garage')
	s.run({
		...{ type: 'edit', goalId: s.goal('Sort the garage').id, patch: {} },
		title: 'Ring the skip firm',
	})
	expect(withoutNeverSaved(emptyState(), s.events, later(2 * HOUR))).toBe(s.events)
	s.run({ type: 'remove', goalId: s.goal('Ring the skip firm').id })
	expect(withoutNeverSaved(emptyState(), s.events, later(2 * HOUR))).toEqual([])
})

it('keeps what is still on the list, and what was done', () => {
	const s = session()
	s.dump('call mum')
	s.dump('buy milk')
	s.dump('post the letter')
	s.run({ type: 'remove', goalId: s.goal('Buy milk').id })
	s.run({ type: 'finish', goalId: s.goal('Post the letter').id, outcome: 'succeeded' })
	s.run({ type: 'remove', goalId: s.goal('Post the letter').id })
	const left = replay(withoutNeverSaved(emptyState(), s.events, later(2 * HOUR)))
	expect(Object.values(left.goals).map(({ title }) => title)).toEqual([
		'Call mum',
		'Post the letter',
	])
})

it('keeps all of a change that’s about something else too', () => {
	const s = session()
	s.dump('call mum\nbuy milk')
	s.run({ type: 'remove', goalId: s.goal('Buy milk').id })
	expect(withoutNeverSaved(emptyState(), s.events, later(2 * HOUR))).toBe(s.events)
})

it('never lets go of taking off something that’s saved', () => {
	const s = session()
	s.dump('call mum')
	const saved = s.state()
	const waiting = s.run({ type: 'remove', goalId: s.goal('Call mum').id })
	expect(withoutNeverSaved(saved, waiting, later(2 * HOUR))).toBe(waiting)
})

it('keeps it if letting go would change something else', () => {
	const s = session()
	s.dump('call mum')
	s.run({ type: 'agree', goalId: s.goal('Call mum').id })
	const saved = s.state()
	const before = s.events.length
	s.dump('buy milk')
	// Starting this one put the other back with the rest, where it has to stay.
	s.run({ type: 'agree', goalId: s.goal('Buy milk').id })
	s.run({ type: 'remove', goalId: s.goal('Buy milk').id })
	const waiting = s.events.slice(before)
	expect(saved.agreedId).toBe(s.goal('Call mum').id)
	expect(s.state().agreedId).toBeNull()
	expect(withoutNeverSaved(saved, waiting, later(2 * HOUR))).toBe(waiting)
})
