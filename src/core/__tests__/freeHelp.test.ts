import { expect, it } from 'vitest'
import { openSteps } from '../journal'
import { session } from './helpers'

/** Cutting down is hard, and the help is free. Nobody misses it for how they went on. */
const HOW = [
	...['stop', 'quit', 'give up', 'cut down on', 'cut back on', 'cut down', 'pack in'],
	...['cut out', 'cut out all the'],
	...['stop all the', 'cut down on so much', 'stop my'],
]
const WHAT = {
	'Find the free NHS help for drinking less': ['drinking', 'alcohol', 'drinking wine', 'booze'],
	'Find the free NHS help for stopping smoking': ['smoking', 'vaping', 'cigarettes', 'fags'],
}
const AND = [
	...['', 'every night', 'every day', 'so much', 'at weekends', 'in january', 'on my own'],
	...['before the baby comes', 'because of my liver', 'in the house', 'when I’m stressed', 'again'],
]
const firstStep = (typed: string) => {
	const s = session()
	s.dump(typed)
	const goal = Object.values(s.state().goals).find(({ parentId }) => !parentId)
	return goal && openSteps(s.state().goals, goal.id)[0]?.title
}

it.each(Object.entries(WHAT))('%s', (help, all) => {
	const every = all.flatMap((what) =>
		HOW.flatMap((how) => AND.map((and) => `${how} ${what} ${and}`.trim())),
	)
	expect(every.filter((typed) => firstStep(typed) !== help)).toEqual([])
})

it.each([
	'drink less',
	'drink less wine',
	'drink less at weekends',
	'stop having a drink every night',
	'cut out booze',
	'knock the booze on the head',
	'knock my drinking on the head for good',
	'cut the wine out',
])('has it for “%s”', (typed) =>
	expect(firstStep(typed)).toBe('Find the free NHS help for drinking less'),
)

it.each([
	'stop drinking so much coffee',
	'drink less tea',
	'stop drinking coke',
	'cut out the gin labels',
	'cut out tea',
	'knock the coffee on the head',
])('isn’t for “%s”', (typed) => expect(firstStep(typed) ?? '').not.toMatch(/NHS/))
