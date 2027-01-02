import { FIRST_NAMES } from './firstNames'
import { inSmallLetters } from './writeOut'

/**
 * Handling what belongs to someone else, or a baby's, a wedding's or a pet's things. It could be a
 * teenager's old toys, or everything that's left of someone, and Nudge can't tell which: "Take out
 * one thing you don't need" is a dreadful thing to say about Dad's wardrobe. So being light has to
 * be earned here (ADR 14). Whatever the verb, Nudge isn't sure and has no cheerful way in, unless
 * something in it is clearly everyday. That way a verb nobody thought of is never the one that hurts.
 *
 * Every pattern is small and looks for one thing, so that even very long words are read at once.
 */

export const PARENT =
	'mum|mam|mom|mummy|dad|daddy|parents?|partner|wife|husband|girlfriend|boyfriend|ex'

/** Sorting, tidying or parting with something, in one go: "give away the cot". */
const SORTING =
	/^(?:sort|clear|empty|(?:un)?pack|box|bag|go through|get rid of|give (?:away|back|up)|donate|sell|bin|recycle|throw|chuck|dump|scrap|burn|shred|delete|return|(?:take|send|hand|put) (?:away|back|down|out)|drop|pass on|part with|let go of|re-?home|strip|declutter|clean|tidy|cancel|close|stop)\b/
/** The same in two halves, with what it's done to in between: "put the cot away". */
const HALF = /^(?:put|take|give|send|hand|pass|get|bring|move)\b/
const OTHER_HALF =
	/\b(?:away|back|down|on|out|(?:to|at|in) (?:the |a )?(?:[a-z]+ )?(?:charity|tip|dump|skip|bin|recycling|loft|attic|shelter|new home))\b/
export const isSorting = (plain: string) =>
	SORTING.test(plain) || (HALF.test(plain) && OTHER_HALF.test(plain))

/**
 * Most people leave the apostrophe out on a phone: "dads room", "jims shed". With a thing after it,
 * it's his. Without one there's only more than one of them: "take the dogs to the vet".
 */
const WHOSE_IT_COULD_BE = new Set(
	`${PARENT}|nan|nana|nanna|nanny|nans|gran|granny|grandma|grandad|granddad|grandpa|son|daughter|brother|sister|uncle|aunt|auntie|aunty|niece|nephew|cousin|mother|father|stepdad|stepmum|friend|mate|flatmate|housemate|neighbour|lodger|boss|landlord|baby|toddler|dog|cat|puppy|kitten|rabbit|hamster|horse|pony`.split(
		'|',
	),
)
const withApostrophes = (plain: string) =>
	plain.replace(WITHOUT_ONE, (said, name: string) =>
		WHOSE_IT_COULD_BE.has(name) || FIRST_NAMES.has(name) ? `${name}'s` : said,
	)

/** What follows isn't a thing that's theirs: "take her to school", "get the baby dressed". */
const NOT_A_THING =
	'(?!(?:to|at|from|off|up|back|out|over|round|around|about|and|or|when|if|for|in|into|on|with|by|before|after|is|are|home|a|an|the|some|any|more|this|that|it|now|today|tonight|tomorrow|again|later|first|ready|fed|\\S{4,}ed)(?!\\S))\\S'

/** "Mums coming round" and "the dogs need a walk" aren't about a thing of theirs. */
const NOT_A_THING_EITHER =
	'(?:needs?|wants?|has|have|had|says|said|gets?|gone|not|ill|poorly|can|will|coming|going|staying|visiting|asking|waiting|arriving)'
const WITHOUT_ONE = new RegExp(
	`(?<!\\S)([a-z]{2,})s(?= (?!${NOT_A_THING_EITHER}(?!\\S))${NOT_A_THING})`,
	'g',
)

/** "It's" and "today's" aren't anybody's. Nor is what's for living children, such as "the kids' tea". */
const NOBODY =
	"(?:it|that|what|who|where|there|here|how|when|let|he|she|one|today|tonight|tomorrow|yesterday|day|week|month|year|(?:mon|tues|wednes|thurs|fri|satur|sun)day|doctor|dentist|vet|optician|chemist|hairdresser|barber|new year|men|women)'s"
const CHILDREN =
	"(?:kids|children|child|boys|girls|twins|toddler|grandkids|grandchildren)(?:'s|'|(?<=s)|s)"
const SOMEONES = new RegExp(
	`(?<!\\S)(?:his|her|their|(?!(?:${NOBODY}|${CHILDREN}) )\\S+(?:'s|s')) ${NOT_A_THING}`,
)
const THE_CHILDRENS = new RegExp(`\\b${CHILDREN} ${NOT_A_THING}`)

const A_BABYS = new RegExp(
	`\\bbab(?:y|ies)(?:'s|')? ${NOT_A_THING}|\\b(?:cots?|cribs?|prams?|buggy|buggies|pushchairs?|moses basket|maternity|bassinet|high ?chair|car seat)\\b|\\bscan (?:photos?|pictures?)\\b`,
)
/** The room. Somewhere to take a child is "to nursery". */
const NURSERY =
	/(?<!\b(?:to|at|from|for) (?:the )?)\bnursery\b(?! (?:run|fees|bag|school|form|place|teacher))/
const A_WEDDINGS =
	/\b(?:wedding|engagement|honeymoon|bridal|bridesmaids?)\b|\b(?:the|my|a|diamond) ring(?! (?:road|binder))\b/
const PET =
	'(?:dog|cat|pupp(?:y|ie)|kitten|rabbit|hamster|guinea pig|gerbil|ferret|budgie|parrot|tortoise|horse|pony|goldfish|pet)'
const A_PETS = new RegExp(
	`\\b${PET}(?:s|'s|s')? ${NOT_A_THING}|\\b(?:cage|hutch|coop|kennel|stable|(?:fish ?|the )tank|collar|(?:the|his|her|dog) lead)\\b`,
)
/** Photos and messages are what's left of someone as well, or of two people who aren't together now. */
const OF_US =
	/\b(?:our|us) (?:\S+ )?(?:photos?|pictures?|pics|videos?|messages|texts|chats?)\b|\b(?:photos?|pictures?|pics|videos?|messages|texts|chats?|emails) (?:of|from|with) (?:us|him|her|them|me and|my)\b/
/** To feed or walk is everyday. To sell or give back isn't. */
const A_PET_OR_BABY = new RegExp(`\\b(?:${PET}s?|baby)\\b`)

const isSomeonesThing = (plain: string) =>
	[SOMEONES, A_BABYS, NURSERY, A_WEDDINGS, A_PETS].some((each) => each.test(plain))

/** Clearly everyday, whatever's being done. Old birthday cards are for keeping, or for parting with. */
const EVERYDAY =
	/\b(?:school|uniform|homework|pe kit|birthday(?! cards?\b)|party|christmas|xmas|halloween|costume|lunch(?:es|box)?|litter|poo|mess|nappy bin)\b/
/** Everyday too, so long as it isn't being sorted or cancelled. */
const EVERYDAY_TO_DO =
	/\b(?:breakfast|dinner|tea|shopping|bins|prescriptions?|appointments?|haircut|hair|teeth|nails|nappy|nappies|bottles?|photos? taken)\b/
/** What nobody does to something they're parting with. Small on purpose: a verb has to earn it. */
const LIGHT =
	/^(?:buy|order|wrap|feed|walk|bath|brush|groom|book|cook|bake|plan|organi[sz]e|choose|pick (?!up)|visit|see|meet|go (?!through)|pop|attend|call|phone|ring|facetime|text|message|email|whatsapp|write|reply|rsvp|ask|tell|invite|thank|remind|help|let (?!go)|find|look for|where|i(?:'ve)? lost|lost|i can'?t find|can'?t find)\b/
/** It gets dirty at every meal, and nobody gives one away by wiping it. */
const A_QUICK_WIPE = /^(?:wipe|clean|scrub)\b.* (?:high ?chair|car seat)$/
/** Something on its way to them, rather than something of theirs. */
const TO_SEND =
	/^(?:post|send|sign|print) (?!.*\bback\b).*\b(?:cards?|letters?|forms?|invitations?|invites?)$/
/** Getting yourself ready for somebody's big day. */
const FOR_THE_DAY = /\bfor (?:.* )?(?:wedding|engagement party)$/

/** What's said at a funeral, and the day someone died. A couple's anniversary is theirs to enjoy. */
const SERVICE = /\b(?:for|to|at|(?:his|her|their|\S+'s)) (?:(?:the|his|her|their|\S+'s) )?service\b/
const OF_A_MACHINE =
	/\b(?:car|van|bike|motorbike|boiler|mot|garage|lift|washing machine|customer|room|church|sunday)\b/
const ANNIVERSARY = /(?:\b(?:his|her)|'s) (?:\S+ )?anniversary\b/
const A_COUPLES = / and \S+'s (?:\S+ )?anniversary\b/

/** Nearly everything has none of these, and then there's no need to get the rest ready (ADR 14). */
const COULD_BE = new RegExp(
	`'|\\b(?:his|her|their|bab|kids|child|boys|girls|twins|toddler|grand|cot|crib|pram|bugg|pushchair|moses|maternity|bassinet|high|car seat|scan|nursery|wedding|engagement|honeymoon|brid|ring|${PET}|cage|hutch|coop|kennel|stable|tank|collar|lead|service|our|photo|picture|pics|video|messages|texts|chat|emails)`,
)

/**
 * Whether it's something to go gently with, whatever it turns out to be. `words` are only what there
 * is to do, without when.
 */
export function needsCare(words: string): boolean {
	const plain = withApostrophes(inSmallLetters(words))
	if (!COULD_BE.test(plain)) return false
	if (ANNIVERSARY.test(plain)) return !A_COUPLES.test(plain)
	if (SERVICE.test(plain) && !OF_A_MACHINE.test(plain)) return true
	if (EVERYDAY.test(plain)) return false
	if (LIGHT.test(plain)) return false
	const isSorted = isSorting(plain)
	if (isSorted && OF_US.test(plain)) return true
	if (isSorted && (THE_CHILDRENS.test(plain) || A_PET_OR_BABY.test(plain))) return true
	if (!isSomeonesThing(plain) || TO_SEND.test(plain) || A_QUICK_WIPE.test(plain)) return false
	return isSorted || !(EVERYDAY_TO_DO.test(plain) || FOR_THE_DAY.test(plain))
}
