import { describe, expect, it } from 'vitest'
import { toneOfWords } from '../tone'
import { EVERYDAY } from './everydayTasks'
import { TONES } from './tonePhrases'

describe.each(Object.entries(TONES))('%s', (tone, phrases) => {
	it.each(phrases)('“%s”', (typed) => expect(toneOfWords(typed)).toBe(tone))
})

it('is the usual one for everyday things', () =>
	expect(EVERYDAY.filter((typed) => toneOfWords(typed) !== 'usual')).toEqual([]))
