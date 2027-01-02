import { describe, expect, it } from 'vitest'
import { kindOf } from '../kinds'
import { otherWays } from '../otherWays'
import { helpFor } from '../taskHelp'
import { toneOf } from '../tone'
import { failed, session } from './helpers'

/** A child or a pet who's here has to be fed tonight, and that's as everyday as it gets. */
describe('looking after someone who’s here', () => {
	it.each([
		['feed the baby', 'Put what I need within reach'],
		['give the baby her bottle', 'Put what I need within reach'],
		['make up a bottle', 'Get a clean bottle out'],
		['change the babys nappy', 'Get a nappy and the wipes'],
		["change the baby's nappy", 'Get a nappy and the wipes'],
		['change a nappy', 'Get a nappy and the wipes'],
		['wash the baby bottles', 'Put them all by the sink'],
		['sterilise the bottles', 'Put them all by the sink'],
		['make the kids tea', 'See what’s in the fridge'],
		["make the kids' tea", 'See what’s in the fridge'],
		['make tea for the kids', 'See what’s in the fridge'],
		['do the kids packed lunches', 'Get the bread or a plate out'],
		['bath the baby', 'Get a towel out'],
		['get the kids dressed', 'Get their clothes out'],
		['bath the kids', 'Get a towel out'],
		['put the baby to bed', 'Close the curtains in their room'],
		['put the baby down for a nap', 'Close the curtains in their room'],
		['Put the baby down for her nap', 'Close the curtains in their room'],
		['put the kids to bed', 'Close the curtains in their room'],
		['brush the kids teeth', 'Get the toothbrush out'],
		['clean the hamster cage', 'Get a bin bag'],
		["clean out the rabbit's hutch", 'Get a bin bag'],
	])('“%s” starts with “%s”, and fails plainly', (typed, wayIn) => {
		const s = session()
		s.dump(typed)
		const [goal] = Object.values(s.state().goals)
		expect(goal && kindOf(goal)).toBe('task')
		expect(helpFor(goal?.title ?? '')?.startWith).toBe(wayIn)
		const after = failed(typed)
		expect(toneOf(after.goal, after.s.state())).toBe('unsure')
		expect(otherWays(goal?.title ?? '')).toEqual([])
	})

	it.each([
		'get rid of the hamster cage',
		'pack away the baby bottles',
		'empty the hamster cage',
		'clean the cage',
		'sort the baby bottles',
		'put the baby bottles in the loft',
		'give away the baby bottles',
		'clear out the baby’s room',
		'change the baby’s room',
		'wash the baby clothes',
		'wash the baby’s blanket',
		'sell the rabbit hutch',
	])('says nothing about “%s”, which could be a goodbye', (typed) => {
		const help = helpFor(typed)
		expect([help?.startWith, help?.movement, help?.doneWhen].some(Boolean)).toBe(false)
	})
})
