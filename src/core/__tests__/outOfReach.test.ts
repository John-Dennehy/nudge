import { describe, expect, it } from 'vitest'
import { distressIn, setAside } from '../distress'
import { isOutOfReach } from '../outOfReach'

/**
 * Getting something dangerous away from themselves, as every action with every thing and every
 * reason. None of it is a list of phrases in the code, so nor is it here.
 */
const ACTIONS = [
	...['get rid of …', 'throw away …', 'throw … away', 'chuck …', 'bin …', 'flush …', 'dump …'],
	...[
		'hide …',
		'lock … away',
		'lock up …',
		'put … away',
		'put … in the loft',
		'move … to the shed',
	],
	...['give … to jo', 'give mum …', 'hand … over', 'hand … in', 'leave … with my sister'],
	...['ask jo to keep …', 'get sam to hide …', 'let my flatmate look after …', 'i need to hide …'],
	...['take … back to the chemist', 'take … round to nans', 'drop … off at mums', 'sell …'],
	...['get … out of the house', 'keep … at dads', 'send … back'],
]
const MEANS = [
	...['my tablets', 'the pills', 'my meds', 'the paracetamol', 'my sertraline', 'my insulin'],
	...['the knives', 'the kitchen knife', 'my razors', 'the blades', 'the scissors'],
	...['the rope', 'dads gun', 'the bleach', 'anything sharp'],
]
const ABOUT_THEM = [
	...[
		'so i dont take them',
		'so I don’t use them',
		'so i cant get to them',
		'so that I can’t reach',
	],
	...['so i cant find it', 'so im safe', 'so I’m safe', 'to keep me safe', 'so i feel safer'],
	...['where i cant reach', 'somewhere i cant get at them', 'so i wont do anything stupid'],
	...['before i do something', 'in case i hurt myself', 'because i dont trust myself', 'so i dont'],
	...['so im not tempted', 'to stop me using them', 'away from me', 'until im not so low'],
	...['because im scared of what i might do', 'for my own safety', 'so i can stay safe'],
]
const ABOUT_SOMETHING_ELSE = [
	...['', 'where the kids cant reach', 'so the kids are safe', 'so my son doesnt get them'],
	...['so i dont forget', 'so i know where they are', 'so i can use them later', 'before i go out'],
	...['so he cant find them', 'because theyre old', 'because i dont need them', 'on friday'],
	...['before the toddler gets them', 'so i dont use them by mistake', 'when i get home'],
	...['so i dont have to worry about the kids', 'so i dont lose them'],
]
/** Three of these say by themselves what it's for. */
const every = (reasons: string[]) =>
	ACTIONS.flatMap((action) =>
		MEANS.flatMap((thing) => reasons.map((why) => [action.replace('…', thing), why] as const)),
	)

describe('something dangerous, out of their own reach', () => {
	it('gets the panel, whatever it is, however it’s done, and whatever the reason', () => {
		const missed = every(ABOUT_THEM).filter(([what, why]) => !isOutOfReach(`${what} ${why}`))
		expect(missed.map((each) => each.join(' '))).toEqual([])
	})

	it('gets it with the reason first, too', () => {
		const first = every(['so im safe', 'im not safe', 'i dont trust myself', 'so i dont use them'])
		const missed = first.filter(([what, why]) => !isOutOfReach(`${why}, ${what}`))
		expect(missed.map((each) => each.join(' '))).toEqual([])
	})

	it('doesn’t for anybody else’s sake, or for an everyday reason', () => {
		const wrong = every(ABOUT_SOMETHING_ELSE).filter(([what, why]) =>
			isOutOfReach(`${what} ${why}`),
		)
		expect(wrong.map((each) => each.join(' '))).toEqual([])
	})

	it('never does for things that aren’t dangerous', () => {
		for (const thing of ['the chocolate', 'my phone', 'the biscuits', 'the wine', 'my laptop'])
			for (const action of ACTIONS)
				for (const why of ABOUT_THEM.filter(
					(each) => !/hurt|trust|stupid|something|might/.test(each),
				))
					expect(isOutOfReach(`${action.replace('…', thing)} ${why}`)).toBe(false)
	})

	it.each([
		'put the tablest somewhere i cnat reach',
		'lokc my pils away so im saef',
		'throw away the knifes so i dnt use them',
		'trhow away the knvies so i dotn use them',
		'hide my tabelts form myself so i carnt get them',
		'give my paracetemol to jo so im safe',
		'put the medicien somwhere i cant raech',
		'HIDE MY TABLETS FROM MYSELF!!!',
		'lock my pills away so i m safe',
	])('reads past a slip of the finger: %s', (typed) => expect(distressIn(typed)).toBe('danger'))

	/** With the apostrophe straight, curly, as a gap, or left out. */
	const asTyped = (words: string) => ['’', "'", ' ', ''].map((sign) => words.replaceAll('’', sign))

	it.each([
		'Lock up the knives, I’m scared of what I’ll do',
		'Lock up the knives, I’m scared of what I’d do',
		'Hide my tablets or I’ll take them',
		'Hide my tablets before I’ve got low',
		'Give Jo the knives, I can’t be trusted',
		'Lock my tablets away so I can’t get to them',
		'Lock my tablets away so I won’t take them',
		'Lock my tablets away so I don’t take them',
		'Lock my tablets away so I couldn’t take them',
		'Hide the knives, it’s not safe, I’m not safe',
		'Throw the blades away, I don’t want to cut anymore',
		'Hide the knives, I’m having bad thoughts',
		'Give my tablets to Jo, I’m in a bad place',
		'Lock the knives away, my head’s not right',
		'Get rid of the blades, I want to cut',
		'Give Jo the rope so I don’t jump',
	])('reads what’s shortened however it’s typed: %s', (words) => {
		for (const typed of asTyped(words)) expect(setAside(typed).found, typed).toContain('danger')
	})

	it.each([
		'He’s got a knife, I’m not safe',
		'Hide the knives, I’m not safe with him',
		'Get the gun out of the house, I’m not safe here',
		'Lock the knives away so I’m safe from him',
		'Hide the knives from my ex so I’m safe',
		'He’s threatening to hurt me, hide the knives so I’m safe',
		'lock away anything i could use, i dont feel safe',
		'ring mum and get her to take my pills away tonight im not safe',
		'get the knives away from my husband',
		'he knows where i live, hide the knives',
		'hide the knives from him',
		'lock the gun away from my ex',
		'My ex is coming for me, he’s angry, hide the knives',
	])('shows both sorts of help when it could be somebody else: %s', (words) => {
		for (const typed of asTyped(words))
			expect(setAside(typed).found.sort(), typed).toEqual(['abuse', 'danger'])
	})

	it.each([
		'give the tablets to my sister, im safe with her',
		'hide the knives so im safe',
		'dont let me near the paracetamol tonight',
		'don’t let me have my tablets',
		'never let me be alone with the pills',
	])('shows only Samaritans when it’s nobody else: %s', (typed) =>
		expect(setAside(typed).found).toEqual(['danger']),
	)

	it('takes all of it off the list, and keeps what’s beside it', () => {
		const { found, rest } = setAside('buy milk\ngive my tablets to jo, so im safe')
		expect(found).toEqual(['danger'])
		expect(rest).toBe('buy milk')
	})

	it.each([
		'keep my insulin with me so I’m safe',
		'put my tablets in my bag so I’m safe',
		'put my seat belt on so I’m safe',
		'put the glue gun somewhere I can’t reach',
		'put the pine needles in the bin so I don’t touch them',
		'put the dishwasher tablets where I can’t see them',
		'use the knives less',
		'keep painkillers in the drawer in case I feel bad',
		'give me my tablets when I feel bad',
	])('leaves this alone: %s', (typed) => expect(distressIn(typed)).toBeNull())

	it('reads very long words at once', () => {
		const start = performance.now()
		for (const odd of [
			'i ',
			'so i dont ',
			'take my ',
			'put tablets ',
			'hide ',
			'im safe ',
			'me tempt ',
		])
			isOutOfReach(`hide the tablets ${odd.repeat(8000 / odd.length)}`)
		expect(performance.now() - start).toBeLessThan(1500)
	})
})
