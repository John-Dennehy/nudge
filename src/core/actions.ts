/**
 * Every word Nudge takes as the start of something to do. This is the only list: it's how "call mum
 * and book the dentist" is split in two, and how "booked" is traced back to "book". To teach Nudge
 * how long an action takes, add to smallTasks.ts as well, and for how to begin it, to taskHelp.ts.
 */
const ACTIONS = [
	// Talking to people: "ring the vet"
	'ask|call|chase|email|facetime|invite|message|phone|remind|reply|respond|ring|speak to|talk to|tell|text|thank|whatsapp',
	// Money, bookings and forms: "renew my passport"
	'apply|arrange|book|cancel|fill in|fill out|hand in|pay|register|renew|reserve|schedule|sign|submit|transfer|upload',
	// Getting hold of things, and letting go of them: "return the parcel"
	'bring|buy|collect|donate|drop|fetch|get|give|order|pick|post|return|sell|send|take|throw',
	// Round the house: "hoover the stairs"
	'assemble|change|clean|clear|cut|declutter|decorate|descale|dust|empty|feed|fix|fold|hang|hoover|iron|mend|mop|move|pack|paint|put|repair|replace|scrub|sweep|tidy|unblock|unload|vacuum|wash|water|wipe',
	// Food and looking after yourself: "eat something"
	'bake|cook|drink|eat|shower|walk',
	// Going to things: "visit Nan"
	'drive|go|host|meet|visit',
	// Paper, screens and thinking: "look up train times"
	'back up|charge|check|choose|decide|draft|file|find|learn|look|measure|plan|practi[cs]e|print|read|research|review|revise|save|see|study|update|watch|write',
	// Ones that say little by themselves: "sort the loft"
	'deal with|do|finish|make|organi[sz]e|prep|prepare|redo|set up|sort|start|stop',
].join('|')

export const ANY_ACTION = `(?:${ACTIONS})`

const STARTS_WITH_AN_ACTION = new RegExp(`^${ANY_ACTION}\\b`, 'i')
export const startsWithVerb = (title: string) => STARTS_WITH_AN_ACTION.test(title)

/** Past words that don't simply end in "ed": "haven't done my tax return" is still to do. */
const ODD_PASTS: Record<string, string> = {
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
	replied: 'reply',
	tidied: 'tidy',
	applied: 'apply',
	cancelled: 'cancel',
	planned: 'plan',
}

/** "booked" and "booking" → "book", "renewed" → "renew", "getting" → "get". */
export function actionFrom(word: string): string | null {
	const said = word.toLowerCase()
	if (ODD_PASTS[said]) return ODD_PASTS[said]
	const stem = said.replace(/(?:ed|ing)$/, '')
	if (stem === said) return null
	const guesses = [stem, `${stem}e`, stem.replace(/(.)\1$/, '$1')]
	return guesses.find((guess) => startsWithVerb(guess)) ?? null
}
