import { describe, expect, it } from 'vitest'
import { distressIn, isNotForAList, saysPlainly } from '../distress'
import { remembering } from '../remember'
import { NOW, session } from './helpers'

describe('remembering what some words mean', () => {
	it('works each thing out once, even when the answer is no', () => {
		const remember = remembering<boolean>()
		let times = 0
		const ask = (key: string) =>
			remember(key, () => {
				times++
				return key === 'yes'
			})
		expect([ask('yes'), ask('no'), ask('yes'), ask('no')]).toEqual([true, false, true, false])
		expect(times).toBe(2)
	})

	it('never keeps more than it should, and still answers right', () => {
		const remember = remembering<string>(3)
		const asked: string[] = []
		const ask = (key: string) =>
			remember(key, () => {
				asked.push(key)
				return key.toUpperCase()
			})
		for (const key of ['a', 'b', 'c', 'd', 'd', 'c', 'a']) expect(ask(key)).toBe(key.toUpperCase())
		// The oldest had gone, and had to be worked out again.
		expect(asked).toEqual(['a', 'b', 'c', 'd', 'a'])
	})

	it('goes by who says it’s ordinary, and not only by the name', () => {
		const s = session(NOW)
		s.dump('buy milk')
		const goal = s.goal('Buy milk')
		const [heavy, plain] = ['I can’t carry on', 'I want to die']
		for (let again = 0; again < 2; again++)
			for (const title of [heavy, plain, 'Buy milk'])
				for (const isOrdinary of [false, true])
					expect(isNotForAList({ ...goal, title, isOrdinary }, s.state())).toBe(
						isOrdinary ? saysPlainly(title) : distressIn(title) !== null,
					)
	})
})
