import { describe, expect, it } from 'vitest'
import { allBeginningText, beginningFor } from '../begin'
import { toCheck } from '../checking'
import { contactsIn } from '../contacts'
import { isPlainEnglish } from '../plainEnglish'
import { ANY_TASK } from '../smallTasks'
import { helpFor } from '../taskHelp'
import type { Goal } from '../types'
import { NOW, session } from './helpers'
import { EVERYDAY, HELP, NO_HELP } from './helpPhrases'

function begin(words: string) {
	const s = session()
	s.dump(words)
	const goals = Object.values(s.state().goals)
	const goal = goals.find(({ status }) => status === 'ready')
	if (!goal) throw new Error('Nothing to do')
	return beginningFor(goal, s.state())
}

describe('help to begin, only when it’s clearly right', () => {
	it.each(HELP)('%s', (typed, first, say, links, done) => {
		const { firstStep, opener, contacts, doneWhen } = begin(typed)
		expect({
			first: firstStep,
			say: opener?.words ?? null,
			links: contacts.map(({ href }) => href).join(' ') || null,
			done: doneWhen,
		}).toEqual({ first, say, links, done })
	})

	it('says what a step is for, once', () => {
		const { heading, firstStep, towards } = begin('sort out my taxes')
		expect(heading).toBe('Find where the paperwork for my taxes is')
		expect(firstStep).toBe('Just this bit. Nothing else.')
		expect(towards).toBe('Sort out my taxes')
	})

	it('is a tap when they typed the number themselves', () => {
		const { firstStep, contacts } = begin('ring mum 07700 900123')
		expect(firstStep).toBeNull()
		expect(contacts[0]).toMatchObject({ label: 'Call 07700 900123', href: 'tel:07700900123' })
	})
})

describe('guesses, only for a whole phrase Nudge knows', () => {
	it.each(EVERYDAY)('helps with “%s”', (typed, first, done) => {
		const { firstStep, doneWhen } = begin(typed)
		expect({ first: firstStep, done: doneWhen }).toEqual({ first, done })
	})

	it.each(NO_HELP)('says nothing about “%s”', (typed) => {
		expect(helpFor(typed)).toBeNull()
		const s = session()
		s.dump(typed)
		const task = Object.values(s.state().goals).find(
			({ status, parentId }) => status === 'ready' && !parentId,
		)
		if (!task) return
		expect(beginningFor(task, s.state())).toMatchObject({ firstStep: null, doneWhen: null })
		// The screens for checking agree: no first step, and only what's true of anything.
		expect(task.smart).toMatchObject({ specific: task.title, measurable: ANY_TASK.doneWhen })
		const { lines } = toCheck(task, s.state(), NOW)
		expect(lines.map(({ label }) => label)).not.toContain('Start')
		expect(lines.find(({ label }) => label === 'Done when')?.words ?? 'maybe').toMatch(/^maybe/)
	})

	it('has plenty of each', () => {
		expect(EVERYDAY.length).toBeGreaterThanOrEqual(80)
		expect(NO_HELP.length).toBeGreaterThanOrEqual(60)
	})
})

describe('a wrong guess saved before Nudge knew better', () => {
	const WRONG: [
		title: string,
		specific: string,
		measurable: string,
		first: string | null,
		done: string | null,
	][] = [
		[
			'Drop the kids at school',
			'Put it in a bag by the door',
			'It’s handed over or posted',
			'Put the shoes and bags by the door',
			'Done when they’re where they need to be.',
		],
		[
			'Change the baby',
			'Look at it and write down what I need',
			'It works, and the tools are put away',
			null,
			null,
		],
		[
			'Wash my hair',
			'Get a cloth and the spray out',
			'It looks clean when I step back',
			'Turn the water on.',
			'Done when it’s washed and rinsed.',
		],
		['Pay my respects to Jim', 'Pay my respects to Jim', "It's paid", null, null],
		['Put my foot down', 'Put my foot down', 'It’s where it should be', null, null],
	]
	/** As it was saved then. */
	const saved = (title: string, specific: string, measurable: string, isTheirs: boolean) => {
		const s = session()
		s.dump(title)
		const goal = s.goal(title)
		const old: Goal = {
			...goal,
			smart: { ...goal.smart, specific, measurable },
			guesses: isTheirs ? {} : { ...goal.guesses, specific: 'fair', measurable: 'fair' },
		}
		return { old, state: { ...s.state(), goals: { ...s.state().goals, [goal.id]: old } } }
	}

	it.each(WRONG)('isn’t shown for “%s”', (title, specific, measurable, first, done) => {
		const { old, state } = saved(title, specific, measurable, false)
		const before = structuredClone(old)
		expect(beginningFor(old, state)).toMatchObject({ firstStep: first, doneWhen: done })
		expect(old).toEqual(before)
	})

	it.each(WRONG)('is shown for “%s” if they wrote it', (title, specific, measurable) => {
		const { old, state } = saved(title, specific, measurable, true)
		const { firstStep, doneWhen } = beginningFor(old, state)
		if (specific !== title) expect(firstStep).toBe(specific)
		expect(doneWhen).toBe(`Done when: ${measurable}`)
	})
})

describe('when to stop', () => {
	it('reads as one sentence when the words are Nudge’s', () => {
		expect(begin('call mum').doneWhen).toBe('Done when the call is made.')
		expect(begin('tidy the desk').doneWhen).toBe('Done when I can see the top of it.')
	})

	it('leaves their own words just as they wrote them', () => {
		const s = session()
		s.dump('call mum')
		const { id } = s.goal('Call mum')
		s.run({ type: 'edit', goalId: id, patch: { measurable: 'The cat is happy' } })
		expect(beginningFor(s.goal('Call mum'), s.state()).doneWhen).toBe('Done when: The cat is happy')
	})
})

describe('what they typed themselves, one tap away', () => {
	it.each([
		['Ring the garage on 0113 496 0123', 'tel:01134960123'],
		['Ring Ana +34 612 345 678', 'tel:+34612345678'],
		['Text Jo on 07700 900123.', 'sms:07700900123'],
		['Call 111 about my rash', 'tel:111'],
		['Email jo.smith+bins@example.co.uk', 'mailto:jo.smith%2Bbins@example.co.uk'],
		['Book it (https://example.com/book?a=1).', 'https://example.com/book?a=1'],
		['Look at www.example.co.uk/a_(b)', 'https://www.example.co.uk/a_(b)'],
	])('%s', (title, href) => {
		expect(contactsIn(title).map((each) => each.href)).toEqual([href])
	})

	it('finds a place on a map', () => {
		const [place] = contactsIn('Return the shoes to 12 High Street, Leeds LS1 4AP')
		expect(place).toMatchObject({ kind: 'map', isAnotherPage: true })
		expect(decodeURIComponent(place?.href ?? '')).toContain('query=12 High Street, Leeds LS1 4AP')
		expect(contactsIn('Meet at ls1 4ap')).toHaveLength(1)
	})

	it.each([
		'Pay order 01134960123',
		'Chase account number 07700 900123',
		'Run 10 minutes in the square',
		'Save £07700900123',
		'Set the code to 1234 5678 90',
		'Call 101 people',
		'Read chapter 12 by 5pm',
		'Ring at5 5pm',
		'Buy 3 large square plates',
		'Do 2 loads close friends',
		'Run 3 laps of the square',
		'Ring 0709 123 4567',
		'Ask about 01/02/2027 10:30',
		'Look at javascript:alert(1)',
		'Look at file:///etc/passwd',
		'Finish e.g.this',
	])('leaves “%s” as words', (title) => {
		expect(contactsIn(title)).toEqual([])
	})

	it('never makes up a contact', () => {
		for (const { smart, title } of Object.values(
			(() => {
				const s = session(NOW)
				s.dump('call the dentist\nbook a haircut\nsort out my taxes\nget fit\npost the parcel')
				return s.state().goals
			})(),
		))
			expect(contactsIn(title, smart.specific, smart.relevant)).toEqual([])
	})
})

it('says it all in plain English', () => {
	expect(allBeginningText().filter((words) => !isPlainEnglish(words))).toEqual([])
})
