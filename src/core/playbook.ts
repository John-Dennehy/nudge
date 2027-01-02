import type { Whole } from './phrases'
import type { GoalKind } from './types'

/**
 * What a playbook is: for one sort of bigger thing, the sign that it's there and the small steps
 * towards it. The long-term goals are in longTermGoals.ts and the bigger jobs in biggerJobs.ts. All of
 * their text is shown to people, so it follows the plain-English rule.
 */

export interface Step {
	title: string
	minutes: number
	/** What you'd see when it's finished. */
	doneWhen: string
	/** It makes sense by itself on a note, without the bigger thing's name above it. */
	standsAlone?: true
}

export interface Playbook {
	kind: Exclude<GoalKind, 'task'>
	/**
	 * The whole phrases it's for, as in taskHelp.ts. Never one word of them: "Write off the car" has
	 * nothing to do with writing, and a silly first step is worse than a plain one.
	 */
	fits: Whole
	/** What you'd see once the whole thing is there. */
	sign: string | ((title: string) => string)
	/** In the order that makes sense. */
	steps: (title: string) => Step[]
	/** What keeps it moving once those are done. Without any, the last step may well finish it. */
	again?: (title: string) => Step[]
}

export const step = (title: string, minutes: number, doneWhen: string): Step => ({
	title,
	minutes,
	doneWhen,
})
export const alone = (title: string, minutes: number, doneWhen: string): Step => ({
	...step(title, minutes, doneWhen),
	standsAlone: true,
})

/** When, why and how well never change what the first step is. */
const AND_WHY =
	'(?: (?:again|properly|regularly|soon|asap|at last|finally|for good|this (?:week|weekend|month|year|spring|summer|autumn|winter)))?(?:,? (?:for|from|at|in|on|by|before|after|until|so|because|as|since|while|this|next) [^;]{1,90})?'
const inAnyCase = (phrases: string): Whole => ({ phrases, after: AND_WHY })
/** How someone says what they want to get to. */
export const toGetTo = inAnyCase
/** How someone says what there is to do. */
export const toDo = inAnyCase

/**
 * Theirs, or the household's. Never somebody else's: "sort out Dad's wardrobe" could be the hardest
 * job there is, and isn't for filling bags with a song on.
 */
export const OURS = '(?:(?:the|my|our|this|that) )?'
const SOMEONES =
	"(?:mum|mam|mom|dad|nan|nana|gran|granny|grandma|grandad|grandpa|husband|wife|partner|ex|baby|babies|brother|sister|son|daughter)'?s?"
/** What sort it is: "old", "spare", "big kitchen". */
export const SORT_OF = `(?:(?!(?:${SOMEONES}|and|or|of|to|for|with|from|in|on|off|up|out|at|by|not|his|her|their)\\b)[\\p{L}\\d-]+ ){0,3}`
/** Ways to say that something wants doing, without saying what. */
export const SORT =
	'(?:sort(?: out)?|do|tidy(?: up)?|clear(?: up| out)?|clean(?: up)?|organi[sz]e|deal with|finish|start|tackle|blitz)'

const TAKES_A_THING = /^(?:sort out|sort|do|finish|start|clean|tidy|organi[sz]e|fix|write|plan)\s+/i
const POINTS_AT_A_THING = /^(?:my|our|the|this|that|these|those|his|her|their)$/i
/** Any of these after the first word means there is more to it than the name of one thing. */
const MORE_THAN_A_THING =
	/^(?:my|our|the|this|that|these|those|his|her|their|your|a|an|i|me|you|he|she|we|they|it|him|them|us|and|or|but|so|to|of|at|in|on|by|for|from|with|about|into|before|after|until|while|if|whether|because|which|who|what|when|where|how|up|out|off|down|away|over|back|again|soon|now|later|properly|together|online|first|asap|is|are|was|has|have)$/i
const MOST_WORDS = 5

/**
 * The thing a goal is about, if its own words are sure to read well inside a suggestion: "Sort out
 * my taxes" is about "my taxes". Null for anything else, such as "Ask the neighbours whether they
 * want it", so that a suggestion says "it" rather than something clumsy or cut off.
 */
function thingIn(title: string): string | null {
	const verb = TAKES_A_THING.exec(title)?.[0]
	if (!verb) return null
	const thing = title.slice(verb.length).trim()
	const [first = '', ...rest] = thing.split(/\s+/)
	// One word by itself can only be a thing after "sort out": "Finish reading" isn't.
	if (!rest.length)
		return /^sort out\s/i.test(verb) && !MORE_THAN_A_THING.test(first) ? thing : null
	const isOneThing =
		POINTS_AT_A_THING.test(first) &&
		rest.length < MOST_WORDS &&
		!/[,;:.!?()]/.test(thing) &&
		!rest.some((word) => MORE_THAN_A_THING.test(word))
	return isOneThing ? thing.charAt(0).toLowerCase() + thing.slice(1) : null
}

/** A step with the goal's own thing in it, which then stands alone, or worded without one. */
export function about(
	title: string,
	minutes: number,
	doneWhen: string,
	withThing: (thing: string) => string,
	without: string,
): Step {
	const thing = thingIn(title)
	return thing ? alone(withThing(thing), minutes, doneWhen) : step(without, minutes, doneWhen)
}
