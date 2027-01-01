import { expect, it } from 'vitest'
import { actionFrom, startsWithVerb } from '../actions'

it.each([
	['booked', 'book'],
	['booking', 'book'],
	['renewed', 'renew'],
	['organising', 'organise'],
	['getting', 'get'],
	['done', 'do'],
])('traces “%s” back to “%s”', (said, action) => {
	expect(actionFrom(said)).toBe(action)
})

it.each(['mum', 'wedding', 'red'])('leaves “%s” alone', (word) => {
	expect(actionFrom(word)).toBeNull()
})

it.each(['Thank Jo', 'Reserve a table', 'Facetime Nan', 'Hand in the form', 'Scrub the bath'])(
	'knows the start of “%s”, as smallTasks.ts does',
	(title) => {
		expect(startsWithVerb(title)).toBe(true)
	},
)
