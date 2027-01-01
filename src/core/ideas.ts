import { findDue } from './dates'

/**
 * Hears the separate things in a brain dump, typed or spoken: lists, sentences, and rambles held
 * together by "and then I still haven't". Everything said stays in what comes out, apart from
 * words with nothing to do in them.
 */

/** Words that usually start an action. Used to split "call mum and book the dentist". */
const VERBS =
	'apply|arrange|ask|assemble|bake|back up|book|bring|buy|call|cancel|change|charge|chase|check|choose|clean|clear|collect|cook|cut|deal with|declutter|decide|decorate|descale|do|donate|draft|drive|drop|dust|email|empty|feed|file|fill in|fill out|find|finish|fix|fold|get|give|go|hang|hoover|host|invite|iron|learn|look|make|measure|meet|mend|message|mop|move|order|organi[sz]e|pack|paint|pay|phone|pick|plan|post|practi[cs]e|prep|prepare|print|put|read|redo|register|remind|renew|repair|replace|reply|research|return|review|revise|ring|save|schedule|see|sell|send|set up|shower|sign|sort|speak to|start|stop|study|submit|sweep|take|talk to|tell|text|throw|tidy|transfer|unblock|unload|update|vacuum|visit|walk|wash|watch|water|wipe|write'

/** What people say before the thing itself: "ugh I really need to". */
const SPOKEN =
	'(?:oh|and|also|plus|then|ugh|argh|um+|uh+|er+m*|hm+|like|well|ok|okay|so|right|yeah|basically|anyway|maybe|perhaps|probably|honestly|really|still|finally|actually|just|but)[,\\s]+'
const MEANING_TO =
	"(?:i(?:'ve| have)? (?:(?:really|still|just|also|probably|definitely|so) )*(?:need|have|ought|want|must|should|gotta|got|had better|would like|would love|hope|wish|plan|keep meaning|keep forgetting|been meaning|been wanting)(?: to)?|i(?:'m| am) (?:(?:really|still|also) )*(?:meant|supposed|trying|hoping|going) to|i(?:'d| would) (?:really )?(?:like|love) to|i(?:'ve| have) (?:also |still |really )?got to|(?:need|want|have|got|ought|trying|hoping) to|(?:gotta|must|should)|(?:remember|don't forget|can't forget|mustn't forget) to|(?:i )?(?:keep )?(?:forgetting|meaning) to|(?:i(?:'ve| have) )?been (?:thinking|meaning) (?:(?:that )?i (?:really )?(?:need|should|ought|want)(?: to)?|to|about)|(?:i think |i guess )i (?:really |probably )?(?:need|should|ought|want|have)(?: to)?|i think|i guess|we(?:'ve| have)? (?:really |still |also )?(?:need|have|got|ought|should|must)(?: to)?|there(?:'s| is| are)(?: also| still)?)\\s+"
const BEFORE_THE_THING = new RegExp(`^(?:${SPOKEN}|${MEANING_TO})`, 'i')

/** Nothing to do in any of these, so they aren't made into goals unless there's nothing else. */
const JUST_TALK =
	/^(?:i (?:just )?(?:don't|do not) know(?: where to (?:start|begin)| what to do(?: first)?)?|(?:i(?:'ve| have) )?no idea where to start|i (?:just )?never (?:seem to )?(?:get|got) (?:round|around) to (?:it|them|that|any of it)|(?:i keep )?(?:forgetting|putting it off)|i(?:'m| am) (?:so |really |just )?(?:behind|overwhelmed|tired|knackered|stuck|always tired)|it(?:'s| is) (?:all )?(?:too much|a lot)|where do i (?:even )?start|what else|that's (?:it|all|everything)|etc|and so on|i think|i guess|help|hi|hello|(?:(?:so|yeah|yep|right|ok|okay|ugh|argh|um+|well|oh|and|but|anyway|basically|like)[,\s]*)+)$/i

const STARTS_WITH_VERB = new RegExp(`^(?:${VERBS})\\b`, 'i')
export const startsWithVerb = (title: string) => STARTS_WITH_VERB.test(title)

const AGAIN =
	"(?:(?:i|we)(?:'ve|'m|'d|'ll| have| am| still| really| also| need| should| must| want| keep| haven't| never| don't| just| gotta| ought| had| could)\\b|(?:need|got|have|remember|want) to\\b|there(?:'s| is| are)\\b|(?:the|my|our) [\\w'’]+ (?:needs?|is|are|wants?|has|have)\\b|[\\w'’]+ (?:is|are|needs?) (?:a|an|all|so|really|too|still|new|being)\\b)"
const CONNECTED = '(?:and|but|so|plus|also|then|oh|maybe|anyway|basically)'
/** "…about the loan and the kids need new shoes and I still haven't…" */
const NEW_THOUGHT = new RegExp(`[,\\s]+(?:${CONNECTED}[,\\s]+)+(?=${AGAIN})`, 'i')
/** "…, oh and mum's birthday" is always something else. */
const OH_AND = /[,\s]+(?:and[,\s]+)?oh[,\s]+(?:yeah[,\s]+)?(?:and\s+)?/i
const NEW_THOUGHT_THERE = /\s+(?=there(?:'s|’s| is| are) (?:the|my|all|still)\b)/i
/** Splits on "and", "then" and commas only when an action follows, so "salt and pepper" stays. */
const NEW_ACTION = new RegExp(
	`[,\\s]+(?:${CONNECTED}[,\\s]+)+(?=(?:${VERBS})\\b)|\\s*,\\s*(?=(?:${VERBS})\\b)`,
	'i',
)
/** "and hoover it" means nothing once it's away from what "it" is. */
const NEEDS_WHAT_CAME_BEFORE = /^\S+\s+(?:\S+\s+)?(?:it|them|him|her)\b|\b(?:it|them|one|ones)$/i

/** "so I can talk to my niece" is a reason, not another thing to do. */
const IS_A_REASON =
	/^\s*[,\s]*so\s+(?:that\b|(?:i|we|he|she|they|you|it|(?:the|my|our) \w+) (?:can|could|don't|won't|doesn't|am|is|are)\b)/i

/** A full stop after one of these isn't the end of a sentence. */
const SENTENCE_END = /(?<!\b(?:mr|mrs|ms|dr|st|vs|e\.g|i\.e|approx))(?<=[.!?…])\s+(?=\S)/i

const MOST_WORDS_IN_A_FRAGMENT = 4

/** Splits at each place `where` matches, unless what follows belongs to what came before. */
function splitAt(text: string, where: RegExp, belongs: (next: string, joint: string) => boolean) {
	const parts: string[] = []
	const anywhere = new RegExp(where.source, 'gi')
	let start = 0
	for (const match of text.matchAll(anywhere)) {
		const next = text.slice(match.index + match[0].length)
		if (belongs(next, text.slice(match.index))) continue
		parts.push(text.slice(start, match.index))
		start = match.index + match[0].length
	}
	return [...parts, text.slice(start)]
}

/** "dentist, gas bill, mum's birthday": a list with no actions in it. */
function splitFragments(text: string): string[] {
	const parts = text.split(/\s*,\s*(?:and\s+)?/)
	const areFragments =
		parts.length > 2 || (parts.length === 2 && parts.every((part) => !/\s/.test(part.trim())))
	const isList =
		areFragments &&
		!startsWithVerb(cleanIdea(text)) &&
		parts.every((part) => part.trim().split(/\s+/).length <= MOST_WORDS_IN_A_FRAGMENT)
	return isList ? parts : [text]
}

/** "the washing and the dishes" are two things, unlike "salt and pepper". */
const splitPair = (text: string): string[] => {
	const [, one, other] = /^((?:the|my) [\w ]+?) and ((?:the|my) [\w ]+)$/i.exec(text) ?? []
	return one && other ? [one, other] : [text]
}

/** Breaks a brain dump into separate ideas. */
export function splitIdeas(text: string): string[] {
	const ideas = text
		.split(/\r?\n|;/)
		.map((line) => line.replace(/^\s*(?:[-*•·–]|\d+[.)])\s*/, '').trim())
		.flatMap((line) => line.split(SENTENCE_END))
		.flatMap((line) => line.split(OH_AND))
		.flatMap((line) => splitAt(line, NEW_THOUGHT, (_, joint) => IS_A_REASON.test(joint)))
		.flatMap((line) => line.split(NEW_THOUGHT_THERE))
		.flatMap((line) =>
			splitAt(line, NEW_ACTION, (next) => {
				const [nextAction = ''] = next.split(NEW_ACTION)
				return NEEDS_WHAT_CAME_BEFORE.test(nextAction)
			}),
		)
		.flatMap(splitFragments)
		.map(cleanIdea)
		.flatMap(splitPair)
		.map(startWithCapital)
		.filter((idea) => idea.length >= 2)
	const toDo = ideas.filter((idea) => !JUST_TALK.test(plainQuotes(idea)))
	return toDo.length ? toDo : ideas
}

const startWithCapital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)
const plainQuotes = (words: string) => words.replace(/’/g, "'")

/** "haven't done my tax return" is still to do. */
const NOT_DONE_YET =
	/^(?:i|we) (?:still |really )*(?:haven't|have not|never|didn't) (?:even |yet |actually )?(\w+)\s+/i
const TO_DO: Record<string, string> = {
	done: 'do',
	sent: 'send',
	paid: 'pay',
	bought: 'buy',
	got: 'get',
	written: 'write',
	rung: 'ring',
	told: 'tell',
	found: 'find',
	made: 'make',
	taken: 'take',
	put: 'put',
	read: 'read',
	spoken: 'speak',
	given: 'give',
	begun: 'start',
	started: 'start',
	replied: 'reply',
	tidied: 'tidy',
	applied: 'apply',
	cancelled: 'cancel',
	planned: 'plan',
}

/** "booked" → "book", "renewed" → "renew", "organised" → "organise". */
function toDo(past: string): string | null {
	const word = past.toLowerCase()
	if (TO_DO[word]) return TO_DO[word]
	return (
		[word.replace(/ed$/, ''), word.replace(/d$/, '')].find(
			(verb) => verb !== word && startsWithVerb(verb) && !/\s/.test(verb),
		) ?? null
	)
}

/** Takes off "I need to", trailing punctuation and so on, and starts with a capital. */
export function cleanIdea(idea: string): string {
	let words = idea.trim().replace(/\s+/g, ' ')
	for (let last = ''; last !== words; ) {
		last = words
		const before = BEFORE_THE_THING.exec(plainQuotes(words))?.[0] ?? ''
		// "Like" and "right" are sometimes all there is.
		if (before.length < words.length) words = words.slice(before.length)
		const undone = NOT_DONE_YET.exec(plainQuotes(words))
		const verb = undone && toDo(undone[1] ?? '')
		if (undone && verb) words = `${verb} ${words.slice(undone[0].length)}`
	}
	words = words
		.replace(/^i (?:was|were) /i, 'be ')
		.replace(/\s+for (?:ages|weeks|months|years)\b/i, '')
		.replace(/[\s.,!;:…]+$/, '')
	return startWithCapital(words)
}

/** Without what came next, these leave a name hanging: "Reply to Sam about". */
const LEFT_HANGING =
	/(?:\b(?:about|of|with|to|from|on|at|in|for|every|each|the|a|an|my|our|and|or|this|next|last|until|before|by|is|are|do|make)|^(?:plan|sort|sort out|book|do|get|make|organi[sz]e|see|check|change|move|cancel|for))$/i
/** After a day, one of these starts a new part. Anything else is a thing the day belongs to. */
const STARTS_A_NEW_PART =
	/^(?:at|about|to|for|with|from|and|or|but|so|because|if|when|before|after|by|in|on|around|then|please|latest|asap|as|otherwise|\()/i

/** "Finish the slides for tomorrow's meeting" has to be done by tomorrow. */
const FOR_THAT_DAY =
	/\b(?:for|before)\s+(today|tomorrow|tonight|(?:mon|tues|wednes|thurs|fri|satur|sun)day)['’]s\b/i

export interface Heard {
	title: string
	/** The day they said, if it's when this should be done by. */
	dueAt: Date | null
}

/**
 * Takes the day out of an idea, if that leaves a name that makes sense. "By summer" stays, as it
 * still says something months later. So does a day that's part of what it's about: "Reply to Sam
 * about the weekend" isn't due at the weekend.
 */
export function hearWhen(idea: string, now: Date): Heard {
	const due = findDue(idea, now)
	if (!due) {
		const [, day = ''] = FOR_THAT_DAY.exec(idea) ?? []
		return { title: idea, dueAt: findDue(`by ${day}`, now)?.dueAt ?? null }
	}
	const at = idea.indexOf(due.phrase)
	// "Mum's birthday is on the 14th" is about mum's birthday.
	const before = idea
		.slice(0, at)
		.trim()
		.replace(/\s+(?:is|are)$/i, '')
	const after = idea.slice(at + due.phrase.length).trim()
	const isADeadline = /^(?:by|before|until|due)\b/i.test(due.phrase)
	if (due.isLasting) {
		// "Before my wedding in September" has to be ready as September starts.
		const sooner =
			/^in\b/i.test(due.phrase) && /\bbefore\b/i.test(before)
				? findDue(due.phrase.replace(/^in\b/i, 'before'), now)
				: null
		return { title: idea, dueAt: (sooner ?? due).dueAt }
	}
	if (/\b(?:every|each)$/i.test(before)) return { title: idea, dueAt: due.dueAt }
	const isWhatItsAbout =
		!isADeadline &&
		(/\babout\b/i.test(before) || (before !== '' && after !== '' && !STARTS_A_NEW_PART.test(after)))
	const when = due.partOfDay ? ` ${PART_OF_DAY[due.partOfDay]}` : ''
	const title = cleanIdea(`${before}${when} ${after}`)
	if (isWhatItsAbout || title.length < 2 || LEFT_HANGING.test(cleanIdea(before || after)))
		return { title: idea, dueAt: null }
	return { title, dueAt: due.dueAt }
}

const PART_OF_DAY: Record<string, string> = {
	morning: 'in the morning',
	lunchtime: 'at lunchtime',
	afternoon: 'in the afternoon',
	evening: 'in the evening',
	night: 'in the evening',
}

const BECAUSE = /[,\s]+(?:because|cos|as it means)\s+(.+)$/i
const SO_THAT =
	/[,\s]+(so (?:that\b|(?:i|we|he|she|they|you|it|(?:the|my|our) \w+) (?:can|could|don['’]t|won['’]t|doesn['’]t)\b).+)$/i

/** Why it matters, if they said. */
export function hearWhy(idea: string): string | null {
	const why = (BECAUSE.exec(idea) ?? SO_THAT.exec(idea))?.[1]
	return why ? startWithCapital(why.replace(/\bi\b/g, 'I').replace(/^so that\s+/i, 'So ')) : null
}

const MINUTES_IN_WORDS: Record<string, number> = {
	two: 2,
	five: 5,
	ten: 10,
	fifteen: 15,
	twenty: 20,
	thirty: 30,
}
const LENGTH = new RegExp(
	`(?<!\\b(?:in|within) )\\b(?:(\\d{1,3}|${Object.keys(MINUTES_IN_WORDS).join('|')})[- ]?(min|minute|hour|hr)s?|(half an hour|an hour))\\b(?! (?:late|early|ago|away|before|after))`,
	'i',
)
const MOST_MINUTES = 600

/** How long they said it takes: "go for a 20 minute walk". */
export function hearMinutes(idea: string): number | null {
	const [, count, unit, words] = LENGTH.exec(idea) ?? []
	if (words) return /half/i.test(words) ? 30 : 60
	if (!count) return null
	const howMany = MINUTES_IN_WORDS[count.toLowerCase()] ?? Number(count)
	const minutes = howMany * (unit?.toLowerCase().startsWith('h') ? 60 : 1)
	return minutes >= 1 && minutes <= MOST_MINUTES ? minutes : null
}
