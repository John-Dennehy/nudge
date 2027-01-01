import { withoutContacts } from './contacts'

/**
 * Calls and messages. "Ring" and "call" start plenty that isn't a phone call, and the wrong words
 * to someone are worse than none, so this only says what's certain. Everything else gets nothing.
 */

/** Said close to news like this, anything ready-made would sound wrong. */
const HARD =
	/\b(?:funeral|memorial|wake|burial|ashes|grave(?:side)?|cremat\w*|eulogy|condolences?|hospice|died|dead|dying|death|passed away|lost (?:his|her|their|my|our|the)|cancer|tumou?r|lump|biops\w+|scan|results|chemo\w*|terminal|stroke|overdose|miscarr\w*|stillb\w*|abortion|pregnan\w*|diagnos\w*|illness|depress\w*|anxi\w+|suicid\w*|self[- ]harm\w*|rehab|abus\w*|assault\w*|rap(?:e|ed|ist)|violen\w*|police|court|arrest\w*|prison|divorc\w*|separat\w+|custody|break(?:ing)? up|broke up|split(?:ting)? up|leav(?:e|ing) (?:him|her|them|me)|affair|evict\w*|debts?|bailiffs?|bankrupt\w*|redundan\w*|sacked|fired|quit(?:ting)?|resign\w*|notice|grievance|complain\w*|sorry|apolog\w*|the will|put(?:ting)? .*\b(?:down|to sleep))\b/i
export const isHard = (words: string) => HARD.test(words)

/** People who'd know the voice. Only when it's them: "Mum's doctor" wouldn't. */
const CLOSE =
	/^(?:my )?(?:mum|mam|mom|mummy|dad|daddy|nan|nana|nanna|gran|granny|grandma|grandad|granddad|sister|brother|auntie|aunty|uncle|son|daughter|wife|husband|partner|girlfriend|boyfriend|best friend)$/i
/** Someone whose job is to take calls from people they don't know. */
const SERVICE =
	/^(?:(?:the|my|our) )?(?:dentists?|doctors?|doctor['’]s|gp|gp surgery|surgery|bank|council|garage|vets?|school|nursery|plumber|electrician|builder|roofer|locksmith|hairdressers?|barbers?|opticians?|pharmacy|chemist|library|gym|landlord|letting agents?|estate agents?|insurance(?: company)?|insurers?|energy company|(?:gas|water|electric(?:ity)?|phone|broadband|internet) (?:company|supplier|provider)|accountant|hotel|restaurant|airline|travel agents?)$/i

/** Anyone else who can be written to. "Email the invoice" isn't to an invoice. */
const PEOPLE =
	'mother|father|stepmum|stepdad|parents|grandparents|family|cousins?|niece|nephew|in-laws|mother-in-law|father-in-law|(?:best )?friends?|mates?|housemates?|flatmates?|neighbours?|boss|manager|supervisor|team leader|colleagues?|team|group|class|group chat|family chat|teachers?|tutor|head ?teacher|childminder|nanny|babysitter|carers?|nurses?|midwife|health visitor|therapist|counsellor|physio|social worker|solicitor|lawyer|clients?|customers?|agent|coach|instructor|cleaner|gardener|window cleaner|mechanic|receptionist|office|hospital|clinic|hospice|charity|committee|vicar|priest|mp|councillor|supplier|seller|buyer|organisers?|host|guests|tenants?|kids|children'
const WHOSE = "(?:the|my|our|his|her|their|\\p{L}[\\p{L}-]*(?:['’]s|s['’]))"
const A_PERSON = new RegExp(`^${WHOSE} (?:[\\p{L}'’-]+ ){0,2}(?:${PEOPLE})$`, 'iu')

/** "The crisis team", "my social worker", "Nan's carer". Nobody calls the words ruled out below. */
const SOMEONE_TO_CALL = new RegExp(`^${WHOSE}(?: [\\p{L}\\d'’&-]+){1,3}$`, 'iu')
const NOT_IN_A_NAME =
	/(?<![\w-])(?:in|on|off|up|out|over|back|down|round|around|for|by|at|to|and|or|from|with|through|into|about|when|if|it)(?![\w-])/i
/** The ends of sayings and of things that ring or get called, but not on a phone. */
const NEVER_CALLED =
	/\b(?:shots?|tunes?|bells?|doorbells?|till|register|changes|alarms?|vote|election|match|game|strike|meeting|bluff|lift|elevator|kids|children|boys|girls|cats?|dogs?|puppy|kitten|roll|names?|time|cards?|number|ball|toss|contract|case|screen|bill|charger|order|box|binder|fence|finger|ears?|neck|wedding|party|day|truce|loan|debt|play|spade|bingo|numbers)$/i
const isToCall = (name: string) =>
	SOMEONE_TO_CALL.test(name) && !NOT_IN_A_NAME.test(name) && !NEVER_CALLED.test(name)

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

/** Someone who's theirs to see or speak to, going by more than a capital letter. */
export const isTheirPerson = (name: string) =>
	CLOSE.test(name) ||
	A_PERSON.test(name) ||
	isSomeones(name) ||
	/^(?:the|my) (?:doctor|dentist|gp|vet|optician)$/i.test(name)
/** Anyone, if it's clear that's who it is. */
export const isPerson = (name: string) =>
	isTheirPerson(name) || SERVICE.test(name) || (A_NAME.test(name) && name !== 'God')

/** First names people often have. Any other word with a capital could be a helpline. */
const FIRST_NAME =
	/^(?:my friend )?(?:Adam|Aisha|Alan|Alex|Ali|Alice|Alison|Amanda|Amy|Andrew|Andy|Angela|Anna|Anne|Ben|Beth|Bob|Brian|Callum|Carol|Charlie|Charlotte|Chloe|Chris|Claire|Clare|Colin|Craig|Dan|Daniel|Dave|David|Debbie|Diane|Ed|Elaine|Ellie|Emily|Emma|Fatima|Fiona|Fran|Gary|Gemma|George|Graham|Hannah|Harry|Heather|Helen|Ian|Imran|Jack|Jackie|Jake|James|Jan|Jane|Jen|Jenny|Jess|Jim|Jo|Joe|John|Jon|Josh|Julie|Karen|Kate|Kath|Katie|Keith|Kelly|Ken|Kev|Kevin|Kim|Laura|Lauren|Leah|Lee|Lewis|Linda|Lisa|Liz|Louise|Lucy|Luke|Maria|Martin|Mary|Matt|Megan|Michael|Michelle|Mike|Mohammed|Naomi|Neil|Nick|Nicola|Oliver|Olivia|Omar|Paul|Pete|Peter|Phil|Priya|Rachel|Raj|Rebecca|Richard|Rob|Robert|Robin|Ruth|Ryan|Sally|Sam|Sandra|Sara|Sarah|Scott|Sean|Sharon|Simon|Sophie|Steph|Steve|Stuart|Sue|Susan|Tim|Tina|Tom|Tony|Tracey|Vicky|Yusuf|Zoe)$/
/** Everyday people and places that are glad of a message. */
const GLAD_OF_A_MESSAGE =
	/^(?:(?:the|my|our) )?(?:(?:best )?(?:friend|mate)|neighbours?|boss|manager|colleague|cousin|niece|nephew|aunt|flatmate|housemate|teacher|tutor|childminder|babysitter|dog walker|cleaner|gardener|window cleaner|hairdressers?|barbers?|garage|mechanic|school|nursery|library|gym|restaurant|hotel|café|cafe|builder|decorator|landlord|letting agents?|estate agents?|travel agents?|accountant|photographer|office)$/i
/** Whether a message would do just as well as a call, by who it's to. Only a short list of them. */
export const canBeMessaged = (name: string) =>
	CLOSE.test(name) || GLAD_OF_A_MESSAGE.test(name) || FIRST_NAME.test(name)
/** People who get rung when something has gone wrong. */
const FOR_TROUBLE =
	/\b(?:doctor|gp|surgery|vets?|plumber|electrician|locksmith|energy|gas|water|electric)/i
/** Whether it's an everyday call. Anyone Nudge doesn't know could be a helpline. */
export const isEverydayCall = (name: string) =>
	canBeMessaged(name) ||
	isSomeones(name) ||
	A_PERSON.test(name) ||
	(SERVICE.test(name) && !FOR_TROUBLE.test(name))

const MOST_WORDS_IN_A_NAME = 4

/** What's in a message, straight after who it's to: "text mum happy birthday". */
const SAYS = {
	anything: /^\S/,
	something:
		/^(?:happy|merry|the|that|this|my|our|a|an|some|thanks|thank|i|i['’]m|we|we['’]re|if|when|where|what|how|his|her|their)\b/i,
}
/** "Email the invoice about May" and "text book about cats" aren't to anybody. */
const isSpokenTo = (name: string, how: 'call' | 'write') =>
	!/\b(?:to|and|in|on|off)\b/i.test(name) &&
	(how === 'call' ||
		(!/^(?:the|my|our|his|her|their|this|that|an?)\b/i.test(name) &&
			!/\b(?:books?|messages?|boards?|emails?|photos?|files?|invoices?|forms?|reports?)$/i.test(
				name,
			)))

interface Reaching {
	how: 'call' | 'write'
	/** What they're to someone Nudge can be sure about. */
	who: 'close' | 'service' | 'someone'
	name: string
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
		const isKnown = who !== 'someone' || (how === 'call' ? isToCall(name) : A_PERSON.test(name))
		const isAbout =
			SPEAKS.test(rest) ||
			(isKnown && /^(?:to|and|for|if|when)\b/i.test(rest)) ||
			(how === 'write' && SAYS[who === 'close' ? 'anything' : 'something'].test(rest))
		if (rest && !isAbout) continue
		// "Phone contract" and "text books" end here too, so a name has to look like one, or be spoken to.
		const looksRight = rest ? isSpokenTo(name, how) : A_NAME.test(name)
		if (!isKnown && !looksRight && !isSomeones(name)) continue
		return { how, who, name, rest }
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
