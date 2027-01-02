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
