import { describe, expect, it } from 'vitest'
import { distressIn, setAside } from '../distress'
import { splitIdeas } from '../ideas'
import { listGoals, openSteps } from '../journal'
import { missesToShow } from '../misses'
import { readyGoals } from '../nudges'
import { untangle } from '../untangle'
import { FOUND, ORDINARY } from './distressPhrases'
import { NOW, olderBigger, session } from './helpers'

describe.each(Object.entries(FOUND))('distress: %s', (kind, all) => {
	it.each(all)('%s', (words) => {
		expect(distressIn(words)).toBe(kind)
		const { found, words: taken, rest } = setAside(words)
		expect(found).toContain(kind)
		expect(taken.length).toBeGreaterThan(words.length / 2)
		expect(rest).toBe('')
	})
})

describe('everyday things that sound a little alike', () => {
	it.each(ORDINARY)('%s', (words) => {
		expect(setAside(words)).toEqual({ found: [], words: '', rest: words })
	})
})

describe('everything else in the same entry', () => {
	it.each([
		['I want to die. ring the dentist', ['Ring the dentist']],
		['ring the dentist and I want to die', ['Ring the dentist']],
		[
			'ring the dentist, buy milk, I don’t want to be here any more',
			['Ring the dentist', 'Buy milk'],
		],
		[
			'my dad died last week\nring the dentist\npay the gas bill',
			['Ring the dentist', 'Pay the gas bill'],
		],
		['he hit me again and I need to post the parcel', ['Post the parcel']],
		["my mum died and I have to sort the funeral and I can't stop crying", ['Sort the funeral']],
		["I can't cope and the kids need new shoes", ['The kids need new shoes']],
	])('%s', (said, kept) => {
		expect(splitIdeas(setAside(said).rest)).toEqual(kept)
	})

	it('goes too when it could be part of the danger', () => {
		const { rest } = setAside(
			'I want to end it all and take my pills. I have written the letters. feed the cat',
		)
		expect(splitIdeas(rest)).toEqual(['Feed the cat'])
	})
})

describe('a list from before Nudge knew better', () => {
	const older = () => {
		const s = session()
		s.events.push(olderBigger('Die', 'Jot down what needs doing'), olderBigger('Get fit', 'Walk'))
		return s
	}

	it('never offers it, fails it or brings up more steps for it', () => {
		const s = older()
		expect(readyGoals(s.state()).map(({ title }) => title)).toEqual(['Walk'])
		s.setNow(new Date(NOW.getTime() + 10 * 86_400_000))
		s.run({ type: 'expire' })
		expect(s.goal('Jot down what needs doing').status).toBe('ready')
		expect(missesToShow(s.state()).toLookAt.map(({ title }) => title)).toEqual(['Walk'])
		s.run({ type: 'remove', goalId: s.goal('Jot down what needs doing').id })
		expect(openSteps(s.state().goals, s.goal('Die').id)).toEqual([])
	})

	it('isn’t brought over from the first version of Nudge', () => {
		const s = session()
		const drafts = ['I want to die', 'Call mum'].flatMap((text) => untangle(text, { now: NOW }))
		s.run({ type: 'import', drafts })
		expect(listGoals(s.state()).map(({ title }) => title)).toEqual(['Call mum'])
	})
})
