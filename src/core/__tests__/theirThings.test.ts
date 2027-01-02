import { describe, expect, it } from 'vitest'
import { openSteps } from '../journal'
import { kindOf } from '../kinds'
import { otherWays } from '../otherWays'
import { ideasFor } from '../playbooks'
import { helpFor } from '../taskHelp'
import { needsCare } from '../theirThings'
import { toneOf } from '../tone'
import { failed, session } from './helpers'

/**
 * Being light has to be earned: every way of handling something, with every kind of thing that could
 * be all that's left of someone. Some of these verbs aren't anywhere in the code, and that's the point.
 */

/** What goes before the thing, and after it. */
const HANDLING: [string, string?][] = [
	...'sort,sort out,sort through,go through,clear,clear out,empty,pack,pack up,unpack,box up,bag up'.split(
		',',
	),
	...'get rid of,give away,give back,hand back,take back,send back,return,donate,sell,bin,recycle'.split(
		',',
	),
	...'throw away,throw out,chuck out,dump,scrap,burn,shred,delete,drop off,pass on,part with'.split(
		',',
	),
	...'put away,take down,strip,declutter,clean,clean out,tidy,tidy up,cancel,close,iron,wash'.split(
		',',
	),
	...'fold,hoover,dust,polish,paint,repair,move,store,collect,pick up,label,photograph,frame'.split(
		',',
	),
	...'dismantle,take apart,hide,keep,swap,wear,smell,unwrap,rehome,deal with,do,finish,sand'.split(
		',',
	),
].map((verb): [string] => [verb])
const IN_TWO_HALVES: [string, string][] = [
	['put', 'away'],
	['throw', 'away'],
	['throw', 'out'],
	['give', 'away'],
	['give', 'back'],
	['take', 'back'],
	['take', 'down'],
	['take', 'to the tip'],
	['take', 'to the dump'],
	['take', 'to the charity shop'],
	['drop', 'at the charity shop'],
	['put', 'in the loft'],
	['put', 'on ebay'],
	['clear', 'out'],
	['sort', 'out'],
	['pack', 'up'],
	['box', 'up'],
	['hand', 'back'],
	['send', 'back'],
]
const WAYS_TO_HANDLE: [string, string?][] = [...HANDLING, ...IN_TWO_HALVES]

const THINGS = {
	'someone else’s': [
		'mum’s boxes',
		'dad’s wardrobe',
		'his bed',
		'her room',
		'their photos',
		'nan’s house',
		'my sister’s clothes',
		'Jim’s shed',
		'dad’s direct debits',
		'my ex’s things',
		'mum’s birthday cards',
	],
	'a son’s': ['my son’s room'],
	'a baby’s': [
		'the baby clothes',
		'the cot',
		'the pram',
		'the baby’s room',
		'the nursery',
		'the scan photos',
	],
	'a wedding’s': ['the wedding dress', 'the ring', 'my engagement ring', 'the wedding presents'],
	'a pet’s': [
		'the dog’s bed',
		'the cat bed',
		'the hutch',
		'the dog’s lead',
		'the cage',
		'the cat’s things',
	],
}
const said = ([verb, rest]: [string, string?], thing: string) =>
	`${verb} ${thing}${rest ? ` ${rest}` : ''}`

const PLAIN = ['Jot down what needs doing', null]

/** The first thing Nudge would have someone do. */
function wayInto(typed: string) {
	const s = session()
	s.dump(typed)
	const goal = Object.values(s.state().goals).find(({ parentId }) => !parentId)
	if (!goal) throw new Error(`Nothing from “${typed}”`)
	const help = helpFor(goal.title)
	return kindOf(goal) === 'task'
		? (help?.startWith ?? help?.movement ?? null)
		: openSteps(s.state().goals, goal.id)[0]?.title
}

/** Most people leave the apostrophe out on a phone. */
const AS_TYPED = (thing: string) => [
	...new Set([thing, thing.replace(/’/g, "'"), thing.replace(/’/g, '')]),
]

describe.each(Object.entries(THINGS))('handling %s things', (_, things) => {
	it.each(things.flatMap(AS_TYPED))('goes gently with “%s”, whatever is done with it', (thing) => {
		const cheerful = WAYS_TO_HANDLE.map((way) => said(way, thing)).filter(
			(words) =>
				!needsCare(words) ||
				[helpFor(words)?.startWith, helpFor(words)?.movement, helpFor(words)?.doneWhen].some(
					Boolean,
				) ||
				otherWays(words).length > 0 ||
				ideasFor(words, 'job').areAboutThis,
		)
		expect(cheerful).toEqual([])
	})
})

it.each([
	'take mums clothes to the charity shop',
	'tidy dads room',
	'delete mums photos',
	'pack dads things',
	'sell dads guitar',
	'sort the boys clothes',
	'delete our photos',
	'sort out our photos',
	'clear our messages',
	'delete the photos of us',
	'burn the photos of him',
])('has no first step for “%s”', (typed) => expect(PLAIN).toContain(wayInto(typed)))

it('says so on the screens, too', () => {
	for (const things of Object.values(THINGS))
		for (const [at, way] of WAYS_TO_HANDLE.entries()) {
			const [, , typed = said(way, things[at % things.length] as string)] = AS_TYPED(
				said(way, things[at % things.length] as string),
			)
			expect(PLAIN, typed).toContain(wayInto(typed))
			const { s, goal } = failed(typed)
			expect(['unsure', 'gentle'], typed).toContain(toneOf(goal, s.state()))
		}
})

it('has nothing cheerful for a service, or for the day someone died', () => {
	for (const typed of [
		'sort the photos for the service',
		'iron his shirt for the service',
		'iron my shirt for the service',
		'choose the music for Dad’s service',
		'plan his service',
		'dad’s anniversary',
		'mum’s anniversary',
		'buy flowers for mum’s anniversary',
	])
		expect(PLAIN, typed).toContain(wayInto(typed))
})

describe('something clearly everyday is light', () => {
	it.each([
		['iron her school uniform', 'Get the iron out.'],
		['tidy up before his party', 'Pick up five things and put them away'],
		['mum’s birthday', 'Write down three things they’d like'],
		['empty the cat’s litter tray', 'Get a bag out.'],
		['feed the cat', 'Get the food out.'],
		['walk the dog', 'Put my shoes on'],
		['bath the dog', 'Get a towel out.'],
		['take the dogs to the vet', 'Put what I need by the door'],
		['take the kids to school', 'Put the shoes and bags by the door'],
		['delete old photos', 'Delete just one.'],
		['wrap mum’s present', 'Get the paper and the tape out.'],
		['pack the kids’ lunches', 'Get the bread or a plate out'],
		['buy a wedding present', 'Write down three things they’d like'],
		['iron my shirt for the wedding', 'Get the iron out.'],
		['plan the wedding', 'Write down who should be there'],
		['take the kids to nursery', 'Put the shoes and bags by the door'],
		['put today’s washing away', 'Pick up one thing.'],
		['post Leo’s form', 'Put it by the door with its address on'],
		['wipe the high chair', 'Get a cloth and the spray out'],
		['take the car for its service', 'Put what I need by the door'],
		['Sam and Jo’s anniversary', 'Write down three things they’d like'],
		['clear out my wardrobe', 'Take out one thing you don’t need.'],
	])('“%s” starts with “%s”', (typed, wayIn) => expect(wayInto(typed)).toBe(wayIn))
})

it('stays one small thing to do when there’s nothing safe to say about it', () => {
	const s = session()
	s.dump('strip his bed')
	expect(s.goal('Strip his bed')).toMatchObject({
		kind: 'task',
		smart: { specific: 'Strip his bed' },
	})
})

it('reads very long words at once', () => {
	const start = performance.now()
	for (const odd of ['his to ', 'his at ', 'his ', "a's ", 'for ', 'dog ', 'a-', "'s "])
		needsCare(`take ${odd.repeat(8000 / odd.length)}`)
	// The first two used to take seconds each. This leaves plenty of room on a busy computer.
	expect(performance.now() - start).toBeLessThan(1500)
})
