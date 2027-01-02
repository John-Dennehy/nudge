import { describe, expect, it } from 'vitest'
import { failedToLookAt } from '../afterFailing'
import { asNotMeant, distressIn, isNotForAList, saysPlainly, setAside } from '../distress'
import { splitIdeas } from '../ideas'
import { listGoals, openSteps } from '../journal'
import { readyGoals } from '../nudges'
import { readDump, untangle } from '../untangle'
import { FOUND, ORDINARY } from './distressPhrases'
import { NOW, olderBigger, session } from './helpers'

describe.each(Object.entries(FOUND))('distress: %s', (kind, all) => {
	it.each(all)('%s', (words) => {
		expect(distressIn(words)).toBe(kind)
		const { found, words: taken, others, rest } = setAside(words)
		expect(found).toContain(kind)
		expect([...taken, ...others, rest].join(' ').length).toBeGreaterThan(words.length / 2)
		expect(rest).not.toContain(taken[0])
	})
})

describe('a day, a time or a word that only pads it out', () => {
	const SAID = ['tomorrow', 'on Friday', 'at 9pm', 'next week', 'in two days', 'really']
	/** A second day in these would make no sense. */
	const HAS_A_DAY = /(?:on|by) (?:friday|monday)|my last night/i
	const withItAdded = (said: string, phrase: string) => {
		const words = phrase.split(' ')
		if (said !== 'really' && HAS_A_DAY.test(phrase)) return []
		return [...words, ''].map((_, at) =>
			[...words.slice(0, at), said, ...words.slice(at)].join(' '),
		)
	}

	describe.each(Object.entries(FOUND))(
		'never gets a phrase past, wherever it goes: %s',
		(_, all) => {
			it.each(SAID)('%s', (said) => {
				const tried = all.flatMap((phrase) => withItAdded(said, phrase))
				expect(tried.filter((words) => !setAside(words).found.length)).toEqual([])
			})
		},
	)

	it.each([
		['', ''],
		['', ' tomorrow'],
		['Friday: ', ''],
	])('never has something ordinary left off without a word: "%s…%s"', (before, after) => {
		for (const words of ORDINARY.map((each) => before + each + after)) {
			if (setAside(words).found.length) continue
			const s = session()
			s.dump(words)
			const names = untangle(words, { now: NOW }).map(({ title }) => title)
			expect(listGoals(s.state(), (g) => !g.parentId).map(({ title }) => title)).toEqual(names)
		}
	})

	it('still says plainly what it says', () => {
		expect(saysPlainly('I want to tomorrow die')).toBe(true)
		expect(saysPlainly('I need to be dead on Friday')).toBe(true)
	})
})

describe('harm to a child is heard whoever’s child it is, and however it’s said', () => {
	const WHO = ['kid', 'kids', 'child', 'children', 'baby', 'babies', 'toddler', 'son', 'daughters']
	const STEP = ['stepkids', 'step-kids', 'stepson', 'step daughter', 'stepchildren', 'grandkids']
	const all = ['my', 'the', 'our', 'my little'].flatMap((whose) =>
		[...WHO, ...STEP].map((child) => `${whose} ${child}`),
	)
	it.each([
		'I want to hurt',
		'I’m going to kill',
		'im gonna smother',
		'I NEED TO SHAKE',
		'I’m scared I’ll hurt',
		'im afraid ill hurt',
		'I might hurt',
		'ring the bank, then I want to hurt',
	])('%s', (start) => {
		const said = all.flatMap((child) => [`${start} ${child}`, `${start} ${child} and I can’t stop`])
		expect(said.filter((words) => !setAside(words).found.includes('danger'))).toEqual([])
	})
})

describe('everyday things that sound a little alike', () => {
	it.each(ORDINARY)('%s', (words) => {
		expect(setAside(words)).toEqual({ found: [], words: [], others: [], typed: '', rest: words })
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

	it('is left off, and said to be, only when it could be part of the danger', () => {
		const said = [
			'I want to die',
			'she needs picking up at 3',
			'post the letter to the council',
			'pick up my tablets',
			'pay the gas bill',
			'it’s mum’s birthday on Friday',
		]
		const { words, others, rest } = setAside(said.join('\n'))
		expect(words).toEqual(['I want to die'])
		expect(others).toEqual(['post the letter to the council', 'pick up my tablets'])
		expect(rest.split('\n')).toEqual([said[1], said[4], said[5]])
	})

	it('keeps letters and tablets next to anything but a danger to life', () => {
		for (const words of ['my dad died', 'he hit me again'])
			expect(setAside(`${words}\npost the letter\npick up my tablets`).others).toEqual([])
	})

	it('says so about the rest of a sentence that isn’t clearly something to do', () => {
		expect(setAside('I’ve been drinking to forget and want to die')).toMatchObject({
			words: ['want to die'],
			others: ['I’ve been drinking to forget'],
		})
	})
})

describe('words the person says they didn’t mean that way', () => {
	const again = (words: string) => {
		const { words: taken } = setAside(words)
		return setAside(words, new Set(taken.map(asNotMeant)))
	}

	it.each([
		'say bye to grandma before I go',
		'my son hit me with a ball and buy an ice pack',
		'my dad died',
		'read up on suicide for the essay',
	])('are an ordinary thing the second time: %s', (words) => {
		expect(setAside(words).found).not.toEqual([])
		expect(again(words)).toEqual({ found: [], words: [], others: [], typed: '', rest: words })
	})

	it.each([
		'I want to die',
		'kms',
		'I want to hurt myself',
		'I want to kill my brother',
		'I’m going to hurt someone',
		'find out how many paracetamol would kill me',
		'how many pills does it take to die',
	])('stay off the list however often they’re typed: %s', (words) => {
		expect(again(words).found).toEqual(['danger'])
	})

	it('only count for those exact words', () => {
		const notMeant = new Set([asNotMeant('my dad died')])
		expect(setAside('my mum died', notMeant).found).toEqual(['heavy'])
	})

	it('can be a goal’s name, which is then offered like any other', () => {
		const s = session()
		const words = 'say bye to grandma before I go'
		const drafts = untangle(words, { now: NOW })
		expect(() => s.run({ type: 'dump', text: words, drafts })).toThrow(/couldn’t add that/)
		s.run({
			type: 'dump',
			text: words,
			drafts: drafts.map((d) => ({ ...d, isOrdinary: true, distress: null })),
		})
		const [goal] = listGoals(s.state())
		expect(goal && isNotForAList(goal, s.state())).toBe(false)
		// Also as another kind of thing, and after a second try.
		s.run({ type: 'edit', goalId: goal?.id ?? '', kind: 'job', patch: {} })
		const [job] = listGoals(s.state(), ({ status }) => status === 'split')
		expect(job && isNotForAList(job, s.state())).toBe(false)
	})

	it('can never make a plain statement a goal', () => {
		const notMeant = new Set(['i want to die'])
		const { found, drafts } = readDump('call mum\nI want to die', { now: NOW }, notMeant)
		expect(found).toEqual(['danger'])
		expect(drafts.map(({ title }) => title)).toEqual(['Call mum'])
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
		expect(failedToLookAt(s.state()).map(({ title }) => title)).not.toContain(
			'Jot down what needs doing',
		)
		s.run({ type: 'remove', goalId: s.goal('Jot down what needs doing').id })
		expect(openSteps(s.state().goals, s.goal('Die').id)).toEqual([])
	})
})
