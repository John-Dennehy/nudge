import { describe, expect, it } from 'vitest'
import { afterFailing } from '../afterFailing'
import { toneOf } from '../tone'
import { EVERYDAY } from './everydayTasks'
import { failed } from './helpers'
import { ORDINARY, RISKY, SAD } from './hundredPhrases'
import { TONES } from './tonePhrases'

const toneFor = (typed: string) => {
	const { s, goal } = failed(typed)
	return toneOf(goal, s.state())
}

describe.each(Object.entries(TONES))('%s', (tone, phrases) => {
	it.each(phrases)('“%s”', (typed) => expect(toneFor(typed)).toBe(tone))
})

it('is never a serious one for everyday things', () =>
	expect(EVERYDAY.filter((typed) => ['gentle', 'urgent'].includes(toneFor(typed)))).toEqual([]))

describe('a hundred phrases that the rules weren’t written for', () => {
	const saidOf = (typed: string) => {
		const { s, goal } = failed(typed)
		return afterFailing(goal, s.state())
	}
	it.each([...SAD, ...RISKY])('has nothing light, and no idea, for “%s”', (typed) => {
		const { tone, guess, otherWay, canBeSmaller, line } = saidOf(typed)
		expect(tone).not.toBe('usual')
		expect({ guess, otherWay, canBeSmaller }).toEqual({
			guess: null,
			otherWay: null,
			canBeSmaller: false,
		})
		expect(line).not.toMatch(/Good|tried|allowed/)
	})
	it.each(ORDINARY)('isn’t grave about “%s”, and has this idea or none: %s', (typed, idea) => {
		const { tone, otherWay } = saidOf(typed)
		expect(['usual', 'unsure']).toContain(tone)
		expect(otherWay).toBe(idea)
	})
})

it('makes no difference to anyone’s name, or to capitals', () => {
	for (const name of ['Sam', 'sam', 'Gurpreet', 'aoife', 'Nguyễn', 'CALM', 'O’Brien'])
		for (const verb of ['ring', 'Call', 'text', 'message']) {
			const { s, goal } = failed(`${verb} ${name}`)
			expect(afterFailing(goal, s.state())).toMatchObject({
				tone: 'unsure',
				guess: null,
				otherWay: null,
				canBeNow: true,
				heading: 'That one failed.',
				line: 'First go. It happens.',
			})
		}
})

it('takes any word Nudge doesn’t know out of the everyday ones', () => {
	for (const typed of ['tidy the %s', 'ring the garage about the %s', 'buy milk for the %s'])
		expect(toneFor(typed.replace('%s', 'zorblat'))).toBe('unsure')
})

it('goes by what they typed, until they give it a name of their own', () => {
	const { s, goal } = failed('book the vet to come and put Bella to sleep')
	expect(goal.title).toBe('Book the vet to come')
	s.run({ type: 'reflect', goalId: goal.id, reflection: {}, goOn: 'again' })
	const again = Object.values(s.state().goals).find(({ retryOf }) => retryOf === goal.id)
	expect(toneOf(again as typeof goal, s.state())).toBe('gentle')
	s.run({ type: 'edit', goalId: again?.id ?? '', title: 'Buy milk', patch: {} })
	expect(toneOf(s.goal('Buy milk'), s.state())).toBe('usual')
})
