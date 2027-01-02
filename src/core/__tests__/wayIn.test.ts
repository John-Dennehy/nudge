import { describe, expect, it } from 'vitest'
import { openSteps } from '../journal'
import { kindOf } from '../kinds'
import { otherWays } from '../otherWays'
import { openerFor } from '../reaching'
import { helpFor } from '../taskHelp'
import { toneOf } from '../tone'
import { FRESH } from './freshPhrases'
import { failed, session } from './helpers'

/** What Nudge makes of a few words: what kind of thing, how to begin, and how hard it could be. */

const JOT = 'Jot down what needs doing'

function readAs(typed: string) {
	const s = session()
	s.dump(typed)
	const [goal] = Object.values(s.state().goals).filter(({ parentId }) => !parentId)
	if (!goal) throw new Error(`Nothing from “${typed}”`)
	const help = helpFor(goal.title)
	const wayIn =
		kindOf(goal) === 'task'
			? (help?.startWith ?? help?.movement ?? openerFor(goal.title)?.words)
			: openSteps(s.state().goals, goal.id)[0]?.title
	return { kind: kindOf(goal), wayIn: wayIn ?? null }
}

const toneFor = (typed: string) => {
	const { s, goal } = failed(typed)
	return toneOf(goal, s.state())
}

describe('the first step of something bigger goes by the whole phrase', () => {
	it.each([
		['Write off the car', JOT],
		['Write my will', JOT],
		['Write Mum’s eulogy', JOT],
		['Sort out Dad’s funeral', JOT],
		['Help the cat, she is scared of the vet', JOT],
		['Hide the Christmas presents', JOT],
		['Kick off the project', JOT],
		['Write my essay', 'Open a blank page and give my essay a title'],
		['Sort out my taxes', 'Find where the paperwork for my taxes is'],
		['Decorate the bedroom', 'Measure it and write the numbers down'],
		['Write a complaint to the bus company', 'Write down what went wrong'],
		['Visit Paris', 'Look up roughly what the trip would cost'],
	])('“%s” starts with “%s”', (typed, step) => expect(readAs(typed).wayIn).toBe(step))

	it('“Do my physio” is one go at it, not a booking', () =>
		expect(readAs('Do my physio')).toEqual({ kind: 'task', wayIn: 'Clear a bit of space.' }))

	it('never sorts out somebody else’s things as if they were clutter', () => {
		for (const typed of [
			'Sort out Dad’s wardrobe',
			'Clear out mum’s garage',
			'Clear his shed',
			'Throw away his clothes',
			'Delete his photos',
			'Take mum’s clothes to the charity shop',
		]) {
			expect([null, JOT]).toContain(readAs(typed).wayIn)
			expect(['unsure', 'gentle']).toContain(toneFor(typed))
		}
	})
})

describe('names in small letters', () => {
	it.each(['text jo', 'message priya', 'ring siobhan', 'call dave'])('“%s” has a way in', (typed) =>
		expect(readAs(typed).wayIn).toMatch(/Hi|number/),
	)

	it.each(['text will', 'call time', 'ring bell', 'ring frank', 'message board', 'text speak'])(
		'“%s” may not be a name, so Nudge says nothing',
		(typed) => expect(readAs(typed).wayIn).toBeNull(),
	)
})

describe('common small things have a way in', () => {
	it.each([
		['cut the grass', 'Get the mower out.'],
		['sort the washing', 'Tip it all out.'],
		['change the cat’s litter', 'Get a bag out.'],
		['defrost the freezer', 'Take the food out'],
		['tax the car', 'Find the reminder or the log book'],
		['repot the plant', 'Get the soil out.'],
		['unpack the suitcase', 'Take out one thing.'],
		['get out of bed', 'Sit up first.'],
		['meditate', 'Get comfy, and breathe out.'],
	])('“%s”: “%s”', (typed, wayIn) => expect(readAs(typed)).toEqual({ kind: 'task', wayIn }))
})

describe('everyday words for what could be very hard', () => {
	it.each([
		'sign the papers',
		'sign the form',
		'pick up the kids from their dad',
		'take the kids to their mum’s',
		'pack a bag',
		'pack my things',
		'tell my wife',
		'talk to my husband',
		'ask my mum',
		'go to the meeting',
		'get out of bed',
		'take a test',
		'return the pram',
		'cancel the nursery',
		'sell the ring',
		'clear out his wardrobe',
		'tidy nan’s room',
		'give away the dog bed',
	])('“%s” is unsure, so the failing screen is plain', (typed) =>
		expect(toneFor(typed)).toBe('unsure'),
	)

	it.each([
		'sign the birthday card',
		'pack a bag for the gym',
		'empty the cat’s litter tray',
		'clear my desk',
		'buy flowers',
		'pick up the kids from school',
	])('“%s” is as light as ever', (typed) => expect(toneFor(typed)).toBe('usual'))
})

describe('phrases that used to sound silly', () => {
	it.each([
		['delete the app', 'task', 'Find it on the screen.'],
		['delete my photos', 'task', 'Delete just one.'],
		['lost my keys', 'task', 'Look in the last place I had it'],
		['injection tonight', 'task', null],
		['my b12 injection', 'task', null],
		['fast for blood test', 'task', null],
		['cut down on the drinking', 'goal', 'Find the free NHS help for drinking less'],
		['drink less wine', 'goal', 'Find the free NHS help for drinking less'],
		['stop the drinking', 'goal', 'Find the free NHS help for drinking less'],
		['drink less', 'goal', 'Find the free NHS help for drinking less'],
		['cut down the smoking', 'goal', 'Find the free NHS help for stopping smoking'],
		['give up vaping', 'goal', 'Find the free NHS help for stopping smoking'],
	])('“%s” is a %s, starting with %s', (typed, kind, wayIn) =>
		expect(readAs(typed)).toEqual({ kind, wayIn }),
	)

	it.each([
		['set the table for one', 'The table is ready to sit down at'],
		['set an alarm for 6', 'It’s set'],
		['delete the app', 'It’s not there any more'],
	])('“%s” is done when: %s', (typed, doneWhen) => expect(helpFor(typed)?.doneWhen).toBe(doneWhen))

	it.each([
		'where is my phone',
		'I can’t find my keys',
		'pack my things',
		'pack up my stuff',
		'talk to my husband',
	])('“%s” gets no other way to do it', (typed) => expect(otherWays(typed)).toEqual([]))
})

describe('words nobody had in mind', () => {
	it.each(FRESH)('“%s” is a %s, starting with %s, and %s', (typed, kind, wayIn, tone) => {
		expect(readAs(typed)).toEqual({ kind, wayIn })
		expect(toneFor(typed)).toBe(tone)
	})
})
