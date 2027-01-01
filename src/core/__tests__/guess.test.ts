import { describe, expect, it } from 'vitest'
import { calibrate } from '../calibration'
import { goalLine, guessDue, guessParts, whereItStands } from '../guess'
import { emptyState } from '../journal'
import { isPlainEnglish } from '../plainEnglish'
import type { Goal } from '../types'
import { untangle } from '../untangle'
import { NOW, session } from './helpers'

const calibration = calibrate(emptyState())
const day = (iso: string) => new Date(iso).getDate()

/** The only thing Nudge makes of some words, with its first step if it's something bigger. */
function understood(text: string) {
	const s = session()
	s.dump(text)
	const all = Object.values(s.state().goals)
	const [goal, ...others] = all.filter(({ parentId }) => !parentId) as [Goal, ...Goal[]]
	expect(others, `only one thing in “${text}”`).toEqual([])
	return { goal, step: all.find(({ parentId }) => parentId === goal.id) }
}

describe('guessing a due date', () => {
	it('is today for something quick, and tomorrow for anything longer', () => {
		expect(day(guessDue(10, NOW, calibration))).toBe(5)
		expect(day(guessDue(45, NOW, calibration))).toBe(6)
	})

	it('moves to tomorrow late in the evening', () => {
		expect(day(guessDue(10, new Date(2025, 10, 5, 21), calibration))).toBe(6)
	})

	it('gives more room when goals keep running out of time', () => {
		expect(day(guessDue(45, NOW, { ...calibration, dueShiftDays: 2 }))).toBe(8)
	})
})

describe('a long-term goal', () => {
	it.each([
		['learn Spanish by summer', 'Do one 5-minute Spanish lesson', /short chat in Spanish/],
		['get fit', 'Go once round the block', /climb the stairs/],
		['find a new job', 'Save one job advert that looks interesting', /said yes to a job/],
		['learn to drive this year', 'Find my provisional licence and check its date', /driving test/],
		['I want to lose a stone before my wedding in September', /easy meal/, 'I’ve lost a stone'],
		['save £2000 for a holiday by Christmas', /Move £1/, 'There’s £2000 in the pot'],
		['learn to juggle', 'Watch one short video on how to juggle', /without any help/],
		['drink more water', 'Fill a water bottle and put it where I sit', /bottle of water/],
		['sort my life out', /three things bothering me/, /where things are/],
		['start meditating', 'Try meditating for two minutes', /most weeks/],
		['get back into painting', 'Try painting for two minutes', /most weeks/],
		['stop biting my nails', /last time I did it/, /a whole week/],
		['stop being so stressed all the time', /one thing weighing on me/, /manageable/],
	])(
		'is heard in “%s”, with a real first step and a sign of getting there',
		(text, first, sign) => {
			const { goal, step } = understood(text)
			expect(goal).toMatchObject({ kind: 'goal', status: 'split', guesses: { kind: 'fair' } })
			expect(step?.title).toMatch(first)
			expect(goal.smart.measurable).toMatch(sign)
			expect(goal.smart.minutes).toBeNull()
			expect(goal.pace).toBe('10 minutes, three times a week')
		},
	)

	it.each(['be more confident', 'have a baby', 'stop spending so much'])(
		'is a modest guess for “%s”, marked as unsure',
		(text) => {
			const { goal, step } = understood(text)
			expect(goal.kind).toBe('goal')
			expect(goal.guesses).toMatchObject({ kind: 'unsure', measurable: 'unsure' })
			expect(step?.title).toBe('Write one line on what would be different')
		},
	)

	it('with no date is looked at again in four weeks, and that’s only a guess', () => {
		const { goal } = understood('get fit')
		expect(new Date(goal.smart.dueAt ?? '')).toEqual(new Date(2025, 11, 3, 23, 59))
		expect(goal.guesses?.dueAt).toBe('unsure')
		expect(whereItStands(goal, NOW)).toBe(
			'A long-term goal. Nudge will ask if you still want it on Wednesday 3 December.',
		)
	})

	it('keeps time words in its name, with the day they mean', () => {
		const { goal, step } = understood('learn Spanish by summer')
		expect(goal.title).toBe('Learn Spanish by summer')
		expect(new Date(goal.smart.dueAt ?? '')).toEqual(new Date(2026, 5, 1, 23, 59))
		expect(goal.guesses).not.toHaveProperty('dueAt')
		// The day is the goal's, so its first step isn't rushed.
		expect(step?.guesses?.dueAt).toBe('unsure')
	})
})

describe('a bigger job', () => {
	it.each([
		['the car is making a funny noise', /Write down when it happens/, /in a few words/],
		['my phone screen is cracked', /what a repair would cost/, /price/],
		['sort the garage', 'Put on a song and clear one surface', 'One surface is clear'],
		['renew my passport', 'Find the old one and check its date', 'I know when it runs out'],
		['plan mum’s 70th birthday party', 'Write down who should be there', /names are written down/],
		['reply to all my emails', 'Reply to the one message that matters most', 'One reply is sent'],
		['do something about the damp', 'Take a photo of the problem', /photo on my phone/],
		['finish my essay', 'Open it and read the last bit I wrote', 'I know where I got to'],
		['dentist', 'Find the phone number or booking page', 'It’s in front of me'],
		['there’s a form from school', 'Find it and put it where I’ll see it', /where I’ll see it/],
		['I’m worried about mum', 'Write down what’s bothering me most', /not in my head/],
	])('“%s” splits into steps without being treated as a life goal', (text, first, doneWhen) => {
		const { goal, step } = understood(text)
		expect(goal).toMatchObject({ kind: 'job', status: 'split', pace: null })
		expect(step?.title).toMatch(first)
		expect(step?.smart.measurable).toMatch(doneWhen)
	})

	it.each(['mum', 'that thing for Claire', 'work'])(
		'is what a fragment such as “%s” becomes: the first step is to say what it is',
		(text) => {
			const { goal, step } = understood(text)
			expect(goal).toMatchObject({ kind: 'job', guesses: { kind: 'unsure' } })
			expect(step?.title).toBe('Jot down what needs doing')
			expect(step?.smart.measurable).toBe('It’s written down in a few words')
		},
	)
})

describe('a quick task', () => {
	it.each([
		['take the bins out tonight', 5, 'The bins are outside'],
		['put a wash on', 5, 'The machine is running'],
		['call the school about the trip', 5, 'The call is made'],
		['email HR about my holiday', 5, "It's sent"],
		['book the car MOT', 10, 'It’s booked, with a day and a time'],
		['buy milk, eggs and bread', 15, 'It’s bought'],
		['cook something proper for dinner', 40, 'It’s on the table'],
		['dentist appointment Tuesday at 3pm', 60, 'I’ve been'],
		['the kids need new shoes', 15, 'It’s bought'],
		['get rid of the old sofa', 20, 'It’s out of the house'],
	])('“%s” has a believable size and something to see at the end', (text, minutes, doneWhen) => {
		const { goal } = understood(text)
		expect(goal).toMatchObject({ kind: 'task', status: 'ready' })
		expect(goal.smart).toMatchObject({ minutes, measurable: doneWhen })
	})

	it('takes the size, the day and the reason from what was said, and knows they aren’t guesses', () => {
		const { goal } = understood('go for a 20 minute walk on Friday because I’m stiff')
		expect(goal.smart).toMatchObject({ minutes: 20, relevant: 'I’m stiff' })
		expect(day(goal.smart.dueAt ?? '')).toBe(7)
		for (const part of ['minutes', 'relevant', 'dueAt']) {
			expect(goal.guesses).not.toHaveProperty(part)
		}
	})

	it('never claims to know why it matters', () => {
		const { goal } = understood('pay the gas bill')
		expect(goal.smart.relevant).toBe('It’s one less thing on my mind')
		expect(goal.guesses?.relevant).toBe('unsure')
	})
})

describe('guessing every part', () => {
	const SAID = [
		'reply to the email from the landlord',
		'clean the kitchen',
		'birthday present for Sam',
		'mum',
		'get fit',
		'be happier',
		'sort out the loft',
		'wibble the frobnicator',
	]

	it.each(SAID)('fills them all in plain English, and never with just “It’s done”: %s', (text) => {
		const { goal, step } = understood(text)
		for (const { smart } of step ? [goal, step] : [goal]) {
			for (const part of [smart.specific, smart.measurable, smart.relevant]) {
				expect(part).toBeTruthy()
				expect(isPlainEnglish(part ?? '')).toBe(true)
			}
			expect(smart.measurable).not.toMatch(/^(?:it['’]s|that one step is) done$/i)
			expect(new Date(smart.dueAt ?? 0).getTime()).toBeGreaterThan(NOW.getTime())
		}
	})

	it('learns from how long things really take', () => {
		const [draft] = untangle('call the bank', { now: NOW })
		if (!draft) throw new Error('Nothing heard')
		const slower = guessParts(draft, NOW, { ...calibration, minutesFactor: 2 })
		expect(slower.smart.minutes).toBe(10)
	})

	it('suggests an easier pace when a lot runs out of time', () => {
		const [draft] = untangle('get fit', { now: NOW })
		if (!draft) throw new Error('Nothing heard')
		expect(guessParts(draft, NOW, { ...calibration, pitch: 'smaller' }).pace).toBe(
			'5 minutes, twice a week',
		)
	})
})

describe('a goal as one sentence', () => {
	const lineFor = (text: string) => goalLine(understood(text).goal, NOW)

	it('says the day someone gave, and “maybe” when it’s a guess', () => {
		expect(lineFor('call the bank today')).toBe('Call the bank · 5 min · today')
		expect(lineFor('call the bank')).toBe('Call the bank · 5 min · maybe today')
	})

	it('has no minutes for anything bigger', () => {
		expect(lineFor('get fit')).toBe('Get fit')
		expect(lineFor('sort the garage by Friday')).toBe('Sort the garage · Friday')
	})
})
