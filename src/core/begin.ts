import { type Contact, contactsIn } from './contacts'
import { isGuess, parentOf } from './kinds'
import { wordsFor } from './noteWords'
import { isHard, type Opener, openerFor, reaching } from './reaching'
import type { Goal, NudgeState } from './types'

/**
 * What helps someone begin, once they've picked something. Starting is the hard part, so it's the
 * smallest first movement or something to say, and only from what Nudge really knows.
 */
export interface Beginning {
	heading: string
	/** The first thing to do. Null when a tap on a contact is, or when Nudge can't be sure. */
	firstStep: string | null
	/** Something they could say or write. */
	opener: Opener | null
	contacts: Contact[]
	/** How they'll know they can stop. */
	doneWhen: string | null
	/** The bigger thing it's for, unless that's the heading. */
	towards: string | null
}

/**
 * The smallest first movement, by the whole of a name or how it begins. In order: the first that fits
 * is used. Each only fits what it's clearly right for, as "Get the food out" for "Feed back to the
 * team" is worse than nothing.
 */
const THE = '(?:(?:the|my|our|some|more|a|an) )?'
const begins = (words: string) => new RegExp(`^${words}\\b`, 'i')
const whole = (words: string) => new RegExp(`^${words}$`, 'i')
const WASHING =
	'(?:washing|laundry|ironing|clothes|clean clothes|towels|sheets|socks|shirts|t-shirts|jumpers)'
const GROCERIES =
	'(?:milk|bread|eggs|butter|cheese|fruit|veg|vegetables|food|groceries|shopping|coffee|tea ?bags|cat food|dog food|toilet (?:roll|paper)|washing[- ]up liquid|washing powder|shampoo|soap|toothpaste|nappies|bin bags|batteries|stamps|light ?bulbs?)'

const MOVEMENTS: [RegExp, string][] = [
	[begins('sign (?:the|my|this|that)'), 'Get it in front of you.'],
	[
		whole(
			`pay (?:for )?${THE}(?:[\\w-]+ ){0,2}(?:bill|rent|invoice|fine|fees?|deposit|council tax|mortgage)`,
		),
		'Get out whatever you pay with.',
	],
	[
		whole(
			`(?:renew|submit|upload|hand in|fill in|fill out) ${THE}(?:[\\w-]+ ){0,2}(?:passport|licen[cs]e|insurance|membership|permit|prescription|application|form|claim|tax return|expenses)`,
		),
		'Open the page, or find the form.',
	],
	[whole(`(?:buy|order|get) ${THE}${GROCERIES}`), 'Open one shop, or put some shoes on.'],
	[
		/^(?:take|put) (?:the )?(?:bins?|recycling|rubbish) out$|^(?:take|put) out the (?:bins?|recycling|rubbish)$/i,
		'Shoes on.',
	],
	[
		/^(?:go for a (?:walk|run|jog)|go (?:running|jogging|outside)|walk (?:the|my|our) dogs?|(?:run|jog|walk) \d+ ?(?:k|km|miles?)|(?:go|walk|run|cycle) to the (?:shops?|post office|supermarket|library|pharmacy|chemist|park|gym|tip))$/i,
		'Shoes on.',
	],
	[whole('(?:unload|empty) (?:the|my|our) dishwasher'), 'Open it and take out one cup.'],
	[whole('(?:load|fill) (?:the|my|our) dishwasher'), 'Put one cup in.'],
	[
		whole(
			`(?:hang (?:out|up)|hang|fold(?: up)?|put away|sort) ${THE}${WASHING}(?: away| out| up)?`,
		),
		'Pick up one thing.',
	],
	[
		whole('(?:do some ironing|do the ironing|iron (?:the|my|our|a|some) .{2,30})'),
		'Get the iron out.',
	],
	[
		whole('(?:hoover|vacuum)(?: (?:up|(?:the|my|our|under|behind|round) .{2,30}))?'),
		'Get the hoover out.',
	],
	[whole('sweep(?: up)? (?:the|my|our) .{2,30}'), 'Get the brush out.'],
	[whole('mop (?:the|my|our) .{2,30}'), 'Get the mop out.'],
	[whole('(?:change|make) (?:the|my|our) (?:beds?|sheets|bedding)'), 'Pull the covers back.'],
	[
		whole(`water ${THE}(?:[\\w-]+ )?(?:plants?|flowers?|pots?|seeds|seedlings|tomatoes|herbs)`),
		'Fill something with water.',
	],
	[
		whole(
			`feed ${THE}(?:cats?|dogs?|fish|rabbits?|hamsters?|guinea pigs?|chickens|hens|ducks|birds|pets?)`,
		),
		'Get the food out.',
	],
	[whole(`read ${THE}(?:next )?(?:book|chapter|article|magazine)`), 'Open it and read one line.'],
	[
		whole(
			`write ${THE}(?:[\\w-]+ )?(?:essay|blog(?: post)?|report|story|article|chapter|novel|poem)`,
		),
		'Write one bad line. It can be fixed later.',
	],
	[whole(`drink ${THE}(?:glass of )?water`), 'Get a glass.'],
	[whole('(?:(?:have|take) a (?:shower|bath)|shower|run a bath)'), 'Turn the water on.'],
]
const A_CALL = 'Bring up their number.'
const A_MESSAGE = 'Open a message to them and write “Hi”.'
const A_SMALL_PART = 'Just this bit. Nothing else.'

/** The first thing to do, if Nudge can be sure of one. */
function movementFor(title: string): string | null {
	const how = reaching(title)?.how
	// Finding the number is right whatever the news is. Writing “Hi” above it may not be.
	if (how === 'call') return A_CALL
	if (isHard(title)) return null
	if (how === 'write') return A_MESSAGE
	return MOVEMENTS.find(([matches]) => matches.test(title))?.[1] ?? null
}

/** Words that lose their capital in the middle of a sentence. A name never does. */
const ORDINARY_START =
	/^(?:the|it|it['’]s|its|they|they['’]ve|there|there['’]s|there['’]re|everything|things|nothing|all|a|an|one|my|clean)\b(?!['’])/i

/** How Nudge guesses these are done. They go by one word, so the whole name has to fit as well. */
const OF_A_CALL = 'The call is made'
const OF_A_MESSAGE = "It's sent"
const GOES_BY_ONE_WORD = [
	'The soil is damp',
	'The pile is gone',
	'They’ve been fed',
	'My name is on it',
]
/** What someone needs by the door is no help for these. */
const AT_HOME = /\b(?:online|website|zoom|teams|bed|sleep)\b/i

/** "Done when it's sent", or after a colon if it may not read as one sentence. */
function doneWhen(goal: Goal): string | null {
	const { measurable } = goal.smart
	if (!measurable) return null
	const isOurs = isGuess(goal, 'measurable')
	// "Call off the wedding" isn't done when a call is.
	if (isOurs && measurable === OF_A_CALL && !isForACall(goal.title)) return null
	if (isOurs && measurable === OF_A_MESSAGE && !isForAMessage(goal)) return null
	if (isOurs && GOES_BY_ONE_WORD.includes(measurable) && !movementFor(goal.title)) return null
	if (isOurs && /^I\b/.test(measurable)) return `Done when ${withFullStop(measurable)}`
	if (!isOurs || !ORDINARY_START.test(measurable)) return `Done when: ${measurable}`
	return `Done when ${withFullStop(measurable.charAt(0).toLowerCase() + measurable.slice(1))}`
}

const isForACall = (title: string) =>
	reaching(title) !== null || contactsIn(title).some(({ kind }) => kind === 'call')

/** "Text book" and "message board" aren't. */
const isForAMessage = ({ title }: Goal) =>
	!/^(?:text|message)\b/i.test(title) || reaching(title) !== null || contactsIn(title).length > 0

const withFullStop = (words: string) => (/[.!?…]$/.test(words) ? words : `${words}.`)

export function beginningFor(goal: Goal, state: NudgeState): Beginning {
	const parent = parentOf(goal, state)
	const { heading, wayIn } = wordsFor(goal, state)
	const { title, smart } = goal
	const contacts = contactsIn(title, smart.specific, smart.relevant, parent?.title ?? null)
	const isWrong = isGuess(goal, 'specific') && (isHard(title) || AT_HOME.test(title))
	const isOwn = smart.specific !== title && !isWrong
	const own = wayIn ?? (isOwn ? smart.specific : null)
	const isOneTap = contacts.some(({ kind }) => kind !== 'map')
	// A step Nudge came up with is small. One of theirs may not be.
	const isSmallPart = parent && isGuess(goal, 'specific') && !isHard(title)
	return {
		heading,
		// With their number right there, looking for it isn't the way in.
		firstStep:
			own ?? (isOneTap ? null : (movementFor(title) ?? (isSmallPart ? A_SMALL_PART : null))),
		opener: openerFor(title),
		contacts,
		doneWhen: doneWhen(goal),
		towards: parent && parent.title !== heading ? parent.title : null,
	}
}

/** Every line here that Nudge can show, for checking that it's all plain English. */
export const allBeginningText = (): string[] => [
	...MOVEMENTS.map(([, words]) => words),
	A_CALL,
	A_MESSAGE,
	A_SMALL_PART,
]
