import { withoutContacts } from './contacts'

/**
 * Calls and messages. "Ring" and "call" start plenty that isn't a phone call, and the wrong words
 * to someone are worse than none, so this only says what's certain. Everything else gets nothing.
 */

/** Said close to news like this, anything ready-made would sound wrong. */
const HARD =
	/\b(?:funeral|wake|burial|ashes|grave(?:side)?|cremat\w*|eulogy|condolences?|hospice|died|dead|dying|death|passed away|lost (?:his|her|their|my|our|the)|cancer|tumou?r|lump|biops\w+|scan|results|chemo\w*|terminal|stroke|overdose|miscarr\w*|stillb\w*|abortion|pregnan\w*|diagnos\w*|illness|depress\w*|anxi\w+|suicid\w*|self[- ]harm\w*|rehab|abus\w*|assault\w*|rap(?:e|ed|ist)|violen\w*|police|court|arrest\w*|prison|divorc\w*|separat\w+|custody|break(?:ing)? up|broke up|split(?:ting)? up|leav(?:e|ing) (?:him|her|them|me)|affair|evict\w*|debts?|bailiffs?|bankrupt\w*|redundan\w*|sacked|fired|quit(?:ting)?|resign\w*|notice|grievance|complain\w*|sorry|apolog\w*|the will|put(?:ting)? .*\b(?:down|to sleep))\b/i
export const isHard = (words: string) => HARD.test(words)

/** People who'd know the voice. Only when it's them: "Mum's doctor" wouldn't. */
const CLOSE =
	/^(?:my )?(?:mum|mam|mom|mummy|dad|daddy|nan|nana|nanna|gran|granny|grandma|grandad|granddad|sister|brother|auntie|aunty|uncle|son|daughter|wife|husband|partner|girlfriend|boyfriend|best friend)$/i
/** Someone whose job is to take calls from people they don't know. */
const SERVICE =
	/^(?:(?:the|my|our) )?(?:dentists?|doctors?|doctor['’]s|gp|gp surgery|surgery|bank|council|garage|vets?|school|nursery|plumber|electrician|builder|roofer|locksmith|hairdressers?|barbers?|opticians?|pharmacy|chemist|library|gym|landlord|letting agents?|estate agents?|insurance(?: company)?|insurers?|energy company|(?:gas|water|electric(?:ity)?|phone|broadband|internet) (?:company|supplier|provider)|accountant|hotel|restaurant|airline|travel agents?)$/i

/** What follows "call" when it isn't a phone call, or when who to call is the whole question. */
const NOT_WHO =
	/^(?:off|in|round|around|out|on|up|by|over|back|down|it|for|about|to|an?|of|time|dibs|fence|shots|tunes?|(?:the )?(?:bell|doorbell|till|register|changes|shots))\b/i
/** Words that say a call or a message is about to be had with whoever came before them. */
const SPEAKS =
	/^(?:about|re|regarding|back|again|(?:to|and) (?:arrange|ask|book|cancel|change|check|confirm|say|see|tell|thank|let|rearrange|order|renew|remind|invite|wish|chase|discuss|talk)|before|after)\b/i

const A_NAME = /^\p{Lu}[\p{L}'’-]*(?: \p{Lu}[\p{L}'’-]*){0,2}$/u
/** "My partner's mum": someone to call, and nobody who'd know the voice for sure. */
const isSomeones = (name: string) => {
	const [whose = '', of] = name.split(/(?<=['’]s?) /)
	return of !== undefined && whose.length > 0 && (CLOSE.test(of) || SERVICE.test(of))
}
const MOST_WORDS_IN_A_NAME = 4

interface Reaching {
	how: 'call' | 'write'
	/** What they're to someone Nudge can be sure about. */
	who: 'close' | 'service' | 'someone'
	/** What comes after who it is: "about my tooth". */
	rest: string
}

const VERB =
	/^(?:(call|phone|ring|facetime)|(email|message|text|whatsapp|dm|reply to|respond to|write back to|get back to))\s+/i

/** Who a call or a message is to, and what comes after. Null unless that's clearly what it is. */
export function reaching(title: string): Reaching | null {
	const plain = withoutContacts(title).replace(/[\s.,;:!?]+$/, '')
	const verb = VERB.exec(plain)
	if (!verb) return null
	const how = verb[1] ? 'call' : 'write'
	const words = plain
		.slice(verb[0].length)
		.replace(/^back\s+(?=\S)/i, '')
		.split(/\s+/)
	if (NOT_WHO.test(words.join(' '))) return null
	for (let end = Math.min(words.length, MOST_WORDS_IN_A_NAME); end > 0; end--) {
		const name = words.slice(0, end).join(' ')
		const rest = words.slice(end).join(' ')
		const who = CLOSE.test(name) ? 'close' : SERVICE.test(name) ? 'service' : 'someone'
		const isAbout =
			SPEAKS.test(rest) || (who !== 'someone' && /^(?:to|and|for|if|when)\b/i.test(rest))
		if (rest && !isAbout) continue
		// "Phone contract" and "text books" end here too, so a name has to look like one, or be spoken to.
		const looksRight = rest ? !/\b(?:to|and|in|on|off)\b/i.test(name) : A_NAME.test(name)
		if (who === 'someone' && !looksRight && !isSomeones(name)) continue
		return { how, who, rest }
	}
	return null
}

/** What a service can be told straight off, just as it was typed. */
const SAYABLE =
	/^(?:about|to (?:arrange|ask about|book|cancel|change|chase|check|confirm|order|rearrange|renew)) \S/i
/** Said out loud, these would be about the wrong person, or aren't part of what to say. */
const READS_WRONG =
	/\b(?:he|she|they|him|her|hers|his|them|their|theirs|you|your|yours|when|before|after|if|because|until|while|then|and|or|today|tonight|tomorrow|asap)\b/i
const LONGEST_TO_SAY = 60

export interface Opener {
	label: string
	words: string
}

/** Something they could say or write, if it's certain to sound right. */
export function openerFor(title: string): Opener | null {
	const to = reaching(title)
	if (!to || isHard(title)) return null
	const label = to.how === 'call' ? 'You could say:' : 'You could write:'
	const rest = to.rest.replace(/^(?:back|again)\b\s*/i, '')
	if (to.who === 'close')
		return to.how === 'call' && !rest
			? { label, words: '“Hi, it’s me. Is now a good time?”' }
			: null
	if (to.who !== 'service') return null
	if (!rest)
		return to.how === 'call'
			? { label, words: '“Hi. Can you help me with something, please?”' }
			: null
	const isSayable = SAYABLE.test(rest) && rest.length <= LONGEST_TO_SAY && !READS_WRONG.test(rest)
	if (!isSayable) return null
	return { label, words: `“Hi. I’m ${to.how === 'call' ? 'calling' : 'writing'} ${rest}.”` }
}
