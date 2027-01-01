import { hearMinutes } from './ideas'
import { JUST_START } from './olderSteps'
import { isHard, reaching } from './reaching'
import { helpFor } from './taskHelp'
import type { CameNext } from './types'

/**
 * Different ways to do a small thing, for after it failed. Like taskHelp.ts, it only goes by a whole
 * phrase it knows: "Book the MOT" can be done online, and "just five minutes of it" is silly for
 * "Drop the kids at school". What isn't here gets no idea, and Nudge says it hasn't one.
 */
export interface OtherWay {
	how: Extract<CameNext, 'message' | 'online' | 'few-minutes'>
	/** What it would be called on the list. */
	title: string
	/** The same in the middle of a sentence: "book the MOT online". */
	words: string
}

const whole = (phrase: string) => new RegExp(`^(?:${phrase})$`, 'iu')
const THE = '(?:(?:the|my|our|a|an|some) )?'
const LOOKS = "(?:(?!(?:and|or|for|with|at|in|on|to|from)\\b)[\\p{L}\\d'’-]+ ){0,2}"

/** Ordinary things nearly everyone can do on a website. */
const ONLINE = whole(
	[
		`book ${THE}(?:mot|car mot|trains?|train tickets?|flights?|hotel|campsite|holiday|cinema tickets?|tickets?|taxi|driving test|theory test|supermarket delivery|food delivery|eye test)`,
		`renew ${THE}(?:passport|driving licen[cs]e|tv licen[cs]e|library books?|railcard|bus pass|parking permit|car tax|car insurance|home insurance|travel insurance)`,
		`pay ${THE}(?:council tax|parking (?:ticket|fine)|credit card(?: bill)?|phone bill|electric(?:ity)? bill|gas bill|water bill|broadband bill|tv licen[cs]e|car tax|road tax)`,
		`(?:buy|order) ${THE}(?:${LOOKS})(?:stamps|ink|printer ink|books?|shoes|trainers|school shoes|uniforms?|birthday cards?|cards?|presents?|cat food|dog food|batteries|light ?bulbs?)`,
		`do ${THE}(?:food shop|weekly shop|big shop|supermarket shop)`,
	].join('|'),
)

/** Things that can stop after a few minutes, with that bit done and no harm in the rest. */
const A_BIT_AT_A_TIME = whole(
	[
		`(?:tidy|clean|clear|declutter|sort)(?: up| out)? ${THE}(?:${LOOKS})(?:house|flat|kitchen|bathroom|bedroom|living room|front room|lounge|dining room|hall|hallway|office|study|playroom|garage|shed|loft|garden|room|desk|table|worktops?|shelf|shelves|drawers?|cupboards?|wardrobe|pantry|fridge|freezer|car|van|paperwork|clothes|toys|photos|books|emails?|inbox)`,
		`(?:tidy|clear) up|do ${THE}(?:tidying|cleaning|housework|ironing|gardening|weeding|filing|dusting)`,
		`(?:weed|dig) ${THE}(?:${LOOKS})(?:garden|flower ?beds?|beds?|borders?|allotment|patio|drive|path)`,
		`(?:iron|fold|put away) ${THE}(?:${LOOKS})(?:washing|laundry|clothes|shirts|ironing)`,
		`(?:write|work on|finish|edit) ${THE}(?:${LOOKS})(?:essay|report|story|chapter|novel|blog|blog post|dissertation|assignment|coursework|speech|cv|presentation|cover letter)`,
		`do ${THE}(?:${LOOKS})(?:homework|coursework|revision|studying|accounts|expenses|tax return|paperwork|admin)`,
		`(?:fill in|fill out|complete) ${THE}(?:${LOOKS})(?:form|application|application form|claim form|tax return|timesheet|expenses)`,
		`read ${THE}(?:${LOOKS})(?:book|chapter|report|article|contract|manual)`,
		`reply to ${THE}(?:${LOOKS})(?:emails|messages)`,
		`(?:paint|sand|strip) ${THE}(?:${LOOKS})(?:fence|shed|wall|walls|bedroom|hall|hallway|room|ceiling|door|doors)`,
		`practi[sc]e ${THE}(?:piano|guitar|violin|drums|scales|spanish|french|german|italian|welsh|driving theory)`,
	].join('|'),
)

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

/** Every way Nudge knows, the most different first. None for anything it doesn't know. */
export function otherWays(title: string): OtherWay[] {
	const name = withoutStart(title)
	const plain = name.trim().replace(/[\s.!?]+$/, '')
	if (isHard(plain)) return []
	const ways: OtherWay[] = []
	const add = (how: OtherWay['how'], title: string, words = inASentence(title)) =>
		ways.push({ how, title, words })

	const to = reaching(plain)
	if (to?.how === 'call' && READS_ON.test(to.rest))
		add('message', plain.replace(A_CALL, 'Message '))
	if (ONLINE.test(plain)) add('online', `${plain} online`)
	if (A_BIT_AT_A_TIME.test(plain) && !hearMinutes(plain))
		add(
			'few-minutes',
			title.startsWith(JUST_START) ? title : `${JUST_START}${inASentence(plain)}`,
			'just a few minutes of it, then stop',
		)
	return ways
}

/** How to begin, if that's known. */
export const beginWith = (title: string) => helpFor(withoutStart(title))?.startWith ?? null
