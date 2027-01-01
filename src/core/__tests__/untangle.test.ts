import { describe, expect, it } from 'vitest'
import { goalLine } from '../guess'
import { cleanIdea, hearWhen, hearWhy, splitIdeas } from '../ideas'
import { listGoals } from '../journal'
import type { Goal } from '../types'
import { draftFromSuggestion, type Suggestion, untangle } from '../untangle'
import { NOW, session } from './helpers'

describe('splitIdeas', () => {
	it('splits lines, bullets, sentences and joined actions', () => {
		expect(
			splitIdeas('- call mum and book the dentist\n* I need to sort out my taxes. Also email Sam'),
		).toEqual(['Call mum', 'Book the dentist', 'Sort out my taxes', 'Email Sam'])
	})

	it('keeps "and" inside a single thing', () => {
		expect(splitIdeas('buy salt and pepper')).toEqual(['Buy salt and pepper'])
		expect(splitIdeas('wash the car and hoover it')).toEqual(['Wash the car and hoover it'])
		expect(splitIdeas('ring the council about the bin and ask for a new one')).toHaveLength(1)
	})

	it('drops filler words', () => {
		expect(cleanIdea('ugh I really need to text Jo!!')).toBe('Text Jo')
		expect(cleanIdea("don't forget to water the plants")).toBe('Water the plants')
		expect(cleanIdea('I still haven’t done my tax return')).toBe('Do my tax return')
	})

	it.each([
		[
			"so I've been thinking I really need to call the bank about the loan and the kids need new shoes and I still haven't done my tax return",
			['Call the bank about the loan', 'The kids need new shoes', 'Do my tax return'],
		],
		[
			'um right so I keep meaning to ring the doctor about my knee but I never get round to it and oh I need to buy a card for Dave',
			['Ring the doctor about my knee', 'Buy a card for Dave'],
		],
		[
			"I don't know where to start there's the washing and the dishes and I haven't replied to Priya and work is a nightmare",
			['The washing', 'The dishes', 'Reply to Priya', 'Work is a nightmare'],
		],
		["dentist, gas bill, mum's birthday", ['Dentist', 'Gas bill', "Mum's birthday"]],
		[
			'today has been a lot, I need to eat something, I should probably put a wash on, the cat needs worming tablets',
			['Eat something', 'Put a wash on', 'The cat needs worming tablets'],
		],
		[
			"I don't know where to start and Jess wants me to look at her CV and honestly I'd really like to get back into painting",
			['Jess wants me to look at her CV', 'Get back into painting'],
		],
		[
			'don’t let me forget to post Leo’s form, mum’s lamp needs a bulb',
			['Post Leo’s form', 'Mum’s lamp needs a bulb'],
		],
	])('hears each thing in a ramble or a list: %s', (said, heard) => {
		expect(splitIdeas(said)).toEqual(heard)
	})

	it.each([
		["don't let me forget Sam's birthday card", "Sam's birthday card"],
		["I mustn't forget to ring the vet", 'Ring the vet'],
		['please remind me to book the MOT', 'Book the MOT'],
		['never got round to calling the plumber', 'Call the plumber'],
		["I still haven't got round to writing the cards", 'Write the cards'],
	])('hears what’s still to do: %s', (said, heard) => {
		expect(splitIdeas(said)).toEqual([heard])
	})

	it.each(['When I get paid, I need to pay the rent', "If it's dry, we should cut the grass"])(
		'keeps the first half with the second: %s',
		(said) => {
			expect(splitIdeas(said)).toEqual([said])
		},
	)

	it('keeps a reason with what it’s for', () => {
		const said = 'tidy the living room so the kids can play'
		expect(splitIdeas(said)).toHaveLength(1)
		expect(hearWhy(said)).toBe('So the kids can play')
	})

	it('doesn’t take a reason for another thing to do', () => {
		expect(splitIdeas('set an alarm so I don’t miss the bus')).toHaveLength(1)
		expect(splitIdeas("set an alarm so I don't miss the bus")).toHaveLength(1)
	})

	it('keeps words with nothing to do in them if there’s nothing else', () => {
		expect(splitIdeas("I don't know where to start")).toHaveLength(1)
	})
})

describe('a day that’s there but can’t be read', () => {
	const added = (text: string) => {
		const s = session()
		s.dump(text)
		const goal = listGoals(s.state())[0] as Goal
		return { goal, line: goalLine(goal, NOW) }
	}

	it.each(['pay the fine by 31 Feb', 'pay the fine by 31/2', 'pay the fine by the 45th'])(
		'stays in the name, and is flagged rather than guessed over: %s',
		(text) => {
			const { goal, line } = added(text)
			expect(goal.title.toLowerCase()).toBe(text.toLowerCase())
			expect(goal.guesses?.dueAt).toBe('unsure')
			expect(line).toMatch(/day not clear$/)
			// It mustn't fail tonight over a day nobody gave.
			expect(Date.parse(goal.smart.dueAt ?? '') - NOW.getTime()).toBeGreaterThan(6 * 86_400_000)
		},
	)

	it('is used as a guess when it’s in the middle of a name', () => {
		expect(added('take Leo on Saturday swimming').line).toMatch(/maybe Saturday$/)
	})

	it.each(['ask Dan if he can do Tuesday', 'plan the weekend'])(
		'isn’t when to do it, if it’s what it’s about: %s',
		(text) => expect(added(text).line).toMatch(/maybe today$/),
	)

	it.each(['reply to Sam about the 15th', 'fix the light on the second floor', 'call mum'])(
		'isn’t seen where there isn’t one: %s',
		(text) => {
			expect(added(text).line).not.toMatch(/not clear/)
		},
	)
})

describe('hearWhen', () => {
	it.each([
		['Reply to Sam about the weekend'],
		['Email Karen about the meeting on Thursday'],
		['Ask Dan if he can do Tuesday'],
		['Plan the weekend'],
		['Buy sun cream'],
	])('leaves “%s” whole, as the day is part of what it’s about', (idea) => {
		expect(hearWhen(idea, NOW)).toEqual({ title: idea, dueAt: null })
	})

	it.each([
		['Call mum tomorrow morning', 'Call mum in the morning', 6],
		['Dentist appointment Friday at 3pm', 'Dentist appointment at 3pm', 7],
		['Water the plants every Sunday', 'Water the plants every Sunday', 9],
		['Buy sun cream for Friday', 'Buy sun cream', 7],
		["Mum's birthday is on the 14th", "Mum's birthday", 14],
		["Finish the slides for tomorrow's talk", "Finish the slides for tomorrow's talk", 6],
	])('hears the day in “%s”', (idea, title, date) => {
		const heard = hearWhen(idea, NOW)
		expect(heard.title).toBe(title)
		expect(heard.dueAt?.getDate()).toBe(date)
	})
})

describe('untangle', () => {
	it('keeps what was said apart from what will be guessed', () => {
		const [call, taxes] = untangle('call the dentist by Friday\nsort out my taxes', { now: NOW })
		expect(call).toMatchObject({ title: 'Call the dentist', kind: 'task' })
		expect(Object.keys(call?.said ?? {})).toEqual(['dueAt'])
		expect(new Date(call?.said.dueAt ?? '').getDate()).toBe(7)
		expect(taxes).toMatchObject({ title: 'Sort out my taxes', kind: 'job', said: {} })
	})

	it('takes the whole date phrase out of the title', () => {
		const [taxes, weekend] = untangle(
			'sort out my taxes by the end of the month\ntidy up by the weekend',
			{ now: NOW },
		)
		expect(taxes?.title).toBe('Sort out my taxes')
		expect(new Date(taxes?.said.dueAt ?? '').getDate()).toBe(30)
		expect(weekend?.title).toBe('Tidy up')
	})
})

describe('what the AI suggests', () => {
	const suggestion: Suggestion = {
		title: 'Call the dentist',
		big: false,
		minutes: 5,
		specific: null,
		measurable: null,
		relevant: null,
		when: null,
		starters: [],
	}
	const draft = (said: string, changes: Partial<Suggestion>) =>
		draftFromSuggestion({ ...suggestion, ...changes }, said, { now: NOW })

	it('uses a day only if they said it, and marks one it made up as a guess', () => {
		expect(draft('dentist by friday', { when: 'by Friday' }).said.dueAt).toBeTruthy()
		const madeUp = draft('dentist', { when: 'tomorrow' })
		expect(madeUp.said).toEqual({})
		expect(madeUp.hunches.dueAt).toBeTruthy()
	})

	it('checks a reason against what they wrote', () => {
		const relevant = 'My tooth is hurting'
		expect(draft('dentist, my tooth is hurting', { relevant }).said).toEqual({ relevant })
		expect(draft('dentist', { relevant: 'Healthy teeth are important' }).said).toEqual({})
	})

	it('keeps time words it took out of the name', () => {
		const spanish = { title: 'Learn Spanish', big: true, minutes: 120 }
		expect(draft('learn spanish by summer', { ...spanish, when: 'by summer' }).title).toBe(
			'Learn Spanish by summer',
		)
		const nursery = { title: 'Paint the nursery', big: true, minutes: 120 }
		expect(
			draft('paint the nursery before the baby comes', {
				...nursery,
				when: 'before the baby comes',
			}).title,
		).toBe('Paint the nursery before the baby comes')
	})

	it('throws away parts that say nothing', () => {
		const empty = draft('dentist', { measurable: "It's done", specific: 'Start' })
		expect(empty.hunches).toEqual({ minutes: 5 })
	})

	it('never lets a vague wish through as a quick task', () => {
		expect(draft('get fit', { title: 'Get fit', minutes: 15 }).kind).toBe('goal')
	})

	it('trusts it about size for anything else', () => {
		const starters = [1, 2, 3].map((n) => ({ title: `Step ${n}`, minutes: 5 }))
		const big = draft('the thing', { title: 'The thing', big: true, minutes: 90, starters })
		expect(big).toMatchObject({ kind: 'job', steps: starters })
		expect(draft('the thing', { title: 'The thing' }).kind).toBe('task')
	})
})

it.each([
	['9.30am dentist', 'Dentist at 9.30am'],
	['9:30 am dentist tomorrow', 'Dentist at 9:30 am'],
	['9.30 dentist', '9.30 dentist'],
	['9am to 11am yoga', '9am to 11am yoga'],
	['9am dentist because my tooth hurts', '9am dentist because my tooth hurts'],
	['1. buy milk', 'Buy milk'],
	['2)ring mum', 'Ring mum'],
])('a time at the start of a line is kept, and a list number isn’t: “%s”', (said, title) => {
	expect(untangle(said, { now: NOW }).map((draft) => draft.title)).toEqual([title])
})
