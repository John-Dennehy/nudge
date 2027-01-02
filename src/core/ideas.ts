import { ANY_ACTION, actionFrom, startsWithVerb } from './actions'
import { findDue, looksLikeADay } from './dates'
import { couldBeIn } from './writeOut'

/**
 * Hears the separate things in a brain dump, typed or spoken: lists, sentences, and rambles held
 * together by "and then I still haven't". Everything said stays in what comes out, apart from
 * words with nothing to do in them.
 */

const either = (...phrases: string[]) => `(?:${phrases.join('|')})`

/** Said on the way to the thing itself: "ugh, well, I really need to". */
const FILLER = either(
	'oh|and|also|plus|then|so|but|like|well|right|ok|okay|yeah',
	'ugh|argh|um+|uh+|er+m*|hm+',
	'basically|anyway|maybe|perhaps|probably|honestly|really|still|finally|actually|just',
)
const SOFTLY = '(?:(?:really|still|just|also|probably|definitely|so) )*'

/** Ways of saying there's something to do, each with an example. They come off the front of a name. */
const MEANING_TO = either(
	// "I really need to", "I should probably", "I've been meaning to", "I keep forgetting to"
	`i(?:'ve| have)? ${SOFTLY}(?:need|have|ought|want|must|should|gotta|got|had better|would like|would love|hope|wish|plan|keep meaning|keep forgetting|been meaning|been wanting)(?: to)?`,
	// "I'm supposed to"
	`i(?:'m| am) ${SOFTLY}(?:meant|supposed|trying|hoping|going) to`,
	// "I'd love to", "I'd really like to"
	`i(?:'d| would) ${SOFTLY}(?:like|love) to`,
	// "I've still got to"
	`i(?:'ve| have) ${SOFTLY}got to`,
	// "need to", "must"
	'(?:need|want|have|got|ought|trying|hoping) to|gotta|must|should',
	// "I mustn't forget to", "don't let me forget", "remember to"
	"(?:i )?(?:mustn't|must not|can't|cannot|don't|do not|better not) (?:let me )?forget(?: to| about)?",
	'remember to|(?:i )?(?:keep )?(?:forgetting|meaning) to',
	// "please remind me to", "can you remind me about"
	'(?:(?:please|can you|could you|nudge) )*remind me(?: to| about| that)?(?: please)?',
	// "I've been thinking about"
	"(?:i(?:'ve| have) )?been (?:thinking|meaning) (?:(?:that )?i (?:really )?(?:need|should|ought|want)(?: to)?|to|about)",
	// "I think I should", "I guess"
	'(?:i think |i guess )(?:i (?:really |probably )?(?:need|should|ought|want|have)(?: to)?)?|i think|i guess',
	// "we need to"
	`we(?:'ve| have)? ${SOFTLY}(?:need|have|got|ought|should|must)(?: to)?`,
	// "there's still"
	"there(?:'s| is| are)(?: also| still)?",
)
const BEFORE_THE_THING = new RegExp(`^(?:${FILLER}[,\\s]+|${MEANING_TO}\\s+)`, 'i')

/** "I still haven't booked", "never got round to booking": what comes next is still to do. */
const NOT_DONE_YET = new RegExp(
	`^(?:(?:i|we) )?(?:still |really )*${either(
		"haven't|have not|hasn't|never|didn't",
	)} (?:even |yet |actually )?(?:(?:got|gotten|get|been) (?:round|around) to )?(\\w+)\\s+`,
	'i',
)

/** Nothing to do in any of these, so they aren't made into goals unless there's nothing else. */
const JUST_TALK = new RegExp(
	`^${either(
		// "I don't know where to start"
		"i (?:just )?(?:don't|do not) know(?: where to (?:start|begin)| what to do(?: first)?| when| how)?",
		"(?:i(?:'ve| have) )?no idea where to start|where do i (?:even )?start",
		// "I never get round to it"
		'i (?:just )?never (?:seem to )?(?:get|got) (?:round|around) to (?:it|them|that|any of it)',
		'(?:i keep )?(?:forgetting|putting it off)',
		// "I'm so behind", "it's all too much", "today has been a lot"
		"i(?:'m| am) (?:so |really |just )?(?:behind|overwhelmed|tired|knackered|stuck|always tired)",
		"(?:it(?:'s| is)|(?:today|this week|work|everything)(?:'s| is| has been| was)) (?:all |just |been )*(?:too much|a lot|mad|manic)",
		// "what else", "that's it"
		"what else|that's (?:it|all|everything)|etc|and so on|i think|i guess|help|hi|hello",
		// "ok, right, so"
		'(?:(?:so|yeah|yep|right|ok|okay|ugh|argh|um+|well|oh|and|but|anyway|basically|like)[,\\s]*)+',
	)}$`,
	'i',
)

/** "and then", "but honestly" */
const JOINED_BY =
	'[,\\s]+(?:(?:and|but|so|plus|also|then|oh|maybe|anyway|basically)[,\\s]+)+(?:(?:honestly|actually|really|probably)[,\\s]+)*'

/** How a fresh thought about what someone has to do begins: "I should", "I'd love to". */
const SOMEONE_HAS_TO = either(
	"(?:i|we)(?:'ve|'m|'d|'ll| have| am| still| really| also| need| should| must| want| keep| haven't| never| don't| just| gotta| ought| had| could)\\b",
	// "Jess wants me to"
	"(?:my |our |the )?[\\w']+ (?:wants|needs|asked|told|keeps asking|expects) (?:me|us) to\\b",
)
/** How a fresh thought about something else begins. */
const SOMETHING_NEEDS = either(
	// "remember to"
	'(?:need|got|have|remember|want) to\\b',
	"there(?:'s| is| are)\\b",
	// "the kids need", "the car is"
	"(?:the|my|our) [\\w']+ (?:needs?|is|are|wants?|has|have)\\b",
	// "Leo needs new"
	"[\\w']+ (?:is|are|needs?) (?:a|an|all|so|really|too|still|new|being)\\b",
)
/** A comma by itself is enough before one of these: "…a lot, I need to eat, the cat needs worming". */
const AFTER_A_COMMA = either(
	`i(?:'ve| have)? ${SOFTLY}(?:need|should|must|want|ought|gotta|got to|have to|haven't|keep)\\b`,
	"i(?:'d| would) (?:really )?(?:like|love) to\\b",
	`we(?:'ve)? ${SOFTLY}(?:need|should|must|have to|got to)\\b`,
	"(?:the|my|our|[\\w']+'s) [\\w']+ needs?\\b",
)
/** "…about the loan and the kids need new shoes and I still haven't…" */
const NEW_THOUGHT = new RegExp(
	`${JOINED_BY}(?=${either(SOMEONE_HAS_TO, SOMETHING_NEEDS)})|\\s*,\\s*(?=${AFTER_A_COMMA})`,
	'i',
)
/** "When I get paid, I need to…" and "if it's dry, we should…" are one thought. */
const ONLY_HALF_A_THOUGHT =
	/^(?:\W*(?:and|but|so|then) )*(?:if|when|once|before|after|since|because|as|while|until|unless|whenever|now|by|on|in|at)\b[^,]*$/i
/** "…, oh and mum's birthday" is always something else. */
const OH_AND = /[,\s]+(?:and[,\s]+)?oh[,\s]+(?:yeah[,\s]+)?(?:and\s+)?/i
/** "…the car there's all the washing" */
const NEW_THOUGHT_THERE = /\s+(?=there(?:'s| is| are) (?:the|my|all|still)\b)/i
/** Splits on "and", "then" and commas only when an action follows, so "salt and pepper" stays. */
const NEW_ACTION = new RegExp(`${JOINED_BY}(?=${ANY_ACTION}\\b)|\\s*,\\s*(?=${ANY_ACTION}\\b)`, 'i')
/** "and hoover it" means nothing once it's away from what "it" is. */
const NEEDS_WHAT_CAME_BEFORE = /^\S+\s+(?:\S+\s+)?(?:it|them|him|her)\b|\b(?:it|them|one|ones)$/i

/** "so I can talk to my niece" is a reason, not another thing to do. */
const IS_A_REASON =
	/^\s*[,\s]*so\s+(?:that\b|(?:i|we|he|she|they|you|it|(?:the|my|our) \w+) (?:can|could|don't|won't|doesn't|am|is|are)\b)/i

/** A full stop after one of these isn't the end of a sentence. */
const SENTENCE_END = /(?<!\b(?:mr|mrs|ms|dr|st|vs|e\.g|i\.e|approx))(?<=[.!?…])\s+(?=\S)/i

const MOST_WORDS_IN_A_FRAGMENT = 4

/** Splits at each place `where` matches, unless what follows belongs to what came before. */
function splitAt(
	text: string,
	where: RegExp,
	belongs: (next: string, joint: string, before: string) => boolean = () => false,
) {
	if (!couldBeIn(plainQuotes(text))(where.source)) return [text]
	const parts: string[] = []
	const anywhere = new RegExp(where.source, 'gi')
	let start = 0
	// A curly apostrophe takes up the same room as a straight one, so the places still match.
	for (const match of plainQuotes(text).matchAll(anywhere)) {
		const next = text.slice(match.index + match[0].length)
		if (belongs(next, text.slice(match.index), text.slice(start, match.index))) continue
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

/** Each sentence of a brain dump, with the separate thoughts in it, in the person's own words. */
export const thoughtsIn = (text: string): { sentence: string; thoughts: string[] }[] =>
	text
		.split(/\r?\n|;/)
		.map((line) => line.replace(/^\s*(?:[-*•·–]|\d+[.)](?!\d))\s*/, '').trim())
		.flatMap((line) => line.split(SENTENCE_END))
		.filter((sentence) => /\S/.test(sentence))
		.map((sentence) => ({
			sentence,
			thoughts: splitAt(sentence, OH_AND)
				.flatMap((part) =>
					splitAt(
						part,
						NEW_THOUGHT,
						(_, joint, before) =>
							IS_A_REASON.test(plainQuotes(joint)) ||
							(/^\s*,\s*\S/.test(joint) && ONLY_HALF_A_THOUGHT.test(before)),
					),
				)
				.flatMap((part) => splitAt(part, NEW_THOUGHT_THERE))
				.flatMap((part) =>
					splitAt(part, NEW_ACTION, (next) => {
						const [nextAction = ''] = next.split(NEW_ACTION)
						return NEEDS_WHAT_CAME_BEFORE.test(nextAction)
					}),
				)
				.flatMap(splitFragments)
				.filter((thought) => /\S/.test(thought)),
		}))

/** "9.30am dentist" is "Dentist at 9.30am", so that its name starts with what it is. */
const timeLast = (idea: string) =>
	idea.replace(
		/^(\d{1,2}(?:[.:]\d\d)? ?[ap]m) (?!(?:to|till|until|or|and|is|for|on|at)\b|.*\b(?:because|cos|so)\b)([a-z’']+(?: [a-z’']+){0,4})$/i,
		'$2 at $1',
	)

/** Breaks a brain dump into separate ideas, each with the words it came from. */
export function ideasIn(text: string): { idea: string; from: string }[] {
	const ideas = thoughtsIn(text)
		.flatMap(({ thoughts }) => thoughts)
		.flatMap((from) =>
			splitPair(timeLast(cleanIdea(from))).map((idea) => ({
				idea: startWithCapital(idea),
				from,
			})),
		)
		.filter(({ idea }) => idea.length >= 2)
	const toDo = ideas.filter(({ idea }) => !JUST_TALK.test(plainQuotes(idea)))
	return toDo.length ? toDo : ideas
}

export const splitIdeas = (text: string): string[] => ideasIn(text).map(({ idea }) => idea)

const startWithCapital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)
const plainQuotes = (words: string) => words.replace(/’/g, "'")

/** Takes off "I need to", trailing punctuation and so on, and starts with a capital. */
export function cleanIdea(idea: string): string {
	let words = idea.trim().replace(/\s+/g, ' ')
	for (let last = ''; last !== words; ) {
		last = words
		const before = BEFORE_THE_THING.exec(plainQuotes(words))?.[0] ?? ''
		// "Like" and "right" are sometimes all there is.
		if (before.length < words.length) words = words.slice(before.length)
		const undone = NOT_DONE_YET.exec(plainQuotes(words))
		const verb = undone && actionFrom(undone[1] ?? '')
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
	/^(?:at|about|to|for|with|from|and|or|but|so|because|if|when|before|after|by|in|on|around|then|please|latest|asap|as|otherwise|which|though|although|even|it's|i'm|i've|\()/i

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
		// "Apply for that job, closing date 3rd Feb"
		.replace(/,?\s+(?:the )?(?:closing date|deadline)$/i, '')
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
		(/\babout\b/i.test(before) ||
			(before !== '' && after !== '' && !STARTS_A_NEW_PART.test(plainQuotes(after))))
	const when = due.partOfDay ? ` ${PART_OF_DAY[due.partOfDay]}` : ''
	const title = cleanIdea(`${before}${when} ${after}`)
	if (isWhatItsAbout || title.length < 2 || LEFT_HANGING.test(cleanIdea(before || after)))
		return { title: idea, dueAt: null }
	return { title, dueAt: due.dueAt }
}

/** The day something happens, when it's in the middle of its name: "Take Leo on Saturday swimming". */
export function dayInName(title: string, now: Date): Date | null {
	const due = /\b(?:about|if|whether)\b/i.test(title) ? null : findDue(title, now)
	return due && /^on\b/i.test(due.phrase) ? due.dueAt : null
}

/**
 * Whether someone gave a day that Nudge couldn't make sense of, such as "by 31 Feb". It's still in
 * the name.
 */
export const hasUnreadDay = (title: string, now: Date) =>
	looksLikeADay(title) && !findDue(title, now)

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
