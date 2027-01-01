import { describe, expect, it } from 'vitest'
import { calibrate } from '../calibration'
import { wordsFor } from '../noteWords'
import { curateNudges } from '../nudges'
import { NOW, olderBigger, session } from './helpers'

type Session = ReturnType<typeof session>

const notes = (s: Session) =>
	curateNudges(s.state(), calibrate(s.state()), NOW).map(({ heading, smallPrint }) => [
		heading,
		smallPrint,
	])

describe('the words on a note', () => {
	it('lead with the goal when the step does not say what it is about', () => {
		const s = session()
		s.dump('plan mum’s 70th birthday party\nsort out the garage')
		s.events.push(olderBigger('Book the car MOT', 'Give it just two minutes'))
		expect(notes(s)).toEqual(
			expect.arrayContaining([
				['Book the car MOT', 'Just two minutes to get going.'],
				['Plan mum’s 70th birthday party', '5 minutes. Write down who should be there.'],
				['Sort out the garage', '5 minutes. Put on a song and clear one surface.'],
			]),
		)
	})

	it('say when a way in is due', () => {
		const s = session()
		const tonight = new Date(2025, 10, 5, 23, 59).toISOString()
		s.events.push(olderBigger('Book the car MOT', 'Give it just two minutes', tonight))
		expect(notes(s)).toEqual([['Book the car MOT', 'Just two minutes to get going. Due today.']])
	})

	it('lead with the step when it does say, and name the goal it is for', () => {
		const s = session()
		s.dump('sort out my taxes')
		expect(notes(s)).toEqual([
			[
				'Find where the paperwork for my taxes is',
				'5 minutes. A tiny step towards “Sort out my taxes”.',
			],
		])
	})

	it.each([
		[
			'Book the car MOT',
			'Spend two minutes looking at book the car MOT',
			'Give it just two minutes',
		],
		[
			'Open the tax letter',
			'Find where the paperwork for open the tax letter is',
			'Find the paperwork',
		],
		['Book the car MOT', 'Just start: give it just two minutes', 'Give it just two minutes'],
	])('read well for “%s” with a step saved as “%s”', (goal, step, wayIn) => {
		const s = session()
		s.events.push(olderBigger(goal, step))
		expect(wordsFor(s.goal(step), s.state())).toEqual({ heading: goal, wayIn })
	})

	it('are left alone when someone wrote the step themselves', () => {
		const s = session()
		s.events.push(olderBigger('Book the car MOT', 'Open the laptop and read where I left off'))
		expect(notes(s)[0]?.[0]).toBe('Open the laptop and read where I left off')
	})

	it('never give two different goals the same heading', () => {
		const s = session()
		s.dump('sort out my taxes\ndo my taxes')
		s.dump(
			`ring the council about the ${'very '.repeat(12)}old bin\nring the council about the ${'very '.repeat(12)}old tree`,
		)
		const headings = notes(s).map(([heading]) => heading)
		expect(headings).toHaveLength(4)
		expect(new Set(headings).size).toBe(4)
	})

	it('shorten a long name at a whole word', () => {
		const s = session()
		s.dump(
			'ask the neighbours whether they would like the old garden furniture before it all goes to the tip',
		)
		expect(notes(s)[0]?.[0]).toBe(
			'Ask the neighbours whether they would like the old garden furniture…',
		)
	})
})
