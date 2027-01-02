import { clearTone } from './clearWords'
import { couldBeHeavy } from './couldBeHeavy'
import { hearMinutes } from './ideas'
import { isChangingMedicine } from './medicine'
import { JUST_START } from './olderSteps'
import { isAllOrdinary, isKnownButForAName } from './ordinary'
import { wholePhrases } from './phrases'
import { canBeMessaged, reaching } from './reaching'
import { knownTask } from './smallTasks'
import { helpFor, plainly, waysFor } from './taskHelp'
import type { CameNext } from './types'
import { FEW_MINUTES, readsWell, WAYS, type WayOn } from './waysOn'

/**
 * Different ways to do a small thing, for after it failed. Like taskHelp.ts, it only goes by a whole
 * phrase it knows: "Book the MOT" can be done online, and "just five minutes of it" is silly for
 * "Drop the kids at school". What isn't here gets no idea, and Nudge says it hasn't one.
 */
export interface OtherWay {
	how: Extract<CameNext, 'message' | 'online' | 'few-minutes' | 'other-way'>
	/** What it would be called on the list. */
	title: string
	/** The same in the middle of a sentence: "book the MOT online". */
	words: string
	/** Only some of it. */
	isPart: boolean
	/** For another thing to do, rather than the same one done differently. */
	starts?: WayOn['starts']
}

const whole = (phrases: string[]) => wholePhrases([{ fits: { phrases: phrases.join('|') } }])
const THE = '(?:(?:the|my|our|a|an|some) )?'
const LOOKS = "(?:(?!(?:and|or|for|with|at|in|on|to|from)\\b)[\\p{L}\\d'’-]+ ){0,2}"

/** Ordinary things nearly everyone can do on a website. */
const isForAWebsite = whole([
	`book ${THE}(?:mot|car mot|trains?|train tickets?|flights?|hotel|campsite|holiday|cinema tickets?|tickets?|taxi|driving test|theory test|supermarket delivery|food delivery|eye test)`,
	`renew ${THE}(?:passport|driving licen[cs]e|tv licen[cs]e|library books?|railcard|bus pass|parking permit|car tax|car insurance|home insurance|travel insurance)`,
	`pay ${THE}(?:council tax|parking (?:ticket|fine)|credit card(?: bill)?|phone bill|electric(?:ity)? bill|gas bill|water bill|broadband bill|tv licen[cs]e|car tax|road tax)`,
	`(?:buy|order) ${THE}(?:${LOOKS})(?:stamps|ink|printer ink|books?|shoes|trainers|school shoes|uniforms?|birthday cards?|cards?|presents?|cat food|dog food|batteries|light ?bulbs?)`,
	`do ${THE}(?:food shop|weekly shop|big shop|supermarket shop)`,
])

/** Things that can stop after a few minutes, with that bit done and no harm in the rest. */
const isABitAtATime = whole([
	`(?:tidy|clean|clear|declutter|sort)(?: up| out)? ${THE}(?:${LOOKS})(?:house|flat|kitchen|bathroom|bedroom|living room|front room|lounge|dining room|hall|hallway|office|study|playroom|garage|shed|loft|garden|room|desk|table|worktops?|shelf|shelves|drawers?|cupboards?|wardrobe|pantry|fridge|freezer|car|van|paperwork|clothes|toys|photos|books|emails?|inbox)`,
	`(?:clean|clear|sort) ${THE}(?:fridge|freezer|garage|shed|loft|car|cupboards?|drawers?|wardrobe) out`,
	`(?:mow|cut) ${THE}(?:lawn|grass)|unpack(?: ${THE}(?:suitcase|bags?|boxes|shopping))?`,
	`revise(?: for ${THE}(?:[\\p{L}\\d'’-]+ ?){1,3})?`,
	`(?:tidy|clear) up|do ${THE}(?:tidying|cleaning|housework|ironing|gardening|weeding|filing|dusting)`,
	`(?:weed|dig) ${THE}(?:${LOOKS})(?:garden|flower ?beds?|beds?|borders?|allotment|patio|drive|path)`,
	`(?:iron|fold|put away) ${THE}(?:${LOOKS})(?:washing|laundry|clothes|shirts|ironing)`,
	`(?:write|work on|finish|edit) ${THE}(?:${LOOKS})(?:essay|report|story|chapter|novel|blog|blog post|dissertation|assignment|coursework|speech|cv|presentation|slides|cover letter)`,
	`do ${THE}(?:${LOOKS})(?:homework|coursework|revision|studying|accounts|expenses|tax return|timesheet|paperwork|admin)`,
	`(?:fill in|fill out|complete) ${THE}(?:${LOOKS})(?:form|application|application form|claim form|tax return|timesheet|expenses)`,
	`read ${THE}(?:${LOOKS})(?:book|chapter|report|article|contract|manual)`,
	`reply to ${THE}(?:${LOOKS})(?:emails|messages)`,
	`(?:paint|sand|strip) ${THE}(?:${LOOKS})(?:fence|shed|wall|walls|bedroom|hall|hallway|room|ceiling|door|doors)`,
	`practi[sc]e ${THE}(?:piano|guitar|violin|drums|scales|spanish|french|german|italian|welsh|driving theory)`,
])

/** What it was first called. */
export const withoutStart = (title: string) => {
	if (!title.startsWith(JUST_START)) return title
	const rest = title.slice(JUST_START.length)
	return rest.charAt(0).toUpperCase() + rest.slice(1)
}

/** As it reads in the middle of a sentence. "I" and names in capitals stay. */
export const inASentence = (title: string) => {
	const words = title.trim().replace(/[\s.!?]+$/, '')
	return /^[A-Z][a-z]/.test(words) ? words.charAt(0).toLowerCase() + words.slice(1) : words
}

/** What a call is about has to read just as well in a message. */
const READS_ON = /^(?:$|(?:back|about|to|re|regarding)\b)/i
const A_CALL = /^(?:call|phone|ring|facetime)\s+(?:back\s+)?/i
const SAY_IT = /^(?:ask|tell|invite|thank|remind|chase(?: up)?|speak (?:to|with)|talk to)\s+/i

/** Whether whoever comes next is someone to send a message to. */
const isToSomeoneKnown = (words: string) =>
	[3, 2, 1].some((count) => canBeMessaged(words.split(/\s+/).slice(0, count).join(' ')))

/** Everyday calls that need a voice. */
const BY_VOICE = /^(?:(?:the|my|our) )?(?:dentists?|opticians?|hotel|travel agents?)$/i

/** What Nudge knows to suggest for this way of putting it, whatever its words. Null for none. */
function waysByPhrase(plain: string): WayOn[] | null {
	const to = reaching(plain)
	if (to) {
		const isAbout = READS_ON.test(to.rest)
		if (to.how === 'write')
			return canBeMessaged(to.name) ? [...(isAbout ? [WAYS.oneLine] : []), WAYS.breakfast] : null
		return isAbout && (canBeMessaged(to.name) || BY_VOICE.test(to.name)) ? [WAYS.sayFirst] : null
	}
	const said = SAY_IT.exec(plain)
	if (said) return isToSomeoneKnown(plain.slice(said[0].length)) ? [WAYS.byMessage] : null
	const ways = waysFor(plain)
	const isOnline = isForAWebsite(plain) !== undefined
	const isBitByBit = isABitAtATime(plain) && !hearMinutes(plain)
	const more = [...(isOnline ? [WAYS.online] : []), ...(isBitByBit ? [FEW_MINUTES, WAYS.tea] : [])]
	if (!ways) return more.length ? more : null
	const isLeftOut = (way: WayOn) => way === FEW_MINUTES && hearMinutes(plain)
	return [...new Set([...more.filter((way) => way !== WAYS.tea), ...ways])].filter(
		(way) => !isLeftOut(way),
	)
}

/** Longer than this is never one of the phrases, and only slow to look through. */
const LONGEST_PHRASE = 200

const named = (title: string) =>
	withoutStart(title)
		.trim()
		.replace(/[\s.!?]+$/, '')

/**
 * The ways Nudge knows for the whole of it: the way it's put, and every word in it. Null if there's
 * any of it that Nudge doesn't know, as what it doesn't know could be what matters.
 */
function knownWays(title: string): WayOn[] | null {
	const name = named(title)
	if (name.length > LONGEST_PHRASE || clearTone(name)) return null
	const plain = plainly(name)
	// A way round telling someone, or packing it all up, isn't Nudge's to think of.
	if (couldBeHeavy(plain) || isChangingMedicine(plain)) return null
	// What's said to someone has to be fine in every word, as the wrong idea there could do harm.
	const isFine = reaching(name) || SAY_IT.test(name) ? isAllOrdinary : isKnownButForAName
	return isFine(plain) ? waysByPhrase(name) : null
}

/** An everyday thing, from its first word to its last. */
export const isOrdinaryThing = (title: string) =>
	knownWays(title) !== null && isAllOrdinary(plainly(named(title)))

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/** Every way Nudge knows, the most different first. None for anything it doesn't know. */
export function otherWays(title: string): OtherWay[] {
	const known = knownWays(title)
	if (!known) return []
	const name = named(title)
	const ways: OtherWay[] = []
	const to = reaching(name)
	if (to?.how === 'call' && canBeMessaged(to.name) && READS_ON.test(to.rest)) {
		const title = name.replace(A_CALL, 'Message ')
		ways.push({ how: 'message', title, words: inASentence(title), isPart: false })
	}
	const phrase = inASentence(to ? name : plainly(name))
	for (const way of known) {
		if (way === FEW_MINUTES)
			ways.push({
				how: 'few-minutes',
				title: `${JUST_START}${inASentence(name)}`,
				words: 'just a few minutes of it, then stop',
				isPart: true,
			})
		else if (readsWell(phrase, way)) {
			const words = way.words(phrase)
			ways.push({
				how: way === WAYS.online ? 'online' : 'other-way',
				title: capital(words),
				words,
				isPart: way.isPart ?? false,
				...(way.starts ? { starts: way.starts } : {}),
			})
		}
	}
	return ways
}

/** Whatever comes after one of these, some of it is no use. */
const ALL_OR_NOTHING =
	/^(?:call|phone|ring|facetime|text|message|email|whatsapp|ask|tell|speak|talk|take|have|use|drop|pick up|collect|fetch|catch|turn|lock|go|visit|see|meet|attend|post|pay|book)\b/i

/**
 * Whether some of it can be done and the rest left. "No" for what's all or nothing, such as a call
 * or a school run, and null for anything Nudge doesn't know.
 */
export function canBeInPart(title: string): boolean | null {
	const name = withoutStart(title)
	if (clearTone(name)) return false
	if (name.length > LONGEST_PHRASE) return null
	if (otherWays(name).some(({ isPart }) => isPart)) return true
	const isOneGo = ALL_OR_NOTHING.test(name) || knownTask(name)?.isOneGo
	return isOneGo || knownWays(name) !== null || helpFor(name) !== null ? false : null
}

/** How to begin, if that's known. */
export const beginWith = (title: string) => helpFor(withoutStart(title))?.startWith ?? null
