import { describe, expect, it } from 'vitest'
import { calibrate } from '../calibration'
import { wordsFor } from '../noteWords'
import { curateNudges } from '../nudges'
import { NOW, session } from './helpers'

type Session = ReturnType<typeof session>

const notes = (s: Session) =>
	curateNudges(s.state(), calibrate(s.state()), NOW).map(({ heading, smallPrint }) => [
		heading,
		smallPrint,
	])

/** Gives a goal's first step another name, as an older version of Nudge would have saved it. */
function renameStep(s: Session, goalTitle: string, stepTitle: string) {
	const parent = s.goal(goalTitle)
	const step = Object.values(s.state().goals).find((goal) => goal.parentId === parent.id)
	s.run({ type: 'edit', goalId: step?.id ?? '', title: stepTitle, patch: {} })
}

describe('the words on a note', () => {
	it('lead with the goal when the step does not say what it is about', () => {
		const s = session()
		s.dump('book the car MOT\nplan mum’s 70th birthday party\nsort out the garage')
		expect(notes(s)).toEqual(
			expect.arrayContaining([
				['Book the car MOT', 'Just two minutes to get going.'],
				['Plan mum’s 70th birthday party', 'Just two minutes to get going.'],
				['Sort out the garage', '5 minutes. Put on a song and clear one surface.'],
			]),
		)
	})

	it('say when a way in is due', () => {
		const s = session()
		s.dump('book the car MOT today')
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
		s.dump(goal)
		renameStep(s, goal, step)
		expect(wordsFor(s.goal(step), s.state())).toEqual({ heading: goal, wayIn })
	})

	it('are left alone when someone wrote the step themselves', () => {
		const s = session()
		s.dump('book the car MOT')
		renameStep(s, 'Book the car MOT', 'Open the laptop and read where I left off')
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
		expect(headings).toEqual(expect.arrayContaining(['Sort out my taxes', 'Do my taxes']))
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
