import { plainly } from './taskHelp'
import { isPartingWithTheirs, isTidyingTheirs, PARENT, PARTING } from './theirThings'
import { inSmallLetters } from './writeOut'

/**
 * Everyday words for what can be one of the hardest things there is (ADR 14): "sign the papers",
 * "pack a bag", "tell my wife". Nudge can't tell which it is, so none of it counts as everyday
 * unless something else in it says that it's light. Being plain about a school form costs nothing.
 */

const CHILD =
	'kids?|children|child|boys|girls|sons?|daughters?|grandkids|grandchildren|grandson|granddaughter|twins|baby|toddler'
/** Somewhere to be with a bag that isn't a way out. */
const AN_OUTING =
	'gym|school|nursery|work|college|football|swimming|pool|beach|park|picnic|holiday|trip|weekend|weekend away|camping|festival|pe|yoga|tennis'

const COULD_BE_HEAVY = [
	// Divorce, a tenancy, consent to an operation
	/\bsign (?!(?:up|in|out|off|language)\b)(?!.*\b(?:cards?|school|trip|slip|petition|timesheet)\b)/,
	/\b(?:papers|documents?|contracts?)\b/,
	// Handing children over, and anything else that's between two parents
	new RegExp(`\\b(?:${CHILD})\\b.*\\b(?:${PARENT})\\b|\\b(?:his|her|their) (?:${PARENT})\\b`),
	// Leaving. "Pack my bag" is for tomorrow, and "pack my bags" may not be.
	new RegExp(
		`\\bpack (?:up )?(?:(?:an?|some|another) (?:[a-z]+ )?(?:bags?|suitcase|case|rucksack|backpack)|(?:(?:my|our|some|a few|all my|the) )?(?:bags|things|stuff|clothes))\\b(?!.* for (?:[a-z]+ )?(?:${AN_OUTING})\\b)`,
	),
	// Recovery, a hearing, being told off or let go
	/(?<!\b(?:team|staff|sales|zoom) )\bmeetings?\b(?! rooms?\b)/,
	// What there is to say is the hard part, and it's the part that isn't said
	/^(?:tell|talk (?:to|with)|speak (?:to|with)|have an? (?:\w+ )?(?:word|chat|talk) with|break it to|come out to)\b/,
	/^(?:ask|remind) (?:(?:the|my|our|his|her|their) )?[\p{L}'-]+$/u,
	// Some days this is the whole of it
	/^get (?:up|out of bed)\b/,
	// Being pregnant, or ill
	/(?<!\b(?:driving|theory|maths|spelling|english|science|french|spanish|music|smoke alarm) )\btests?\b/,
	// A baby or a wedding that isn't to be
	new RegExp(
		`^(?:cancel|put away|${PARTING}) .*\\b(?:baby|babies|cot|cots|crib|pram|buggy|moses basket|maternity|nursery|wedding|engagement|honeymoon|ring)\\b`,
	),
	// A pet that isn't there any more. Litter wants emptying while it is.
	/^(?:empty|donate|give away|sell|return|get rid of|bin|take back|send back)\b(?!.*\b(?:litter|tray)\b).*\b(?:dog|cat|puppy|kitten|rabbit|hamster|guinea pig|cage|hutch|coop|tank|collar|lead)(?:'?s)?\b/,
]

export const couldBeHeavy = (words: string) => {
	const plain = inSmallLetters(plainly(words))
	return (
		isPartingWithTheirs(plain) ||
		isTidyingTheirs(plain) ||
		COULD_BE_HEAVY.some((each) => each.test(plain))
	)
}
