import { describe, expect, it } from 'vitest'
import { allBeginningText, beginningFor } from '../begin'
import { contactsIn } from '../contacts'
import { isPlainEnglish } from '../plainEnglish'
import { NOW, session } from './helpers'
import { HELP } from './helpPhrases'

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
