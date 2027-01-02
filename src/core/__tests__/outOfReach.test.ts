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
