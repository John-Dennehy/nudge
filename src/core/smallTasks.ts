import { allHelpText, helpFor } from './taskHelp'
import { couldBeIn } from './writeOut'

/**
 * How long small, everyday things take. Sizes can go by how a name begins, as a rough one does no
 * harm. What to do first and what you'd see when it's done can't: those come from taskHelp.ts, and
 * only for a whole phrase it knows.
 */

export interface SmallTask {
	minutes: number
	/** What you'd see when it's finished. Null unless Nudge knows the whole phrase. */
	doneWhen: string | null
	/** The first thing to do. Null when the name already says it, or Nudge can't be sure. */
	startWith: string | null
	/** Done in one sitting however long it takes, such as going to the gym. */
	isOneGo: boolean
	/** Whether Nudge knows how big it is, as well as what to say about it. */
	isSized: boolean
}

interface Entry {
	matches: RegExp
	minutes: number
	isOneGo?: true
}

/** In order: the first that fits is used. Only how a name begins counts, unless a noun says it all. */
const ENTRIES: Entry[] = [
	// Messages and calls
	{ matches: /^(?:call|phone|ring|facetime)\b/i, minutes: 5 },
	{
		matches:
			/^(?:email|message|text|reply|send|respond|whatsapp|write back|get back to|write to|dm)\b/i,
		minutes: 5,
	},
	{
		matches: /^(?:ask|tell|invite|thank|remind|speak to|talk to|chase)\b/i,
		minutes: 5,
	},
	{ matches: /^(?:sign)\b(?! up)/i, minutes: 5 },
	// Going to things
	{
		matches: /^(?:go (?:for|on) an? .*(?:walk|run|swim|ride|jog)|walk)\b/i,
		minutes: 20,
		isOneGo: true,
	},
	{
		matches:
			/^(?:go (?:to|swimming|shopping|out)|visit|attend|see (?!if\b|whether\b)|meet\b|take .+ (?:to|for)\b)/i,
		minutes: 60,
		isOneGo: true,
	},
	{
		matches: /^(?:pick up|collect|fetch)\b/i,
		minutes: 30,
		isOneGo: true,
	},
	{
		matches: /^(?:drop off|drop|return|take back)\b/i,
		minutes: 20,
		isOneGo: true,
	},
	{
		matches: /^post\b/i,
		minutes: 15,
		isOneGo: true,
	},
	// Money and bookings
	{ matches: /^(?:pay|transfer)\b/i, minutes: 5 },
	{
		matches:
			/^(?:book|schedule|arrange|reserve|make an? (?:\w+ )?appointment)\b|^(?:change|move|rearrange)\b.*\bappointment\b/i,
		minutes: 10,
	},
	{
		matches: /^(?:cancel|unsubscribe|stop (?:the|my))\b/i,
		minutes: 10,
	},
	{ matches: /^renew\b/i, minutes: 10 },
	{ matches: /^(?:submit|hand in|upload)\b/i, minutes: 10 },
	// Shopping
	{
		matches:
			/^(?:get|have) (?:a |an |my )?(?:haircut|hair cut|nails done|eye test|check[- ]?up)\b|^get (?:the|my|our|a) .*\b(?:fixed|serviced|cut|checked|repaired|cleaned|done|looked at)$/i,
		minutes: 10,
	},
	{
		matches:
			/^(?:get|pick up|buy|grab) (?:some |the |more )?(?:food|shopping|groceries)\b|^(?:do (?:the |a )?)?(?:food |weekly |big )?shop(?:ping)?$/i,
		minutes: 45,
		isOneGo: true,
	},
	{
		matches: /^(?:buy|order|get)\b.*\b(?:present|gift)\b|^(?:\w+ )?(?:present|gift) for\b/i,
		minutes: 15,
	},
	{
		matches:
			/^(?:buy|order)\b|^get (?:a |an |some |more |new )(?!dog|cat|puppy|kitten|rabbit|pet|tattoo|grip|move|degree|life)|\brun out of\b|^(?:we|i)['’]re (?:out of|low on)\b/i,
		minutes: 15,
	},
	{
		matches: /\bneeds? (?:a |an |some |more |new )/i,
		minutes: 15,
	},
	{
		matches:
			/^(?:some )?(?:milk|bread|eggs|butter|cheese|coffee|tea ?bags|nappies|toilet roll|cat food|dog food|stamps|batteries)$/i,
		minutes: 15,
	},
	// Round the house
	{
		matches:
			/\b(?:bins?|recycling|rubbish) out\b|^(?:take|put) out the (?:bins?|recycling|rubbish)\b|^(?:the )?bins$/i,
		minutes: 5,
	},
	{
		matches:
			/^(?:put|do|start|stick)\b.*\b(?:wash|washing|laundry|load)\b(?! up)|^(?:the |my )?(?:washing|laundry)$/i,
		minutes: 5,
	},
	{
		matches: /^(?:wash up|do the (?:dishes|washing[- ]up)|(?:the )?(?:dishes|washing[- ]up)$)/i,
		minutes: 15,
	},
	{ matches: /^iron\b/i, minutes: 15 },
	{
		matches: /^(?:hang|fold|put away)\b/i,
		minutes: 15,
	},
	{
		matches: /^(?:empty|unload) the dishwasher\b/i,
		minutes: 5,
	},
	{ matches: /^load the dishwasher\b/i, minutes: 5 },
	{
		matches: /^(?:hoover|vacuum|sweep|mop)\b/i,
		minutes: 15,
	},
	{
		matches: /^(?:change|make) (?:the|my|our) (?:beds?|sheets|bedding)\b/i,
		minutes: 10,
	},
	{
		matches: /^(?:clean|clear)\b.*\bfridge\b/i,
		minutes: 15,
	},
	{
		matches: /^descale\b/i,
		minutes: 15,
	},
	{
		matches: /^(?:clean|clear|tidy)\b(?: \w+)? (?:the|my|our) (?:car|van)\b/i,
		minutes: 20,
	},
	{
		matches: /^(?:(?:deep )?clean|scrub|wipe|dust|wash|polish)\b/i,
		minutes: 20,
	},
	{
		matches: /^(?:tidy|clear|empty)\b.*\b(?:desk|table|worktop|side|surface|counter)\b/i,
		minutes: 15,
	},
	{
		matches: /^(?:tidy|clear|empty)\b/i,
		minutes: 15,
	},
	{ matches: /^water\b/i, minutes: 5 },
	{
		matches: /^(?:mow|cut|strim|do) (?:the|my|our)\b.*\b(?:grass|lawns?)\b/i,
		minutes: 30,
		isOneGo: true,
	},
	{
		matches: /^(?:set|lay) (?:the|an|my)\b.*\b(?:table|alarm)\b|^get (?:up|out of bed)$/i,
		minutes: 5,
	},
	{ matches: /^(?:tax|insure) (?:the|my|our)\b/i, minutes: 10 },
	{ matches: /^feed\b(?! (?:my|our)sel)/i, minutes: 5 },
	{
		matches: /^(?:put up|hang up|assemble)\b/i,
		minutes: 20,
	},
	{
		matches: /^(?:get rid of|throw (?:out|away)|donate|bin)\b/i,
		minutes: 20,
	},
	{
		matches: /^(?:sell|list)\b/i,
		minutes: 20,
	},
	{
		matches: /^(?:fix|repair|mend|change|replace|unblock)\b/i,
		minutes: 20,
	},
	{
		matches:
			/^(?:make|prep|prepare)\b.*\b(?:lunch|lunches|sandwich|sandwiches|breakfast|tea|coffee)\b/i,
		minutes: 10,
	},
	{
		matches:
			/^(?:cook|make|prep|prepare)\b.*\b(?:dinner|meal|cake|soup|food|curry|roast)\b|^(?:cook|bake)\b/i,
		minutes: 40,
		isOneGo: true,
	},
	{
		matches: /^pack\b/i,
		minutes: 20,
	},
	// Looking after yourself
	{
		matches:
			/^(?:have|take) (?:a |my |the )(?:shower|bath|meds|medication|tablets|pills|vitamins)\b|^(?:brush|shower|wash my (?:hair|face))\b/i,
		minutes: 10,
	},
	{
		matches: /^eat\b|^feed (?:my|our)sel|^have (?:some )?(?:breakfast|lunch|dinner)\b/i,
		minutes: 15,
	},
	// Paper and screens
	{ matches: /^print\b/i, minutes: 5 },
	{
		matches: /^(?:write|make|do)\b.*\blist\b/i,
		minutes: 5,
	},
	{
		matches: /^(?:write|sign|make)\b.*\bcards?\b|^write .*\b(?:note|letter)\b/i,
		minutes: 10,
	},
	{
		matches: /^(?:check|look up|look into|find out|research|google|compare|see if)\b/i,
		minutes: 10,
	},
	{
		matches: /^find (?:a |an |someone |somebody )(?!hobby|partner|girlfriend|boyfriend)/i,
		minutes: 10,
	},
	{
		matches: /^find (?!love|myself|a |an |time)/i,
		minutes: 10,
	},
	{
		matches: /^(?:finish )?(?:read|watch|listen to|reading|watching)\b/i,
		minutes: 15,
	},
	{
		matches: /^(?:update|install|download|set up|charge|back up)\b/i,
		minutes: 15,
	},
	{
		matches: /^(?:plan|decide|choose|pick|think about)\b/i,
		minutes: 15,
	},
	{ matches: /^(?:put|move|bring)\b/i, minutes: 10 },
	{
		matches: /^(?:play|practi[sc]e|stretch|meditate|draw|knit)\b/i,
		minutes: 15,
	},
	{
		matches:
			/^(?!(?:prep|prepare|plan|sort|get|do|finish|book)\b)(?:[\w'’]+ ){0,4}(?:appointment|interview|meeting|parents['’]? evening)(?: (?:at|in|with|on)\b.*)?$|^be (?:at|in|on|there|home|ready)\b/i,
		minutes: 60,
		isOneGo: true,
	},
	{
		matches: /\bschool run\b/i,
		minutes: 30,
		isOneGo: true,
	},
]

/** When Nudge can't tell what a small thing involves. */
export const ANY_TASK = {
	minutes: 15,
	/** True of anything, so it's never wrong, and never much help. */
	doneWhen: 'There’s nothing left to do on it',
	startWith: null,
	isOneGo: false,
	isSized: false,
} satisfies SmallTask

/** A small, everyday thing Nudge knows, or null. */
export function knownTask(title: string): SmallTask | null {
	const couldBe = couldBeIn(title)
	const size = ENTRIES.find(({ matches }) => couldBe(matches.source) && matches.test(title))
	const help = helpFor(title)
	if (!size && !help) return null
	return {
		minutes: size?.minutes ?? ANY_TASK.minutes,
		doneWhen: help?.doneWhen ?? null,
		startWith: help?.startWith ?? null,
		isOneGo: size?.isOneGo ?? false,
		isSized: size !== undefined,
	}
}

/** Every piece of text here, for the plain-English check. */
export const allTaskText = (): string[] => [...allHelpText(), ANY_TASK.doneWhen]
