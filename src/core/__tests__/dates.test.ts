import { describe, expect, it } from 'vitest'
import { describeDue, describeMinutes, findDue, looksLikeADay } from '../dates'
import { NOW } from './helpers'

const day = (d: Date) => [d.getDate(), d.getHours(), d.getMinutes()]

describe('findDue', () => {
	it('reads today, tomorrow and weekdays as the end of that day', () => {
		expect(day(findDue('pay it today', NOW)?.dueAt as Date)).toEqual([5, 23, 59])
		expect(day(findDue('call mum tomorrow', NOW)?.dueAt as Date)).toEqual([6, 23, 59])
		expect(day(findDue('send it by Friday', NOW)?.dueAt as Date)).toEqual([7, 23, 59])
		// Today is Wednesday, so "Wednesday" means next week's.
		expect(day(findDue('on wednesday', NOW)?.dueAt as Date)).toEqual([12, 23, 59])
	})

	it('reads relative spans', () => {
		expect(day(findDue('in 3 days', NOW)?.dueAt as Date)).toEqual([8, 23, 59])
		expect(day(findDue('this week', NOW)?.dueAt as Date)).toEqual([9, 23, 59])
		expect(day(findDue('next week', NOW)?.dueAt as Date)).toEqual([16, 23, 59])
		expect(day(findDue('by the end of the month', NOW)?.dueAt as Date)).toEqual([30, 23, 59])
	})

	const FAR: [string, [number, number, number]][] = [
		['by summer', [2026, 5, 1]],
		['this summer', [2026, 7, 31]],
		['by the end of summer', [2026, 7, 31]],
		['this winter', [2026, 1, 28]],
		['by spring', [2026, 2, 1]],
		['by March', [2026, 2, 31]],
		['before March', [2026, 1, 28]],
		['by the end of March', [2026, 2, 31]],
		['in 2027', [2027, 11, 31]],
		['by 2027', [2026, 11, 31]],
		['this year', [2025, 11, 31]],
		['by next year', [2025, 11, 31]],
		['by Christmas', [2025, 11, 24]],
		['by Easter', [2026, 3, 5]],
		['in 6 months', [2026, 4, 5]],
		['in a couple of weeks', [2025, 10, 19]],
		['by 31 January', [2026, 0, 31]],
		['on the 3rd of May', [2026, 4, 3]],
		['by the 20th', [2025, 10, 20]],
		['by the 3rd', [2025, 11, 3]],
		['on Nov 30th', [2025, 10, 30]],
		['18/1', [2026, 0, 18]],
		['by 1/2', [2026, 1, 1]],
		['by 1/2/27', [2027, 1, 1]],
		['by the twelfth', [2025, 10, 12]],
		['on the twenty-first of May', [2026, 4, 21]],
		['due end of Jan', [2026, 0, 31]],
		['end of Jan', [2026, 0, 31]],
		['in a fortnight', [2025, 10, 19]],
		['tmrw', [2025, 10, 6]],
		['this Sat', [2025, 10, 8]],
		['a week on Friday', [2025, 10, 14]],
	]
	it.each(FAR)('reads “%s”', (words, [year, month, date]) => {
		expect(findDue(words, NOW)?.dueAt).toEqual(new Date(year, month, date, 23, 59))
	})

	it('knows a month that is too short for the day', () => {
		const lastOfJanuary = new Date(2026, 0, 31, 10)
		expect(findDue('in a month', lastOfJanuary)?.dueAt).toEqual(new Date(2026, 1, 28, 23, 59))
		expect(findDue('by the 30th', new Date(2026, 1, 3, 10))?.dueAt).toEqual(
			new Date(2026, 2, 30, 23, 59),
		)
	})

	it.each([
		...['Buy sun cream', 'Fix the sat nav', 'March up and down', 'I may go', 'Spring clean'],
		...[
			'Add 1/2 a cup',
			'Open 24/7',
			'By 31 Feb',
			'By 29 Feb',
			'By 31/2',
			'Paint on the second floor',
		],
	])('hears no day in “%s”', (words) => expect(findDue(words, NOW)).toBeNull())

	it('returns the phrase so it can be taken out of the title', () => {
		expect(findDue('Send the invoice by Friday', NOW)?.phrase).toBe('by Friday')
		expect(findDue('Make a cup of tea', NOW)).toBeNull()
	})
})

describe('minutes', () => {
	it('describes sizes and dates in plain words', () => {
		expect(describeMinutes(5)).toBe('5 minutes')
		expect(describeMinutes(60)).toBe('an hour')
		expect(describeMinutes(90)).toBe('1.5 hours')
		expect(describeDue(new Date(2025, 10, 5, 23, 59), NOW)).toBe('today')
		expect(describeDue(new Date(2025, 10, 6, 23, 59), NOW)).toBe('tomorrow')
		expect(describeDue(new Date(2025, 10, 7, 23, 59), NOW)).toBe('Friday')
		expect(describeDue(new Date(2026, 11, 24, 23, 59), NOW)).toBe('Thursday 24 December 2026')
	})

	it('says every day of the year just as the browser would', () => {
		const words = { weekday: 'long', day: 'numeric', month: 'long' } as const
		for (let days = 7; days < 300; days++) {
			const due = new Date(NOW.getFullYear(), NOW.getMonth(), NOW.getDate() + days, 12)
			expect(describeDue(due, NOW)).toBe(due.toLocaleDateString('en-GB', words))
		}
	})
})

it.each(['Score 7/10 on the quiz', 'get 4/5 in maths', 'scored 7/10', '7/10 on the quiz'])(
	'takes a score for a score, not a day: %s',
	(words) => {
		expect(findDue(words, NOW)).toBeNull()
		expect(looksLikeADay(words)).toBe(false)
	},
)

it.each(['dentist 7/10', 'dentist on 7/10', 'get the car back by 4/5'])(
	'still takes a day for a day: %s',
	(words) => {
		expect(findDue(words, NOW)).not.toBeNull()
	},
)
