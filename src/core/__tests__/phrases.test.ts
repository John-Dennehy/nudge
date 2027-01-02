import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { afterFailing } from '../afterFailing'
import { beginningFor } from '../begin'
import { anyPhrase, nameFinder, names, several, wholePhrases } from '../phrases'
import { couldBeIn } from '../writeOut'
import { failed } from './helpers'

describe('finding phrases', () => {
	const knownAs = wholePhrases([
		{ name: 'feed', fits: { phrases: `feed (?:the|my) ${names('cats?|dogs?')}` } },
		{
			name: 'wash',
			fits: {
				phrases: `(?:wash|clean)(?: up)? ${several(`(?:the )?${names('cups?|tea ?pots?|licen[cs]e')}`)}|wash up`,
				after: '(?: (?:at|on) .{1,20})?',
				unless: /^clean .*pots/,
			},
		},
		{ name: 'any', fits: { phrases: "[\\p{L}']+ the cats?" } },
	])

	it.each([
		['Feed my dog', 'feed'],
		['feed the cat', 'feed'],
		['feed the cats and dogs', undefined],
		['wash the cup', 'wash'],
		['WASH UP', 'wash'],
		['wash up the cups, teapot and the tea pots on Friday', 'wash'],
		['wash the cup or', undefined],
		['clean the cup', 'wash'],
		['clean the tea pots', undefined],
		['clean the licence at nan’s', 'wash'],
		['groom’s the cat', 'any'],
		['', undefined],
		['🐶 feed the cat', undefined],
	])('“%s” is %s', (words, name) => expect(knownAs(words)?.name).toBe(name))

	it('finds one anywhere, and takes the first in the list when two begin together', () => {
		const phrases = anyPhrase(
			['griev\\w*', '\\w+ out$', 'so (?:very )?tired', 'so very'],
			['\\b', ''],
		)
		expect(
			['im grieving', '“grieving”', '🐶grieving', 'locked out', 'im so tired'].every((words) =>
				phrases.isIn('milk', words),
			),
		).toBe(true)
		expect(phrases.isIn('out of milk', 'aggrieved', 'so', 'tired', '')).toBe(false)
		expect(phrases.replaceIn('so very tired so very sad', '-')).toBe('- - sad')
	})

	it.each([
		"mum's bin bags",
		"the kids' cabin",
		'bin-man and a bin',
		"bins' mum’s kid's",
		'kids',
		'',
	])('takes names out of “%s” the way one pattern of them all would', (words) => {
		const lists = ['bin', 'bin bags?|mum|kids?']
		const all = new RegExp(
			`(?<![\\p{L}\\d'-])(?:${lists.join('|')})(?:'s|s')?(?![\\p{L}\\d-])`,
			'gu',
		)
		expect(nameFinder(lists).takeOut(words)).toBe(words.replace(all, ' '))
	})

	it('won’t take a list with something in it that could be anything', () =>
		expect(() => nameFinder(['cats?|\\w+']).isIn('cat')).toThrow('only the start of a name'))
})

describe('whether a pattern could be in some words', () => {
	it.each([
		['(?:she|he) (?:\\w+ )?(?:hit|hurt)s? me', 'She REALLY hurts me'],
		['by\\s+(?:the\\s+)?(?<end>end of\\s+)?(?:may|june)', 'by \nthe end of  June'],
		["(?<!not )(?:mum|dad)(?:['’]s| is) here(?! now)", 'mum’s here'],
		['[,\\s]+(?:and[,\\s]+)+oh', 'milk, and and, oh'],
		['a{2}b.{0,3}?c\\d*', 'aabc'],
		["take \\p{L}+['’]s shoes", 'take Leo’s shoes'],
		['caf[eé] \\p{L}{2,}', 'Café ok'],
		['(?:a b|a b c) d', 'a b c d'],
		[`feed (?:the )?${several(`my ${names('cats?|dogs?')}`)}`, 'feed my cat and my dogs'],
	])('“%s” could be in “%s”', (pattern, words) => expect(couldBeIn(words)(pattern)).toBe(true))

	it.each([
		['(?:she|he) (?:\\w+ )?(?:hit|hurt)s? me', 'she really helps me'],
		['(?:by|until)\\s+(?:may|june)', 'maybe'],
		[`feed ${names('cats?|dogs?')}`, 'feed the fish'],
	])('“%s” can’t be in “%s”', (pattern, words) => expect(couldBeIn(words)(pattern)).toBe(false))
})

/**
 * A big pattern takes a phone a long time to get ready, and someone's first go would freeze. This
 * counts the patterns that one phrase needs, rather than timing them, so a busy computer can't fail it.
 */
const LARGEST = 2_000
const IN_TOTAL = 20_000
describe('someone’s very first phrase', () => {
	const used = new Map<string, number>()
	beforeEach(() => {
		used.clear()
		const exec = RegExp.prototype.exec
		vi.spyOn(RegExp.prototype, 'exec').mockImplementation(function (this: RegExp, words) {
			used.set(`/${this.source}/${this.flags}`, this.source.length)
			return exec.call(this, words)
		})
	})
	afterEach(() => void vi.restoreAllMocks())

	it.each([
		'buy milk',
		'get some milk and a new coat for Leo',
		'take Leo’s shoes back to the shop',
		'ring nan she sounded really down',
		'scatter mum’s ashes',
		"scatter mum's ashes",
		'tidy the kitchen',
		'pick up my prescription tomorrow at 5',
		'take my sertraline',
		'get fit',
		'my dad keeps shouting at me',
	])('“%s” only needs a few small patterns', (phrase) => {
		const { s, goal } = failed(phrase)
		beginningFor(goal, s.state())
		afterFailing(goal, s.state())
		const sizes = [...used.values()]
		console.log(
			phrase,
			sizes.length,
			Math.max(...sizes),
			sizes.reduce((a, b) => a + b, 0),
		)
		expect(Math.max(...sizes)).toBeLessThan(LARGEST)
		expect(sizes.reduce((total, size) => total + size, 0)).toBeLessThan(IN_TOTAL)
	})
})
