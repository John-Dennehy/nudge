import { describe, expect, it } from 'vitest'
import { allBeginningText, beginningFor } from '../begin'
import { contactsIn } from '../contacts'
import { isPlainEnglish } from '../plainEnglish'
import { NOW, session } from './helpers'

function begin(words: string) {
	const s = session()
	s.dump(words)
	const goals = Object.values(s.state().goals)
	const goal = goals.find(({ status }) => status === 'ready')
	if (!goal) throw new Error('Nothing to do')
	return beginningFor(goal, s.state())
}

describe('something to say on a call', () => {
	it.each([
		['call the dentist about my tooth', '“Hi. I’m calling about my tooth.”'],
		['call the dentist about my tooth on 0113 496 0123', '“Hi. I’m calling about my tooth.”'],
		['phone the council to ask about the bins', '“Hi. I’m calling to ask about the bins.”'],
		['call mum', '“Hi, it’s me. Is now a good time?”'],
		['call the bank', '“Hi. Can you help me with something, please?”'],
		['ring Jo', '“Hi. Is now a good time?”'],
		['ring Jo back on 07700 900123', '“Hi. Is now a good time?”'],
		// Said to the person it's about, "him" would be wrong.
		['call Sam to tell him I’m late', '“Hi. Is now a good time?”'],
		['call Jo about her birthday', '“Hi. Is now a good time?”'],
		['call in to work', '“Hi. Is now a good time?”'],
	])('%s', (typed, words) => {
		expect(begin(typed).opener).toEqual({ label: 'You could say:', words })
	})

	it('never has lines for anything but a call or a message', () => {
		expect(begin('water the plants').opener).toBeNull()
		expect(begin('text Jo').opener).toBeNull()
		expect(begin('email Sam about the invoice').opener?.words).toBe(
			'“Hi. Quick one about the invoice.”',
		)
	})
})

describe('the smallest first movement', () => {
	it.each([
		['call mum', 'Bring up their number.'],
		['water the plants', 'Fill something with water.'],
		['take the bins out', 'Shoes on.'],
		['tidy the desk', 'Take away the cups and rubbish'],
	])('%s', (typed, first) => {
		expect(begin(typed).firstStep).toBe(first)
	})

	it('is only two minutes of it when Nudge knows nothing better', () => {
		const s = session()
		s.dump('try the new kettle')
		const goal = s.goal('Try the new kettle')
		const plain = { ...goal, smart: { ...goal.smart, specific: goal.title } }
		expect(beginningFor(plain, s.state()).firstStep).toBe(
			'Just the first two minutes. Stop there if you like.',
		)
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
