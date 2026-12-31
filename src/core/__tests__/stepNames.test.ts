import { describe, expect, it } from 'vitest'
import { shortName } from '../shortName'
import { kindOf, templateFor } from '../templates'
import { untangle } from '../untangle'
import { NOW } from './helpers'

const stepsFor = (title: string) =>
	templateFor(kindOf(title))
		.starters(title)
		.map((step) => step.title)

describe('step names', () => {
	it.each([
		['Sort out my taxes', 'Find where the paperwork for my taxes is'],
		['Do the council tax', 'Find where the paperwork for the council tax is'],
		[
			'Organise our household budget',
			'Open the website or app for our household budget and log in',
		],
		['Sort out PAYE tax', 'Find the paperwork'],
		['Write my essay', 'Open a blank page and give my essay a title'],
		['Finish the garden website', 'Open the garden website and read where I left off'],
	])('name the thing in “%s” when it reads well', (title, step) => {
		expect(stepsFor(title)).toContain(step)
	})

	it.each([
		// Starting with a verb, and nothing that can go after "for" or "looking at".
		'Open the tax letter',
		'Book the car MOT',
		'Pay the gas bill',
		'Learn to cook',
		'Do my best to finish the essay',
		'Finish reading the insurance letter',
		'Do up the bathroom',
		'Fix it',
		'Write to my sister about the wedding',
		'Write my sister a report',
		'Sort my bank bills out',
		// Starting with a thing.
		'Tax return',
		'The bank called about the loan',
		'Birthday present for Sam',
		'Website',
		'Mum',
		// Long, or cut off.
		'Ask the neighbours whether they would like the old garden furniture before it goes',
		'Find the paperwork for the very complicated insurance claim from the summer holiday',
		'Sort out the invoice that the builder sent to the old address last month',
		'Write a thank-you card for the people who looked after the cat while we were away',
		'Read https://example.com/a/very/long/address',
		'Sort out the tax and',
		'Finish the report for',
	])('use none of the words in “%s”, which would read badly', (title) => {
		const wordless = templateFor(kindOf(title))
			.starters('')
			.map((step) => step.title)
		expect(stepsFor(title)).toEqual(wordless)
	})

	it('hold for goals as they are typed', () => {
		const typed =
			'open the tax letter\nbook the car MOT tomorrow\nask the neighbours whether they would like the old garden furniture before it goes'
		const steps = untangle(typed, { now: NOW }).map((draft) => draft.starters[0]?.title)
		expect(steps).toEqual([
			'Find the paperwork',
			'Give it just two minutes',
			'Give it just two minutes',
		])
	})
})

describe('a name inside a sentence', () => {
	it.each([
		['Book the car MOT', 'Book the car MOT'],
		[
			'Ask the neighbours whether they would like the old garden furniture before it goes',
			'Ask the neighbours…',
		],
		[
			'Write a thank-you card for the people who looked after the cat while we were away',
			'Write a thank-you card for the people…',
		],
		['Ring the council about the missing recycling bin and ask for a new one', 'Ring the council…'],
	])('“%s” becomes “%s”', (title, name) => {
		expect(shortName(title)).toBe(name)
	})

	it('is left out if no part of it makes sense by itself', () => {
		expect(shortName(`Read https://example.com/${'long'.repeat(20)}`)).toBeNull()
		expect(shortName(`Sort out the ${'very '.repeat(12)}untidy garage`)).toBeNull()
	})
})
