import { shorten } from './shortName'

/** Somewhere to go or someone to reach that the person typed themselves, one tap away. */
export interface Contact {
	kind: 'call' | 'text' | 'email' | 'link' | 'map'
	/** What the button says. */
	label: string
	href: string
	/** Opens beside Nudge, so that it's still there to come back to. */
	isAnotherPage: boolean
}

/** More than this is a list to choose from, and that's no help. */
const MOST = 2
const LONGEST_LABEL = 36

const EMAIL = /[\w.+-]+@[a-z\d-]+(?:\.[a-z\d-]+)+/gi
const WEB_ADDRESS =
	/\bhttps?:\/\/[^\s<>"“”]+|(?<![@\w.-])(?:[a-z\d-]+\.)+(?:com|org|net|uk|io|dev|eu|ie)\b(?:\/[^\s<>"“”]*)?/gi
const NUMBER = /(?<![\w£$€#/.-])\+?\(?\d[\d\s().-]{6,20}\d(?![\w%/])/g
/** Three figures are only a number to ring when that's what it says to do with them. */
const SHORT_NUMBER =
	/\b(?:call|ring|phone|dial|text)\s+(999|112|111|101|105|119|116 ?123)(?=$|[.,;!?]|\s+(?:about|to|and|for|if|or)\b)/gi
/** What comes before a number that isn't for ringing. */
const A_REFERENCE =
	/\b(?:ref|reference|order|account|acct|policy|booking|invoice|customer|tracking|case|claim|card|parcel|sort code)(?:\s+(?:no|number|id|code))?[.:#]?\s*$/i

const POSTCODE = /\b[a-z]{1,2}\d[a-z\d]?\s?\d[abd-hjlnp-uw-z]{2}\b/i
const STREET =
	/\b\d+[a-z]?,?\s+(?!(?:more|minutes?|mins?|hours?|miles?|times?|days?|new|old|things?)\b)(?:[a-z’'-]+\s+){1,3}(?:street|st|road|rd|avenue|ave|lane|crescent|terrace|gardens|grove|mews|close|drive|square|court)\b/i

const digitsOf = (words: string) => words.replace(/[^\d+]/g, '')

function isRingable(digits: string) {
	if (/^\+|^00/.test(digits)) return /^(?:\+|00)[1-9]\d{7,13}$/.test(digits)
	return /^0[1-357-9]\d{8,9}$/.test(digits)
}

const WRITES = /^(?:text|message|whatsapp|dm|reply|send)\b/i

function toNumber(written: string, title: string): Contact {
	const isText = WRITES.test(title)
	return {
		kind: isText ? 'text' : 'call',
		label: `${isText ? 'Text' : 'Call'} ${written.trim()}`,
		href: `${isText ? 'sms' : 'tel'}:${digitsOf(written)}`,
		isAnotherPage: false,
	}
}

/** Without the full stop or the bracket that belongs to the sentence around it. */
function webAddress(written: string): string {
	const bare = written.replace(/[.,;:!?'’]+$/, '')
	const isOurs = bare.endsWith(')') && !bare.includes('(')
	return isOurs ? webAddress(bare.slice(0, -1)) : bare
}

/** Only ever a web page. Anything else a link could start is left as words. */
function toPage(written: string): Contact | null {
	const address = webAddress(written)
	try {
		const url = new URL(/^https?:/i.test(address) ? address : `https://${address}`)
		if (!/^https?:$/.test(url.protocol)) return null
		const name = shorten(url.hostname.replace(/^www\./, ''), LONGEST_LABEL)
		return { kind: 'link', label: `Open ${name}`, href: url.href, isAnotherPage: true }
	} catch {
		return null
	}
}

function placeIn(words: string): string | null {
	const street = STREET.exec(words)
	const postcode = POSTCODE.exec(words)
	if (!street) return postcode?.[0] ?? null
	// The town is between the two.
	const isTogether = postcode && postcode.index > street.index && postcode.index - street.index < 90
	return isTogether
		? words.slice(street.index, postcode.index + postcode[0].length)
		: (street[0] ?? null)
}

/**
 * Numbers, addresses and links in what someone typed about a task. Only ever theirs, never one
 * Nudge came up with: a wrong number is worse than none.
 */
export function contactsIn(title: string, ...others: (string | null)[]): Contact[] {
	const found = [title, ...others].flatMap((words) => {
		if (!words) return []
		const emails = [...words.matchAll(EMAIL)].map(
			([email]): Contact => ({
				kind: 'email',
				label: shorten(`Email ${email}`, LONGEST_LABEL),
				href: `mailto:${encodeURIComponent(email).replace('%40', '@')}`,
				isAnotherPage: false,
			}),
		)
		const withoutEmails = words.replace(EMAIL, ' ')
		const pages = [...withoutEmails.matchAll(WEB_ADDRESS)].flatMap(([page]) => toPage(page) ?? [])
		const rest = withoutEmails.replace(WEB_ADDRESS, ' ')
		const numbers = [...rest.matchAll(NUMBER)]
			.filter(({ 0: number, index }) => {
				return isRingable(digitsOf(number)) && !A_REFERENCE.test(rest.slice(0, index))
			})
			.map(([number]) => toNumber(number, title))
		const short = [...rest.matchAll(SHORT_NUMBER)].map(([, number = '']) => toNumber(number, title))
		const place = placeIn(rest)
		const map: Contact[] = place
			? [
					{
						kind: 'map',
						label: 'Find it on Google Maps',
						href: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}`,
						isAnotherPage: true,
					},
				]
			: []
		return [...numbers, ...short, ...emails, ...pages, ...map]
	})
	return found
		.filter(({ href }, i) => found.findIndex((each) => each.href === href) === i)
		.slice(0, MOST)
}

/** The same words without any of those, for saying out loud. */
export const withoutContacts = (words: string) =>
	words
		.replace(EMAIL, ' ')
		.replace(WEB_ADDRESS, ' ')
		.replace(NUMBER, ' ')
		.replace(/\s+/g, ' ')
		// "Ring mum on" and "book it at" were leading up to one.
		.replace(/\s+(?:on|at|via|from|to|by|using)[\s.,;:!?]*$/i, '')
		.trim()
