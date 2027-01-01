import { type Contact, contactsIn, withoutContacts } from './contacts'
import { isGuess, parentOf } from './kinds'
import { wordsFor } from './noteWords'
import type { Goal, NudgeState } from './types'

/**
 * What helps someone begin, once they've picked something. Starting is the hard part, so it's the
 * smallest first movement or something to say, and only from what Nudge really knows.
 */
export interface Beginning {
	heading: string
	/** The first thing to do. Null when a tap on a contact is the first thing. */
	firstStep: string | null
	/** Something they could say or write. */
	opener: { label: string; words: string } | null
	contacts: Contact[]
	/** How they'll know they can stop. */
	doneWhen: string | null
	/** The bigger thing it's for, unless that's the heading. */
	towards: string | null
}

const IS_CALL = /^(?:call|phone|ring|facetime)\b/i
const IS_MESSAGE =
	/^(?:email|message|text|reply|respond|whatsapp|write back|write to|get back to|dm)\b/i

/** The smallest first movement, by how a name begins. In order: the first that fits is used. */
const MOVEMENTS: [RegExp, string][] = [
	[IS_CALL, 'Bring up their number.'],
	[IS_MESSAGE, 'Open it and write “Hi”.'],
	[
		/^(?:ask|tell|invite|thank|remind|speak to|talk to|chase)\b/i,
		'Open a message to them and write “Hi”.',
	],
	[/^sign\b(?! up)/i, 'Get it in front of you.'],
	[/^(?:pay|transfer)\b/i, 'Get out whatever you pay with.'],
	[/^(?:renew|submit|hand in|upload)\b/i, 'Open the page, or find the form.'],
	[/^(?:buy|order|get (?:a|an|some|more|new))\b/i, 'Open one shop, or put some shoes on.'],
	[
		/\b(?:bins?|recycling|rubbish) out\b|^(?:take|put) out the (?:bins?|recycling|rubbish)\b/i,
		'Shoes on.',
	],
	[/^(?:go|walk|run|jog|swim|cycle|visit|meet)\b/i, 'Shoes on.'],
	[/^(?:unload|empty) the dishwasher\b/i, 'Open it and take out one cup.'],
	[/^load the dishwasher\b/i, 'Put one cup in.'],
	[/^(?:hang|fold|put away|iron|sort)\b/i, 'Pick up one thing.'],
	[/^(?:hoover|vacuum)\b/i, 'Get the hoover out.'],
	[/^sweep\b/i, 'Get the brush out.'],
	[/^mop\b/i, 'Get the mop out.'],
	[/^(?:change|make) (?:the|my|our) (?:beds?|sheets|bedding)\b/i, 'Pull the covers back.'],
	[/^water\b/i, 'Fill something with water.'],
	[/^feed\b/i, 'Get the food out.'],
	[/^read\b/i, 'Open it and read one line.'],
	[/^write\b/i, 'Write one bad line. It can be fixed later.'],
	[/^drink\b/i, 'Get a glass.'],
	[/^(?:have|take) a (?:shower|bath)\b|^shower\b/i, 'Turn the water on.'],
]

const A_SMALL_PART = 'Just this bit. Nothing else.'
const TWO_MINUTES = 'Just the first two minutes. Stop there if you like.'

/** After "to", only words that carry on from "I'm calling to". "Call in to work" doesn't. */
const WHAT_ABOUT =
	/\b(about\s+.+|to\s+(?:arrange|ask|book|cancel|change|chase|check|complain|confirm|discuss|find|move|order|pay|query|rearrange|renew|report|say|see|sort)\b.+)$/i
/** Said to the person it's about, these would be the wrong word. The rest may not be for them. */
const READS_WRONG =
	/\b(?:he|she|they|him|her|hers|his|them|their|you|your|when|before|after|if|because|until|while|then)\b/i
const LONGEST_TO_SAY = 60
/** The people who'd know the voice. */
const KNOWS_THEM =
	/^(?:my\s+)?(?:mum|mam|mom|dad|nan|nana|gran|grandma|grandad|granddad|sister|brother|auntie|uncle|son|daughter|wife|husband|partner|friend)\b/i

function openerFor(title: string): Beginning['opener'] {
	const isCall = IS_CALL.test(title)
	if (!isCall && !IS_MESSAGE.test(title)) return null
	const plain = withoutContacts(title).replace(/[\s.,;:!?]+$/, '')
	const who = plain.replace(/^\S+\s+(?:back\s+)?/, '')
	const about = WHAT_ABOUT.exec(plain)?.[1]
	const isSayable = about && about.length <= LONGEST_TO_SAY && !READS_WRONG.test(about)
	if (!isCall)
		return isSayable && /^about/i.test(about)
			? { label: 'You could write:', words: `“Hi. Quick one ${about}.”` }
			: null
	const hello = KNOWS_THEM.test(who) ? 'Hi, it’s me.' : 'Hi.'
	const rest = isSayable
		? `I’m calling ${about}.`
		: /^the\b/i.test(who)
			? 'Can you help me with something, please?'
			: 'Is now a good time?'
	return { label: 'You could say:', words: `“${hello} ${rest}”` }
}

/** Words that lose their capital in the middle of a sentence. A name never does. */
const ORDINARY_START =
	/^(?:the|it|it['’]s|its|they|they['’]ve|there|there['’]s|there['’]re|everything|things|nothing|all|a|an|one|my|clean)\b(?!['’])/i

/** "Done when it's sent", or after a colon if it may not read as one sentence. */
function doneWhen(goal: Goal): string | null {
	const { measurable } = goal.smart
	if (!measurable) return null
	const isOurs = isGuess(goal, 'measurable')
	if (isOurs && /^I\b/.test(measurable)) return `Done when ${withFullStop(measurable)}`
	if (!isOurs || !ORDINARY_START.test(measurable)) return `Done when: ${measurable}`
	return `Done when ${withFullStop(measurable.charAt(0).toLowerCase() + measurable.slice(1))}`
}

const withFullStop = (words: string) => (/[.!?…]$/.test(words) ? words : `${words}.`)

export function beginningFor(goal: Goal, state: NudgeState): Beginning {
	const parent = parentOf(goal, state)
	const { heading, wayIn } = wordsFor(goal, state)
	const { title, smart } = goal
	const contacts = contactsIn(title, smart.specific, smart.relevant, parent?.title ?? null)
	const own = wayIn ?? (smart.specific && smart.specific !== title ? smart.specific : null)
	const movement = MOVEMENTS.find(([matches]) => matches.test(title))?.[1]
	const isOneTap = contacts.some(({ kind }) => kind !== 'map')
	return {
		heading,
		// With their number right there, looking for it isn't the way in.
		firstStep: own ?? (isOneTap ? null : (movement ?? (parent ? A_SMALL_PART : TWO_MINUTES))),
		opener: openerFor(title),
		contacts,
		doneWhen: doneWhen(goal),
		towards: parent && parent.title !== heading ? parent.title : null,
	}
}

/** Every line here that Nudge can show, for checking that it's all plain English. */
export const allBeginningText = (): string[] => [
	...MOVEMENTS.map(([, words]) => words),
	A_SMALL_PART,
	TWO_MINUTES,
]
