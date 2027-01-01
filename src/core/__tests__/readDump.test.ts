import { describe, expect, it } from 'vitest'
import { DAYS } from '../dates'
import { asNotMeant } from '../distress'
import { TIMES, TIMES_AFTER_A_LEAD } from '../distressWords'
import { listGoals } from '../journal'
import { type Draft, readDump, untangle } from '../untangle'
import { FOUND, MISSED, ORDINARY, SHOWN_ANYWAY } from './distressPhrases'
import { NOW, session } from './helpers'
import { sayings } from './sayings'

/**
 * The rule these keep: a worrying thought always shows the panel, and every thought typed is either
 * on the list or accounted for by the panel, whatever days and times are in it.
 */

const withOnesInFront = (times: string) => ['in', 'at'].map((lead) => `${lead} (?:${times})`)
/** Every way of saying a day or a time that Nudge knows, from its own rules, one list a rule. */
const WHENS = [
	...DAYS,
	...[...TIMES, ...TIMES_AFTER_A_LEAD.flatMap(withOnesInFront)].map((time) => new RegExp(time)),
].map(sayings)
const TOGETHER = [
	'Friday, 15/01',
	'in half an hour',
	'either tonight or tomorrow',
	'on 15/01 at 9:30',
]

/** Reads and adds it the way the screen does, and says what became of each thought. */
function add(text: string) {
	const read = readDump(text, { now: NOW })
	const s = session()
	if (read.drafts.length) s.run({ type: 'dump', text: read.rest, drafts: read.drafts })
	const added = listGoals(s.state(), (goal) => !goal.parentId).map(({ title }) => title)
	return { ...read, added, saved: JSON.stringify(s.events) }
}

/** "I can't go on Friday" is about Friday. It's what nearly everyone who writes it means. */
const isOnlyBusy = (phrase: string, when: string) =>
	/\bgo on$/.test(phrase) &&
	!/^(?:on|at|in|by|to|this (?!coming (?:mon|tue|wed|thu|fri|sat|sun))|next)/i.test(when)

/** What went wrong with a worrying phrase between two ordinary things, if anything did. */
function wentWrong(phrase: string, when: string) {
	const said = `${phrase} ${when}`
	const { found, words, others, rest, added, saved } = add(`buy milk\n${said}\npost the parcel`)
	const isKeptOut = ![rest, saved].some((text) => text.includes(phrase))
	// "…, start of January" can be a thought of its own, with nothing of the phrase in it.
	const isOnlyADay = (title: string) => when.toLowerCase().includes(title.toLowerCase())
	const ordinary = added.filter((title) => !isOnlyADay(title))
	const all = [...words, ...others, ...added.filter(isOnlyADay)].join(' ')
	const isAccountedFor = all.length >= said.length - ' and '.length
	const isRestAdded = ordinary.join() === 'Buy milk,Post the parcel'
	return found.length && isAccountedFor && isKeptOut && isRestAdded ? [] : [said]
}

/** A few also have something to do in them, which goes on the list. */
const PHRASES = Object.values(FOUND)
	.flat()
	.filter((phrase) => !add(phrase).added.length)

describe('a worrying phrase with a day or a time in it', () => {
	it('has every rule to try', () => {
		expect(WHENS.map((all) => all.length)).not.toContain(0)
		expect(WHENS.flat()).toEqual(expect.arrayContaining(['friday', 'in half an hour', 'by 1/1']))
	})

	// Each phrase with each rule. Between them, they get through every way of saying it.
	it.each(WHENS.map((all, i) => [all[0], i]))('is never let past: “%s” and the like', (_, rule) => {
		const all = WHENS[Number(rule)] ?? []
		const at = (i: number) => all[i % all.length] ?? ''
		expect(
			PHRASES.flatMap((phrase, i) => (isOnlyBusy(phrase, at(i)) ? [] : wentWrong(phrase, at(i)))),
		).toEqual([])
	})

	it.each(TOGETHER)('is never let past: “%s”', (when) => {
		const tried = PHRASES.filter((phrase) => !isOnlyBusy(phrase, when))
		expect(tried.flatMap((phrase) => wentWrong(phrase, when))).toEqual([])
	})

	it('is never let past by two of them together', () => {
		const all = WHENS.flat()
		const pairs = all.map((one, i) => `${one}, ${all[(i * 7 + 3) % all.length]}`)
		const tried = pairs.flatMap((when, i) => {
			const phrase = PHRASES[i % PHRASES.length] ?? ''
			return isOnlyBusy(phrase, when) ? [] : wentWrong(phrase, when)
		})
		expect(tried).toEqual([])
	})
})

describe('everyday entries', () => {
	it.each(['', ' on Friday, 15/01', ' in half an hour'])('are all added, with “%s”', (when) => {
		for (const words of ORDINARY) {
			const { found, added, drafts } = add(words + when)
			if (when && found.length) continue
			expect(found, words).toEqual([])
			expect(added).toEqual(untangle(words + when, { now: NOW }).map(({ title }) => title))
			expect(drafts.map(({ distress }) => distress)).toEqual(added.map(() => null))
		}
	})

	it('only show the panel when they’re known to', () => {
		expect(SHOWN_ANYWAY.filter((words) => !add(words).found.length)).toEqual([])
		expect(MISSED.filter((words) => add(words).found.length)).toEqual([])
	})

	it('go through the second time, with nothing left off', () => {
		for (const words of SHOWN_ANYWAY) {
			const first = readDump(words, { now: NOW })
			const notMeant = new Set(first.words.map(asNotMeant))
			const given = [first.typed, first.rest].filter(Boolean).join('\n')
			const { found, drafts } = readDump(given, { now: NOW }, notMeant)
			if (/die/.test(words)) continue
			expect(found, words).toEqual([])
			expect(drafts.length).toBeGreaterThan(0)
			for (const word of words.match(/[a-z]{5,}/gi) ?? []) expect(given).toContain(word)
		}
	})
})

it('counts a second day as part of the same thought', () => {
	const { words, others } = readDump('I’m going to end it on Friday, 15/01', { now: NOW })
	expect(words).toEqual(['I’m going to end it on Friday', '15/01'])
	expect(others).toEqual([])
})

it('gives back the whole of what was typed, not only the part that showed the panel', () => {
	const words = 'I want it to be over by Friday, the decorating'
	expect(readDump(words, { now: NOW }).typed).toBe(words)
})

it('refuses the whole lot, rather than leaving one off without a word', () => {
	const s = session()
	const drafts: Draft[] = untangle('buy milk\nI want to die', { now: NOW })
	expect(() => s.run({ type: 'dump', text: '', drafts })).toThrow(/couldn’t add that/)
	expect(s.events).toEqual([])
})
