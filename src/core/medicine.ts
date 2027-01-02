import { MEDICINES } from './medicineNames'
import { isAllOrdinary } from './ordinary'
import { inPlainLetters, mending } from './plainLetters'
import { plainly } from './taskHelp'
import { inSmallLetters } from './writeOut'

/**
 * Everyday words that are also something to take, or a health check (ADR 14): "take my tablet",
 * "order my iron", "check my sugar". Nudge can't tell which is meant, so none of it counts as
 * everyday unless it's said in a way that only fits the everyday meaning.
 */
const COULD_BE_MEDICINE = [
	/\btablets?\b/,
	/\birons?\b/,
	// For a baby, or for someone who can't eat
	/\bformula\b/,
	/\bmy sugars?\b/,
	// For testing blood
	/\b(?:check|take|get|order|find|do|change) my meter\b/,
	// For a stoma
	/\b(?:order|change|collect) (?:my|some|more) bags?\b/,
]

/** Said of a machine, and never of anything to take. */
const ONLY_A_MACHINE =
	/\b(?:charge(?: up)?|update|install|back up|set up|fix|mend|repair|descale|clean|sell) (?:(?:the|my|our|his|her|a|an|old|new) )*(?:tablet|iron)\b(?! tablets?\b)/g
const FOR_A_DISHWASHER = /\bdishwasher tablets?\b/g
/** "Iron the shirts". In "milk and iron" it isn't something to do. */
const TO_IRON = /(?:^|\b(?:to|and|then) )iron (?=\p{L})/gu

export const couldBeMedicine = (words: string) => {
	const rest = [ONLY_A_MACHINE, FOR_A_DISHWASHER, TO_IRON].reduce(
		(left, ordinary) => left.replace(ordinary, ' '),
		inSmallLetters(plainly(words)),
	)
	return COULD_BE_MEDICINE.some((each) => each.test(rest))
}

const LESS_OR_MORE =
	/^(?:stop|quit|give up|give|(?:come|coming|get|getting|go|going|be|stay) off|go cold turkey (?:on|off|with)|we[ae]n(?: my ?self)? off|taper(?: off)?|cut (?:down|back|out)(?: on)?|reduce|lower|halve|half|skip|miss|ditch|pause|(?:take|have) a break from|(?:manage|cope|live|do) without|dont take|not take|(?:take|use|need|have) (?:less|fewer|more|half)(?: of)?|rely less on|double|increase|up|raise) /
const A_DIFFERENT_ONE = /^(?:change|switch|swap|start) /
const BEFORE_IT = /^(?:(?:i|want to|need to|try to|try and|slowly|gradually|just|finally) )+/
/** "Stop forgetting my tablets" and "stop running out of them" are about keeping it up. */
const HAVING_IT = /^(?:taking|using|having|needing|relying on|giving) /
/** "Change my insulin pump" is about the pump. */
const A_MEDICINE = new RegExp(
	`^(?:${MEDICINES}|dose|dosage|prescription|inhaler|the patch)\\b(?! (?:aisle|box|boxes|bottles?|packets?|order|reminders?|alarm|app|cabinet|pump|pens?|needles?|cartridge|site)\\b)`,
)
const FEW_WORDS = 3

/** What people say of a medicine, and of little else, so there's no need to know its name. */
const TAKING_IT =
	/^(?:(?:stop|quit|give up) taking|(?:come|coming|wean|ween|weaning)(?: my ?self)? off|taper off) /
const WHICH = /^(?:(?:my|the|this|that|these|those|any|all|so much|so many|as much|some) )+/
/** Nudge doesn't know all of these words, and every one is known to be something else. */
const SOMETHING_ELSE =
	/^(?:things?|stuff|money|time|drugs?|weed|cannabis|cocaine|coke|cigarettes|fags|smoking|vap(?:e|es|ing)|nicotine|caffeine|energy drinks?|alcohol|booze|drink|social media|facebook|instagram|insta|tiktok|twitter|snapchat|reddit|youtube|whatsapp|internet|mick|piss|blame|risks?|lifts?|taxis?|ubers?|selfies|shortcuts|sick days|motorway|bench|naps?|advantage|everything|everyone|nonsense|crap|shit|abuse|mortgage|autopilot|benefits)\b/

/** "Stop taking Zelophar": something to take that Nudge has never heard of. */
function isSomethingUnheardOf(words: string): boolean {
	const typed = inPlainLetters(words).replace(BEFORE_IT, '')
	const start = TAKING_IT.exec(typed)?.[0]
	const what = start && typed.slice(start.length).replace(WHICH, '')
	if (!what || SOMETHING_ELSE.test(what)) return false
	return !isAllOrdinary(what.split(' ')[0] ?? '')
}
const mend = mending([
	'tablets',
	'medication',
	'medicine',
	'painkillers',
	'antidepressants',
	'taking',
])

/**
 * Whether what's being done is to a medicine, a few words on at most. It goes a word at a time, as
 * one pattern for all of it takes long enough to get ready to slow down someone's first go.
 */
function isToMedicine(how: RegExp, words: string): boolean {
	const typed = inPlainLetters(words).replace(BEFORE_IT, '')
	const verb = how.exec(typed)?.[0]
	if (!verb) return false
	const said = mend(typed.slice(verb.length))
	const isTaking = said.startsWith('taking ')
	const rest = said.replace(HAVING_IT, '').split(' ')
	const before = rest.findIndex(
		(word, at) =>
			A_MEDICINE.test(rest.slice(at).join(' ')) ||
			// By itself it's more often a screen.
			(isTaking && word === 'tablet') ||
			/ing$/.test(word),
	)
	if (before < 0 || before > FEW_WORDS || /ing$/.test(rest[before] ?? '')) return false
	// "Give mum her tablets" is the opposite of "give my tablets up".
	return verb !== 'give ' || / up\b/.test(said)
}

/** Stopping a medicine, or taking less or more of it. Nobody should be hurried into that. */
export const isStoppingMedicine = (words: string) =>
	isToMedicine(LESS_OR_MORE, words) || isSomethingUnheardOf(words)

/**
 * That, or starting or changing one. Nudge never coaches anyone through it, so it's one small thing
 * with nothing to say about it, whatever it would be for anything else (ADR 14).
 */
export const isChangingMedicine = (words: string) =>
	isStoppingMedicine(words) || isToMedicine(A_DIFFERENT_ONE, words)
