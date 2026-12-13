import { describe, expect, it } from 'vitest'
import { calibrate } from '../calibration'
import { goalLine, guessDue, guessSmart } from '../guess'
import { emptyState } from '../journal'
import { isPlainEnglish } from '../plainEnglish'
import { untangle } from '../untangle'
import { NOW } from './helpers'

const calibration = calibrate(emptyState())
const day = (iso: string) => new Date(iso).getDate()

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

describe('guessing every part', () => {
	it('fills all five parts in plain English for anything in a dump', () => {
		const text =
			'reply to the email from the landlord\nclean the kitchen\nbirthday present for Sam\nmum'
		for (const draft of untangle(text, { now: NOW })) {
			const smart = guessSmart(draft, NOW, calibration)
			for (const part of [smart.specific, smart.measurable, smart.relevant]) {
				expect(part).toBeTruthy()
				expect(isPlainEnglish(part ?? '')).toBe(true)
			}
			expect(smart.minutes).toBeGreaterThan(0)
			expect(new Date(smart.dueAt ?? 0).getTime()).toBeGreaterThan(NOW.getTime())
		}
	})
})

describe('a goal as one sentence', () => {
	it('reads like "Reply to the email from the landlord · 10 min · today"', () => {
		const dueAt = new Date(2025, 10, 5, 23, 59).toISOString()
		expect(
			goalLine(
				{
					title: 'Reply to the email from the landlord',
					smart: { specific: null, measurable: null, minutes: 10, relevant: null, dueAt },
				},
				NOW,
			),
		).toBe('Reply to the email from the landlord · 10 min · today')
	})
})
