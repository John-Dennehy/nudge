/**
 * What Nudge knows about small, everyday things: how long they take, what you'd see when they're
 * finished, and how to begin if the name alone doesn't say. All of this text is shown to people.
 */

export interface SmallTask {
	minutes: number
	/** What you'd see when it's finished. */
	doneWhen: string
	/** The first thing to do. Null when the name already says it, such as "Call mum". */
	startWith: string | null
	/** Done in one sitting however long it takes, such as going to the gym. */
	isOneGo: boolean
}

interface Entry {
	matches: RegExp
	minutes: number
	doneWhen: string
	startWith?: string
	isOneGo?: true
}

/** In order: the first that fits is used. Only how a name begins counts, unless a noun says it all. */
const ENTRIES: Entry[] = [
	// Messages and calls
	{ matches: /^(?:call|phone|ring|facetime)\b/i, minutes: 5, doneWhen: 'The call is made' },
	{
		matches:
			/^(?:email|message|text|reply|send|respond|whatsapp|write back|get back to|write to|dm)\b/i,
		minutes: 5,
		doneWhen: "It's sent",
	},
	{
		matches: /^(?:ask|tell|invite|thank|remind|speak to|talk to|chase)\b/i,
		minutes: 5,
		doneWhen: 'I’ve said it or sent it',
	},
	{ matches: /^(?:sign)\b(?! up)/i, minutes: 5, doneWhen: 'My name is on it' },
	// Going to things
	{
		matches: /^(?:go (?:for|on) an? .*(?:walk|run|swim|ride|jog)|walk)\b/i,
		minutes: 20,
		doneWhen: 'I’ve been out and come back',
		startWith: 'Put my shoes on',
		isOneGo: true,
	},
	{
		matches:
			/^(?:go (?:to|swimming|shopping|out)|visit|attend|see (?!if\b|whether\b)|meet\b|take .+ (?:to|for)\b)/i,
		minutes: 60,
		doneWhen: 'I’ve been',
		startWith: 'Put what I need by the door',
		isOneGo: true,
	},
	{
		matches: /^(?:pick up|collect|fetch)\b/i,
		minutes: 30,
		doneWhen: 'It’s home with me',
		startWith: 'Check when they’re open',
		isOneGo: true,
	},
	{
		matches: /^(?:drop off|drop|return|take back)\b/i,
		minutes: 20,
		doneWhen: 'It’s handed over or posted',
		startWith: 'Put it in a bag by the door',
		isOneGo: true,
	},
	{
		matches: /^post\b/i,
		minutes: 15,
		doneWhen: 'It’s handed over or in the postbox',
		startWith: 'Put it by the door with its address on',
		isOneGo: true,
	},
	// Money and bookings
	{ matches: /^(?:pay|transfer)\b/i, minutes: 5, doneWhen: "It's paid" },
	{
		matches:
			/^(?:book|schedule|arrange|reserve|make an? (?:\w+ )?appointment)\b|^(?:change|move|rearrange)\b.*\bappointment\b/i,
		minutes: 10,
		doneWhen: 'It’s booked, with a day and a time',
		startWith: 'Find the number or booking page',
	},
	{
		matches: /^(?:cancel|unsubscribe|stop (?:the|my))\b/i,
		minutes: 10,
		doneWhen: 'I have a message saying it’s cancelled',
		startWith: 'Find where to cancel it',
	},
	{ matches: /^renew\b/i, minutes: 10, doneWhen: 'I have a message saying it’s renewed' },
	{ matches: /^(?:submit|hand in|upload)\b/i, minutes: 10, doneWhen: 'It says it’s been received' },
	// Shopping
	{
		matches:
			/^(?:get|have) (?:a |an |my )?(?:haircut|hair cut|nails done|eye test|check[- ]?up)\b|^get (?:the|my|our|a) .*\b(?:fixed|serviced|cut|checked|repaired|cleaned|done|looked at)$/i,
		minutes: 10,
		doneWhen: 'It’s booked, with a day and a time',
		startWith: 'Find the number or booking page',
	},
	{
		matches:
			/^(?:get|pick up|buy|grab) (?:some |the |more )?(?:food|shopping|groceries)\b|^(?:do (?:the |a )?)?(?:food |weekly |big )?shop(?:ping)?$/i,
		minutes: 45,
		doneWhen: 'The food is put away',
		startWith: 'Write down five things we’re out of',
		isOneGo: true,
	},
	{
		matches: /^(?:buy|order|get)\b.*\b(?:present|gift)\b|^(?:\w+ )?(?:present|gift) for\b/i,
		minutes: 15,
		doneWhen: 'It’s bought',
		startWith: 'Write down three things they’d like',
	},
	{
		matches:
			/^(?:buy|order)\b|^get (?:a |an |some |more |new )(?!dog|cat|puppy|kitten|rabbit|pet|tattoo|grip|move|degree|life)|\brun out of\b|^(?:we|i)['’]re (?:out of|low on)\b/i,
		minutes: 15,
		doneWhen: 'It’s bought',
	},
	{
		matches: /\bneeds? (?:a |an |some |more |new )/i,
		minutes: 15,
		doneWhen: 'It’s bought',
		startWith: 'Check the size or sort that’s needed',
	},
	{
		matches:
			/^(?:some )?(?:milk|bread|eggs|butter|cheese|coffee|tea ?bags|nappies|toilet roll|cat food|dog food|stamps|batteries)$/i,
		minutes: 15,
		doneWhen: 'It’s bought',
		startWith: 'Put it on the shopping list',
	},
	// Round the house
	{
		matches:
			/\b(?:bins?|recycling|rubbish) out\b|^(?:take|put) out the (?:bins?|recycling|rubbish)\b|^(?:the )?bins$/i,
		minutes: 5,
		doneWhen: 'The bins are outside',
	},
	{
		matches:
			/^(?:put|do|start|stick)\b.*\b(?:wash|washing|laundry|load)\b(?! up)|^(?:the |my )?(?:washing|laundry)$/i,
		minutes: 5,
		doneWhen: 'The machine is running',
		startWith: 'Put one load in the machine',
	},
	{
		matches: /^(?:wash up|do the (?:dishes|washing[- ]up)|(?:the )?(?:dishes|washing[- ]up)$)/i,
		minutes: 15,
		doneWhen: 'The sink is empty',
		startWith: 'Fill the sink with hot water',
	},
	{ matches: /^iron\b/i, minutes: 15, doneWhen: 'It’s on a hanger, ready to wear' },
	{
		matches: /^(?:hang|fold|put away)\b/i,
		minutes: 15,
		doneWhen: 'The pile is gone',
	},
	{
		matches: /^(?:empty|unload) the dishwasher\b/i,
		minutes: 5,
		doneWhen: 'The dishwasher is empty',
	},
	{ matches: /^load the dishwasher\b/i, minutes: 5, doneWhen: 'The dishwasher is running' },
	{
		matches: /^(?:hoover|vacuum|sweep|mop)\b/i,
		minutes: 15,
		doneWhen: 'There are no bits left on the floor',
	},
	{
		matches: /^(?:change|make) (?:the|my|our) (?:beds?|sheets|bedding)\b/i,
		minutes: 10,
		doneWhen: 'Clean sheets are on the bed',
	},
	{
		matches: /^(?:clean|clear)\b.*\bfridge\b/i,
		minutes: 15,
		doneWhen: 'Everything left in it is in date',
		startWith: 'Take out anything past its date',
	},
	{
		matches: /^descale\b/i,
		minutes: 15,
		doneWhen: 'The white bits have gone',
		startWith: 'Put descaler or vinegar in it',
	},
	{
		matches: /^(?:clean|clear|tidy)\b(?: \w+)? (?:the|my|our) (?:car|van)\b/i,
		minutes: 20,
		doneWhen: 'There’s no rubbish left in it',
		startWith: 'Fill one bag with rubbish',
	},
	{
		matches: /^(?:clean|scrub|wipe|dust|wash|polish)\b/i,
		minutes: 20,
		doneWhen: 'It looks clean when I step back',
		startWith: 'Get a cloth and the spray out',
	},
	{
		matches: /^(?:tidy|clear|empty)\b.*\b(?:desk|table|worktop|side|surface|counter)\b/i,
		minutes: 15,
		doneWhen: 'I can see the top of it',
		startWith: 'Take away the cups and rubbish',
	},
	{
		matches: /^(?:tidy|clear|empty)\b/i,
		minutes: 15,
		doneWhen: 'Things are off the floor and put away',
		startWith: 'Pick up five things and put them away',
	},
	{ matches: /^water\b/i, minutes: 5, doneWhen: 'The soil is damp' },
	{ matches: /^feed\b(?! (?:my|our)sel)/i, minutes: 5, doneWhen: 'They’ve been fed' },
	{
		matches: /^(?:put up|hang up|assemble|build)\b/i,
		minutes: 20,
		doneWhen: 'It’s up, and the tools are put away',
		startWith: 'Lay out the parts and see what’s missing',
	},
	{
		matches: /^(?:get rid of|throw (?:out|away)|donate|bin)\b/i,
		minutes: 20,
		doneWhen: 'It’s out of the house',
		startWith: 'Put it by the door, or take a photo if it’s big',
	},
	{
		matches: /^(?:sell|list)\b/i,
		minutes: 20,
		doneWhen: 'The advert is up',
		startWith: 'Take one photo of it',
	},
	{
		matches: /^(?:fix|repair|mend|change|replace|unblock)\b/i,
		minutes: 20,
		doneWhen: 'It works, and the tools are put away',
		startWith: 'Look at it and write down what I need',
	},
	{
		matches:
			/^(?:make|prep|prepare)\b.*\b(?:lunch|lunches|sandwich|sandwiches|breakfast|tea|coffee)\b/i,
		minutes: 10,
		doneWhen: 'It’s made',
		startWith: 'Get the bread or a plate out',
	},
	{
		matches:
			/^(?:cook|make|prep|prepare)\b.*\b(?:dinner|meal|cake|soup|food|curry|roast)\b|^(?:cook|bake)\b/i,
		minutes: 40,
		doneWhen: 'It’s on the table',
		startWith: 'See what’s in the fridge',
		isOneGo: true,
	},
	{
		matches: /^pack\b/i,
		minutes: 20,
		doneWhen: 'It’s packed and by the door',
		startWith: 'Get the bag out and put one thing in it',
	},
	// Looking after yourself
	{
		matches:
			/^(?:have|take) (?:a |my |the )(?:shower|bath|meds|medication|tablets|pills|vitamins)\b|^(?:brush|shower|wash my (?:hair|face))\b/i,
		minutes: 10,
		doneWhen: 'I’ve had it or taken it',
	},
	{
		matches: /^eat\b|^feed (?:my|our)sel|^have (?:some )?(?:breakfast|lunch|dinner)\b/i,
		minutes: 15,
		doneWhen: 'The plate is empty',
	},
	// Paper and screens
	{ matches: /^print\b/i, minutes: 5, doneWhen: 'The pages are in my hand' },
	{
		matches: /^(?:write|make|do)\b.*\blist\b/i,
		minutes: 5,
		doneWhen: 'The list is written',
		startWith: 'Write down the first three things',
	},
	{
		matches: /^(?:write|sign|make)\b.*\bcards?\b|^write .*\b(?:note|letter)\b/i,
		minutes: 10,
		doneWhen: 'It’s in the envelope or sent',
		startWith: 'Write “Dear” and their name',
	},
	{
		matches: /^(?:check|look up|look into|find out|research|google|compare|see if)\b/i,
		minutes: 10,
		doneWhen: 'I know the answer',
	},
	{
		matches: /^find (?:a |an |someone |somebody )(?!hobby|partner|girlfriend|boyfriend)/i,
		minutes: 10,
		doneWhen: 'A name or number is written down',
		startWith: 'Ask one person who or what they’d pick',
	},
	{
		matches: /^find (?!love|myself|a |an |time)/i,
		minutes: 10,
		doneWhen: 'It’s in my hand',
		startWith: 'Look in the last place I had it',
	},
	{
		matches: /^(?:finish )?(?:read|watch|listen to|reading|watching)\b/i,
		minutes: 15,
		doneWhen: 'I’ve got to the end',
	},
	{
		matches: /^(?:update|install|download|set up|charge|back up)\b/i,
		minutes: 15,
		doneWhen: 'It says it’s finished',
	},
	{
		matches: /^(?:plan|decide|choose|pick|think about)\b/i,
		minutes: 15,
		doneWhen: 'What I decided is written down',
	},
	{ matches: /^(?:put|move|bring)\b/i, minutes: 10, doneWhen: 'It’s where it should be' },
	{
		matches: /^(?:play|practi[sc]e|stretch|meditate|draw|knit)\b/i,
		minutes: 15,
		doneWhen: 'I’ve had one go at it',
	},
	{
		matches:
			/^(?!(?:prep|prepare|plan|sort|get|do|finish|book)\b)(?:[\w'’]+ ){0,4}(?:appointment|interview|meeting|parents['’]? evening)(?: (?:at|in|with|on)\b.*)?$|^be (?:at|in|on|there|home|ready)\b/i,
		minutes: 60,
		doneWhen: 'I’ve been',
		startWith: 'Check the time and how long it takes to get there',
		isOneGo: true,
	},
	{
		matches: /\bschool run\b/i,
		minutes: 30,
		doneWhen: 'They’re where they need to be',
		startWith: 'Put the shoes and bags by the door',
		isOneGo: true,
	},
]

/** A small, everyday thing Nudge knows, or null. */
export function knownTask(title: string): SmallTask | null {
	const entry = ENTRIES.find(({ matches }) => matches.test(title))
	if (!entry) return null
	return {
		minutes: entry.minutes,
		doneWhen: entry.doneWhen,
		startWith: entry.startWith ?? null,
		isOneGo: entry.isOneGo ?? false,
	}
}

/** When Nudge can't tell what a small thing involves. */
export const ANY_TASK: SmallTask = {
	minutes: 15,
	doneWhen: 'There’s nothing left to do on it',
	startWith: null,
	isOneGo: false,
}

/** Every piece of text here, for the plain-English check. */
export const allTaskText = (): string[] =>
	[...ENTRIES, ANY_TASK].flatMap(({ doneWhen, startWith }) => [
		doneWhen,
		...(startWith ? [startWith] : []),
	])
