import { contactsIn, withoutContacts } from './contacts'
import {
	BILLS,
	BROKEN,
	CHILDREN,
	CLOTHES,
	DISHES,
	DOCUMENTS,
	FLOORS,
	FORMS,
	GOODS,
	GROCERIES,
	LOSABLE,
	MACHINES,
	MEALS,
	PAPERS,
	PARCELS,
	PETS,
	PLACES,
	PROGRAMS,
	ROOMS,
	STORAGE,
	SURFACES,
	TO_BOOK,
	TO_BUILD,
	TO_CANCEL,
	TO_HANG,
	TO_RENEW,
	TO_SELL,
	UNWANTED,
	WASHING,
	WORKERS,
} from './everydayThings'
import { A_WORD, andSoOn, LOOKS, THE, the, things, whole, withSomeone } from './phraseParts'
import { names, type Whole, wholePhrases } from './phrases'
import { isHard, isPerson, isTheirPerson, reaching } from './reaching'
import { needsCare } from './theirThings'
import { FEW_MINUTES, WAYS, type WayOn, withoutWayOn } from './waysOn'

/**
 * What Nudge can say about beginning and finishing something small. It only ever goes by a whole
 * phrase it knows, what to do and what to do it to: "Drop the parcel off" and "Drop the kids at
 * school" start the same, and the wrong instruction is worse than none. What isn't here gets no
 * help, so add a phrase to have some. All of this text is shown to people.
 */
export interface TaskHelp {
	/** What you'd see when it's finished. */
	doneWhen: string | null
	/** The first thing to do, as part of the guesses they can check and change. */
	startWith: string | null
	/** A smaller first movement, only on the screen for doing it. */
	movement: string | null
}

interface Known extends Partial<TaskHelp> {
	fits: Whole
	/** Other ways to do it once it has failed, the most different first. Left out if none suits. */
	ways?: WayOn[] | ((said: string) => WayOn[])
}

const PAID = "It's paid"
const SENT = "It's sent"
const TO_PAY = 'Get out whatever you pay with.'

const TO_A_WORKER = new RegExp(`\\b(?:${WORKERS})\\b`, 'iu')
/** A person books these in, and there's often no page for it. */
const BY_MESSAGE = new RegExp(
	`\\b(?!dentist)(?:${WORKERS}|time off|(?:annual )?leave|meeting(?: room)?|parents['’]? evening|lessons?)\\b`,
	'iu',
)
/** Too small to be worth a delivery. */
const FROM_A_SHOP = new RegExp(`\\b(?:${GROCERIES})$`, 'iu')

/** Over in a few minutes as it is. */
const A_SMALL_CLEAN =
	/\b(?:sink|taps?|mirror|door|high ?chair|microwave|toaster|kettle|bin|hob|side|table|desk)$/i
/** Nobody takes one of these along on the way to the shops. */
const A_BIG_THING =
	/\b(?:sofa|mattress|bed|chairs?|table|wardrobe|furniture|tv|fridge|freezer|washing machine|carpet|cot|pram|bike|tyres?)\b/i

const LOST = `(?:i(?:'ve)? )?(?:lost|misplaced) ${the(LOSABLE)}`
/** "Lost my" is how hard news starts as well, but not about keys. */
const isLost = wholePhrases([{ fits: andSoOn(LOST) }])
const FINDING = {
	doneWhen: 'It’s in my hand',
	startWith: 'Look in the last place I had it',
}

/** A child who's here to be looked after. People seldom type the apostrophe in "the kids' tea". */
const A_CHILD = `(?:(?:the|my|our) )?(?:kids?|children|child|boys|girls|twins|toddler|baby|babies|little ones?)`
const A_CHILDS = `${A_CHILD}(?:'s|s'|s|')?`
const A_MEAL = `(?:${MEALS})`

/**
 * Looking after someone who's here, a day at a time. Nobody does these for someone who's gone, and
 * what Nudge says is only what anyone would reach for first, so it's all right around a baby's or a
 * pet's things. `waysFor` doesn't know these, which keeps the failing screen plain. Sorting, clearing out and parting with are never in here.
 */
const LOOKING_AFTER: Known[] = [
	{
		fits: andSoOn(
			`feed ${A_CHILD}|give ${A_CHILD} (?:(?:a|the|their|his|her) )?(?:bottle|feed|milk)`,
		),
		doneWhen: 'They’ve been fed',
		startWith: 'Put what I need within reach',
	},
	{
		fits: andSoOn(
			`(?:make|make up|warm|warm up|prep|prepare) (?:${A_CHILDS} |a |the )?(?:bottles?|formula)(?: for ${A_CHILD})?|get ${A_CHILDS} bottles?(?: ready)?`,
		),
		doneWhen: 'It’s ready',
		startWith: 'Get a clean bottle out',
	},
	{
		fits: andSoOn(
			`(?:wash|wash up|clean|do) ${A_CHILDS} bottles|sterili[sz]e (?:${A_CHILDS} |the )?bottles`,
		),
		doneWhen: 'They’re clean and dry',
		startWith: 'Put them all by the sink',
	},
	{
		fits: andSoOn(`(?:change|do) (?:${A_CHILDS}|a|the) (?:nappy|nappies)`),
		doneWhen: 'There’s a clean nappy on',
		startWith: 'Get a nappy and the wipes',
	},
	{
		fits: andSoOn(
			`(?:make|cook|do|start|prep|prepare|get|sort) ${A_CHILDS} (?:some )?${A_MEAL}|(?:make|cook|do|start) (?:some )?${A_MEAL} for ${A_CHILD}`,
		),
		doneWhen: 'It’s on the table',
		startWith: 'See what’s in the fridge',
	},
	{
		fits: andSoOn(
			`(?:make|do|prep|prepare|pack|sort) (?:${A_CHILDS} (?:packed |school )?|(?:the )?(?:packed|school) )(?:lunch|lunches|lunch ?box(?:es)?|sandwiches)`,
		),
		doneWhen: 'It’s made',
		startWith: 'Get the bread or a plate out',
	},
	{
		fits: andSoOn(`(?:bath|bathe) ${A_CHILD}|give ${A_CHILD} (?:a|their|his|her) bath`),
		doneWhen: 'They’re clean and dry',
		startWith: 'Get a towel out',
	},
	{
		fits: andSoOn(`dress ${A_CHILD}|get ${A_CHILD} dressed|(?:help )?${A_CHILD} (?:get )?dressed`),
		doneWhen: 'They’re dressed',
		startWith: 'Get their clothes out',
	},
	{
		fits: andSoOn(
			`(?:put|get) ${A_CHILD} (?:to|ready for|in) bed|put ${A_CHILD} (?:down )?for (?:a|their|his|her) nap|(?:do )?${A_CHILDS} bedtime`,
		),
		doneWhen: 'They’re in bed',
		startWith: 'Close the curtains in their room',
	},
	{
		fits: andSoOn(`(?:brush|clean|do) ${A_CHILDS} teeth`),
		doneWhen: 'They’re brushed',
		startWith: 'Get the toothbrush out',
	},
	{
		fits: andSoOn(`(?:brush|do|plait) ${A_CHILDS} hair`),
		doneWhen: 'It’s done',
		startWith: 'Get the brush out',
	},
	{
		// It's what's done every week, and it has to be right if it's being done for the last time.
		fits: andSoOn(
			`(?:clean|clean out|muck out) (?:${THE})?(?:dog|rabbit|hamster|guinea pig|gerbil|mouse|mice|rat|bird|budgie|parrot|snake|chicken|hen|horse|pony)(?:'s|s'|s)? (?:cage|hutch|coop|run|kennel|stable)`,
		),
		doneWhen: 'It’s clean',
		startWith: 'Get a bin bag',
	},
]

/** In order: the first that fits is used. */
const KNOWN: Known[] = [
	// Getting people and things from one place to another
	{
		fits: whole(
			`(?:drop|take) (?:the|my|our) ${names(CHILDREN)}(?: off)? (?:at|to) (?:the )?(?:school|nursery|college|playgroup|(?:breakfast|holiday|after[- ]school) club|childminder['’]?s?)|drop (?:the|my|our) ${names(CHILDREN)} off|(?:do )?(?:the )?school run`,
		),
		doneWhen: 'They’re where they need to be',
		startWith: 'Put the shoes and bags by the door',
	},
	{
		fits: whole(
			`(?:pick up|collect|fetch) (?:the|my|our) ${names(CHILDREN)}(?: (?:from|at) .{2,40})?|pick (?:the|my|our) ${names(CHILDREN)} up(?: (?:from|at) .{2,40})?`,
		),
		doneWhen: 'They’re with me',
		movement: 'Shoes on.',
	},
	{
		fits: withSomeone(
			`go (?:for|on) a (?:${A_WORD} )?(?:walk|run|jog|stroll|bike ride|cycle|ride)|go (?:running|jogging|walking|cycling)|walk ${things('dogs?|puppy')}|(?:run|jog|walk) \\d+ ?(?:k|km|miles?)`,
		),
		doneWhen: 'I’ve been out and come back',
		ways: (said) =>
			/dog|puppy/i.test(said)
				? [WAYS.roundTheBlock, WAYS.someone]
				: [WAYS.roundTheBlock, WAYS.podcast, WAYS.someone],
		startWith: 'Put my shoes on',
	},
	{
		fits: andSoOn(`(?:walk|run|cycle) to (?:the )?${names(`${PLACES}|work`)}`),
		doneWhen: 'I’ve been',
		ways: [WAYS.podcast, WAYS.someone],
		movement: 'Shoes on.',
	},
	{
		fits: withSomeone(
			`go to (?:${THE})?${names(PLACES)}|go (?:swimming|shopping|for a swim)|visit ${the(PLACES)}|(?:pop|nip|head) to (?:${THE})?${names(PLACES)}|take (?:the|my|our) ${names(`${CHILDREN}|${PETS}|car|van|bike`)} (?:to|for) (?:(?:the|a|an|its|his|her|their) )?${names(`${PLACES}|swimming|mot|service|check[- ]?up|walk`)}`,
		),
		doneWhen: 'I’ve been',
		ways: (said) =>
			/^take|school|nursery|college|church|mosque|temple|synagogue/i.test(said)
				? []
				: /pub|cinema|theatre|beach|zoo/i.test(said)
					? [WAYS.someone]
					: /gym|pool|swim|park|library|leisure/i.test(said)
						? [WAYS.someone, WAYS.onTheWay]
						: [WAYS.onTheWay, WAYS.someone],
		startWith: 'Put what I need by the door',
	},
	{
		fits: whole(
			`(?:pick up|collect|fetch) ${things(`prescriptions?|${PARCELS}|dry cleaning|click and collect|medication|medicine|tickets?|glasses|cake|takeaway|library books?|uniforms?|new (?:${GOODS}|${CLOTHES})`)}(?: (?:from|at|for) .{2,40})?`,
		),
		doneWhen: 'It’s home with me',
		ways: [WAYS.onTheWay, WAYS.askSomeoneTo],
		startWith: 'Check when they’re open',
	},
	{
		fits: whole(
			`(?:return|take back|drop off|send back|hand back) ${things(`${PARCELS}|library books?|books?|${CLOTHES}|${GOODS}|clothes|dry cleaning|donations`)}(?: (?:to|from|at|for) .{2,60})?|drop ${the(`${PARCELS}|library books?|donations`)} (?:off|(?:at|to) .{2,60})(?: (?:at|to) .{2,60})?|take ${the(`${PARCELS}|library books?|books?|${CLOTHES}`)} back(?: to .{2,60})?`,
		),
		doneWhen: 'It’s handed over or posted',
		ways: [WAYS.onTheWay, WAYS.askSomeoneTo],
		startWith: 'Put it in a bag by the door',
	},
	{
		fits: whole(
			`post ${things('parcels?|packages?|letters?|cards?|forms?|presents?|gifts?|cheques?|invitations?|postcards?')}(?: (?:to|for|back) .{2,60})?`,
		),
		doneWhen: 'It’s handed over or in the postbox',
		ways: [WAYS.onTheWay, WAYS.askSomeoneTo],
		startWith: 'Put it by the door with its address on',
	},
	// Money and bookings
	{
		fits: andSoOn(
			`pay (?:for )?${things(`${BILLS}|${WORKERS}|nursery|school`)}(?: (?:bill|back))?(?: \\d{4,})?|pay (?:off )?${the('credit card|credit card bill|overdraft')}|transfer ${things('money|rent|deposit')}(?: to .{2,40})?`,
		),
		doneWhen: PAID,
		ways: (said) => [
			/^transfer\b/i.test(said)
				? WAYS.breakfast
				: TO_A_WORKER.test(said)
					? WAYS.byBank
					: WAYS.online,
			WAYS.breakfast,
		],
		movement: TO_PAY,
	},
	{
		fits: andSoOn(
			`(?:book|schedule|arrange|reserve|make|change|move|rearrange) ${things('appointments?')}|(?:book|schedule|arrange|reserve|rearrange) (?:in )?${things(TO_BOOK)}(?: in)?|(?:get|have) (?:a |an |my )?(?:haircut|hair cut|hair done|nails done|eye test|check[- ]?up|blood test|flu jab)|get ${the(`car|bike|boiler|phone|laptop|watch|hair|nails|teeth|eyes|windows|roof|piano|${BROKEN}|${PETS}`)} (?:fixed|serviced|cut|checked|repaired|cleaned|done|looked at)`,
		),
		doneWhen: 'It’s booked, with a day and a time',
		ways: (said) => [
			/^(?:get|have)\b/i.test(said)
				? WAYS.lookOnline
				: BY_MESSAGE.test(said)
					? WAYS.byMessage
					: WAYS.online,
			WAYS.askSomeoneTo,
		],
		startWith: 'Find the number or booking page',
	},
	{
		fits: andSoOn(
			`cancel (?:${THE}|an? )?${LOOKS}${names(TO_CANCEL)}|stop ${the('subscription|membership|direct debit|standing order|free trial')}|unsubscribe from ${A_WORD}(?: ${A_WORD}){0,3}`,
		),
		doneWhen: 'I have a message saying it’s cancelled',
		ways: (said) => [/^unsubscribe/i.test(said) ? WAYS.tea : WAYS.online, WAYS.breakfast],
		startWith: 'Find where to cancel it',
	},
	{
		fits: andSoOn('(?:order|request) (?:(?:my|the|a) )?(?:repeat )?prescriptions?'),
		doneWhen: 'I have a message saying it’s ordered',
		ways: [WAYS.online, WAYS.breakfast],
		movement: 'Open the page, or find the form.',
	},
	{
		fits: andSoOn(
			`(?:tax|insure) ${the('car|van|bike|motorbike')}|sort(?: out)? ${the('car tax')}`,
		),
		doneWhen: 'I have a message saying it’s sorted',
		ways: [WAYS.online, WAYS.breakfast],
		startWith: 'Find the reminder or the log book',
	},
	{
		fits: andSoOn(`set up ${things('direct debit|standing order')}`),
		doneWhen: 'I have a message saying it’s set up',
		ways: [WAYS.online, WAYS.breakfast],
		movement: 'Open the page, or find the form.',
	},
	{
		fits: andSoOn(`renew ${things(TO_RENEW)}`),
		doneWhen: 'I have a message saying it’s renewed',
		ways: [WAYS.online, WAYS.breakfast],
		movement: 'Open the page, or find the form.',
	},
	{
		fits: andSoOn(
			`(?:submit|hand in|upload) ${things(`${FORMS}|essay|assignment|homework|coursework|report|documents?|photos?|receipts?`)}`,
		),
		doneWhen: 'It says it’s been received',
		ways: [WAYS.first, WAYS.someone],
		movement: 'Open the page, or find the form.',
	},
	{
		fits: andSoOn(`(?:fill in|fill out|complete) ${things(FORMS)}|do ${the('timesheet|expenses')}`),
		doneWhen: 'Every part I can answer is filled in',
		ways: [FEW_MINUTES, WAYS.someone, WAYS.tea],
		movement: 'Open the page, or find the form.',
	},
	{
		fits: andSoOn(`sign ${things(PAPERS)}`),
		doneWhen: 'My name is on it',
		ways: [WAYS.breakfast],
		movement: 'Get it in front of you.',
	},
	{
		// "Pay attention back" is nobody, and "the loan" has a line of its own above.
		fits: whole(`pay (?!attention|the\\b|my\\b)${A_WORD}(?: ${A_WORD})? back(?: for .{2,40})?`),
		doneWhen: PAID,
		ways: [WAYS.byBank, WAYS.breakfast],
		movement: TO_PAY,
	},
	// Shopping
	{
		fits: andSoOn(
			'(?:order|book) (?:the |my |our |a )?(?:(?:food|weekly|big|online) )?shop(?:ping)?',
		),
		doneWhen: 'I have a message saying it’s ordered',
		ways: [WAYS.someone],
		startWith: 'Write down five things we’re out of',
	},
	{
		fits: andSoOn(
			`(?:get|pick up|buy|grab) (?:some |the |more )?(?:food|shopping|groceries)|(?:do (?:the |a )?)?(?:(?:food|weekly|big|supermarket) )?shop(?:ping)?`,
		),
		doneWhen: 'The food is put away',
		ways: [WAYS.online, WAYS.onTheWay],
		startWith: 'Write down five things we’re out of',
	},
	{
		fits: andSoOn(
			`(?:order|get) (?:a|an|some|the|our) (?:${A_WORD} )?(?:takeaway|pizza|curry|chinese|kebab)`,
		),
		doneWhen: 'It’s ordered',
		movement: 'Pick one place.',
	},
	{
		fits: whole(
			`(?:buy|order|get|find) (?:${A_WORD} ){0,4}(?:present|gift)s?(?: for .{2,40})?|(?:${A_WORD} )?(?:present|gift) for .{2,40}`,
		),
		doneWhen: 'It’s bought',
		ways: (said) =>
			/^(?:buy|order|get|find)\b/i.test(said) ? [WAYS.online, WAYS.onTheWay, WAYS.someone] : [],
		startWith: 'Write down three things they’d like',
	},
	{
		fits: andSoOn(
			`(?:buy|order|get|grab|pick up) ${things(GROCERIES)}|(?:buy|order|get) ${things(`${GROCERIES}|${CLOTHES}|${GOODS}`)}`,
		),
		doneWhen: 'It’s bought',
		ways: (said) =>
			/^order\b/i.test(said)
				? [WAYS.breakfast]
				: FROM_A_SHOP.test(said)
					? [WAYS.onTheWay, WAYS.askSomeoneTo]
					: [WAYS.online, WAYS.onTheWay, WAYS.askSomeoneTo],
		movement: 'Open one shop, or put some shoes on.',
	},
	{
		fits: whole(
			`(?:(?:we|i)(?:['’](?:ve|re))? |nearly |we are )?(?:run(?:ning)? )?(?:out of|low on) ${things(GROCERIES)}`,
		),
		doneWhen: 'It’s bought',
		movement: 'Open one shop, or put some shoes on.',
	},
	{
		fits: whole(
			`(?:${A_WORD} ){1,4}needs? (?:a|an|some|more|new|a new|some new) ${LOOKS}${names(`${GROCERIES}|${CLOTHES}|${GOODS}`)}`,
		),
		doneWhen: 'It’s bought',
		startWith: 'Check the size or sort that’s needed',
	},
	{
		fits: whole(names(GROCERIES)),
		doneWhen: 'It’s bought',
		startWith: 'Put it on the shopping list',
	},
	// Round the house
	{
		fits: andSoOn(
			'(?:take|put) (?:all )?(?:the |my |our )?(?:bins?|recycling|rubbish) out|(?:take|put) out (?:the )?(?:bins?|recycling|rubbish)|(?:the )?bins(?: out)?',
		),
		doneWhen: 'The bins are outside',
		ways: (said) => (/^(?:take|put)\b/i.test(said) ? [WAYS.goingOut, WAYS.askSomeoneTo] : []),
		movement: 'Shoes on.',
	},
	{
		fits: andSoOn(`(?:empty|change) ${the('bins?|bin bags?')}`),
		doneWhen: 'There’s a clean bag in it',
		ways: [WAYS.goingOut, WAYS.kettle],
		movement: 'Tie up the old bag.',
	},
	{
		fits: andSoOn(
			`(?:put|do|start|stick) (?:a|the|my|our|some|another) (?:${A_WORD} )?(?:wash|washing|laundry|load|load of washing)(?: on| in)?|(?:the |my )?(?:washing|laundry)`,
		),
		doneWhen: 'The machine is running',
		ways: (said) =>
			/^(?:put|start|stick)\b/i.test(said) ? [WAYS.kettle, WAYS.breakfast] : [WAYS.oneLoad],
		startWith: 'Put one load in the machine',
	},
	{
		fits: andSoOn(
			'wash up|(?:do|wash) (?:the|my|our|some) (?:dishes|washing[- ]up|pots|plates)|(?:the )?(?:dishes|washing[- ]up)',
		),
		doneWhen: 'The sink is empty',
		ways: (said) => [WAYS.fiveDishes, ...(/^(?:wash|do)\b/i.test(said) ? [WAYS.music] : [])],
		startWith: 'Fill the sink with hot water',
	},
	{
		fits: andSoOn(`iron ${things(`${WASHING}|${CLOTHES}`)}|do (?:the|some|my) ironing`),
		doneWhen: 'It’s on a hanger, ready to wear',
		ways: [WAYS.threeIroned, WAYS.telly, WAYS.music],
		movement: 'Get the iron out.',
	},
	{
		fits: andSoOn(
			`(?:hang out|hang up|hang|fold|fold up|put away|put out|bring in) ${things(`${WASHING}|shopping`)}|(?:hang|put|fold|bring) ${things(`${WASHING}|shopping`)} (?:out|up|away|in)`,
		),
		doneWhen: 'The pile is gone',
		ways: (said) =>
			/^(?:fold|put away)\b/i.test(said) ? [WAYS.fiveThings, WAYS.music] : [WAYS.music, WAYS.help],
		movement: 'Pick up one thing.',
	},
	{
		fits: andSoOn('(?:empty|unload) (?:the|my|our) dishwasher'),
		doneWhen: 'The dishwasher is empty',
		ways: [WAYS.kettle, WAYS.music],
		movement: 'Open it and take out one cup.',
	},
	{
		fits: andSoOn('(?:load|fill|put on) (?:the|my|our) dishwasher|put the dishwasher on'),
		doneWhen: 'The dishwasher is running',
		ways: [WAYS.kettle, WAYS.music],
		movement: 'Put one cup in.',
	},
	...(
		[
			['hoover|vacuum', 'Get the hoover out.'],
			['sweep', 'Get the brush out.'],
			['mop', 'Get the mop out.'],
		] as const
	).map(([verbs, movement]) => ({
		fits: andSoOn(
			`(?:${verbs})(?: up)?|(?:${verbs})(?: up)? (?:under |behind |round )?${things(`${ROOMS}|${FLOORS}|sofa|bed`)}|do (?:the|some) (?:${verbs})ing`,
		),
		doneWhen: 'There are no bits left on the floor',
		ways: [FEW_MINUTES, WAYS.music],
		movement,
	})),
	{
		fits: andSoOn(
			`change ${the('beds?|(?:bed ?)?sheets|bedding|duvet covers?|pillow ?cases|towels')}|put (?:clean|fresh) sheets on ${the('beds?')}`,
		),
		doneWhen: 'Clean sheets are on the bed',
		ways: [WAYS.help, WAYS.music],
		movement: 'Pull the covers back.',
	},
	{
		fits: andSoOn(`strip ${the('beds?')}`),
		doneWhen: 'The covers are off',
		ways: [WAYS.help, WAYS.music],
		movement: 'Pull the covers back.',
	},
	{
		fits: andSoOn(`make ${the('beds?')}`),
		doneWhen: 'The covers are pulled up',
		ways: [WAYS.upFirst],
		movement: 'Pull the covers back.',
	},
	{
		fits: andSoOn(
			`(?:clean|clear|sort)(?: out)? ${the('fridge|freezer')}|sort ${the('fridge|freezer')} out`,
		),
		doneWhen: 'Everything left in it is in date',
		ways: [FEW_MINUTES, WAYS.music],
		startWith: 'Take out anything past its date',
	},
	{
		fits: andSoOn(`defrost ${the('fridge|freezer')}`),
		doneWhen: 'The ice has gone',
		ways: [WAYS.askSomeoneTo],
		startWith: 'Take the food out',
	},
	{
		fits: andSoOn(`(?:de-?ice|scrape) ${the('car|van|windscreen')}`),
		doneWhen: 'I can see out of every window',
		ways: [WAYS.askSomeoneTo],
		movement: 'Start with the front window.',
	},
	{
		fits: andSoOn(`(?:pump up|blow up) ${the('tyres?|bike tyres?|football|airbed|paddling pool')}`),
		doneWhen: 'It feels firm',
		ways: [WAYS.askSomeoneTo],
		movement: 'Get the pump out.',
	},
	{
		fits: andSoOn(`descale ${the('kettle|coffee machine|shower head|iron|taps?')}`),
		doneWhen: 'The white bits have gone',
		ways: [WAYS.bed],
		startWith: 'Put descaler or vinegar in it',
	},
	{
		fits: andSoOn(`(?:clean|clear|tidy)(?: out| up)? ${the('car|van')}`),
		doneWhen: 'There’s no rubbish left in it',
		ways: [FEW_MINUTES, WAYS.music],
		startWith: 'Fill one bag with rubbish',
	},
	{
		fits: andSoOn(`wash ${the('car|van|bike|windows')}|clean ${the('windows|bike')}`),
		doneWhen: 'It looks clean when I step back',
		ways: [WAYS.music, WAYS.help],
		movement: 'Fill a bucket with warm water.',
	},
	{
		fits: andSoOn(
			`(?:(?:deep )?clean|scrub|wipe|dust|polish)(?: down| out)? ${things(`${ROOMS}|${SURFACES}|sink|bath|shower|taps?|tiles|oven|hob|cooker|microwave|mirrors?|floors?|doors?|cupboards?|high ?chair|skirting boards?|blinds?|radiators?|toaster|kettle|walls|bins?|grill|extractor fan|car seats?|toys`)}|do (?:the|some) (?:cleaning|dusting)`,
		),
		doneWhen: 'It looks clean when I step back',
		ways: (said) =>
			A_SMALL_CLEAN.test(said) ? [WAYS.kettle, WAYS.music] : [FEW_MINUTES, WAYS.music, WAYS.help],
		startWith: 'Get a cloth and the spray out',
	},
	{
		fits: andSoOn(`(?:tidy|clear|empty)(?: up| off)? ${things(SURFACES)}`),
		doneWhen: 'I can see the top of it',
		ways: [FEW_MINUTES, WAYS.music, WAYS.help],
		startWith: 'Take away the cups and rubbish',
	},
	{
		fits: {
			...andSoOn(
				`(?:tidy(?: up)?|clear(?: up| out)?) ${things(`${ROOMS}|floor|toys`)}|tidy up|have a tidy(?: up)?|do (?:the|some) tidying(?: up)?`,
			),
			// That's emptying someone's home.
			unless: /^clear .*(?:house|flat)\b/,
		},
		doneWhen: 'Things are off the floor and put away',
		ways: [FEW_MINUTES, WAYS.music, WAYS.help],
		startWith: 'Pick up five things and put them away',
	},
	{
		fits: andSoOn(`(?:tidy|clear|empty)(?: up| out)? ${the(STORAGE)}`),
		doneWhen: 'Only things I want are left in it',
		ways: [FEW_MINUTES, WAYS.music, WAYS.help],
		movement: 'Take out one thing you don’t need.',
	},
	{
		fits: andSoOn(
			`water ${things('(?:house ?)?plants?|flowers?|pots?|seeds|seedlings|tomatoes|herbs|hanging baskets?')}`,
		),
		doneWhen: 'The soil is damp',
		ways: [WAYS.breakfast, WAYS.kettle],
		movement: 'Fill something with water.',
	},
	{
		fits: andSoOn(`water ${the('garden|lawn|allotment|greenhouse|vegetable patch|beds')}`),
		doneWhen: 'The soil is damp',
		ways: [WAYS.breakfast, WAYS.music],
		movement: 'Get the hose or the watering can.',
	},
	{
		fits: andSoOn(`feed ${things(`${PETS}|${CHILDREN}`)}`),
		doneWhen: 'They’ve been fed',
		movement: 'Get the food out.',
	},
	{
		fits: andSoOn(`(?:put up|hang up|hang) ${things(TO_HANG)}|put ${the(TO_HANG)} up`),
		doneWhen: 'It’s up, and the tools are put away',
		ways: [WAYS.help, WAYS.video],
		startWith: 'Pick the spot and mark it in pencil',
	},
	{
		fits: andSoOn(`(?:put up|hang up|hang) ${things('curtains')}|put ${the('curtains')} up`),
		doneWhen: 'They’re up',
		ways: [WAYS.help, WAYS.video],
		startWith: 'Lay out the curtains and the hooks',
	},
	{
		fits: {
			...andSoOn(
				`(?:put up|hang up|hang|assemble|build|put together) ${things(TO_BUILD)}|put ${the(TO_BUILD)} (?:up|together)`,
			),
			// That's days of work, not a flat pack.
			unless: /^build .*\bsheds?\b/,
		},
		doneWhen: 'It’s up, and the tools are put away',
		ways: [WAYS.help, WAYS.video],
		startWith: 'Lay out the parts and see what’s missing',
	},
	{
		fits: andSoOn(
			`(?:get rid of|throw out|throw away|donate|bin|recycle) ${things(UNWANTED)}|throw ${the(UNWANTED)} (?:out|away)|take ${things(`${UNWANTED}|recycling|bottles|donations|load|bags?`)} to (?:the )?(?:tip|dump|charity shop|recycling centre|bottle bank)`,
		),
		doneWhen: 'It’s out of the house',
		ways: (said) => (A_BIG_THING.test(said) ? [WAYS.help] : [WAYS.goingOut, WAYS.help]),
		startWith: 'Put it by the door, or take a photo if it’s big',
	},
	{
		fits: andSoOn(
			`sell ${things(TO_SELL)}|(?:list|put) ${things(`${TO_SELL}|stuff|things|bits`)} (?:on (?:ebay|vinted|gumtree|facebook|facebook marketplace|marketplace)|for sale)`,
		),
		doneWhen: 'The advert is up',
		ways: [WAYS.onePhoto, WAYS.help],
		startWith: 'Take one photo of it',
	},
	{
		fits: andSoOn(`(?:fix|repair|mend|change|replace|unblock|bleed|reset) ${the(BROKEN)}`),
		doneWhen: 'It works, and the tools are put away',
		ways: [WAYS.askHowTo, WAYS.help],
		startWith: 'Look at it and write down what I need',
	},
	{
		fits: andSoOn(
			`(?:wash|bath|brush|groom) ${the(PETS)}|give ${the(PETS)} (?:a|his|her|their) (?:wash|bath|brush)`,
		),
		doneWhen: 'They’re clean and dry',
		ways: [WAYS.help, WAYS.music],
		movement: 'Get a towel out.',
	},
	{
		fits: andSoOn(
			`(?:clean|empty|change|scoop|sort|do)(?: out)? ${things('litter|litter trays?|litter box|fish ?tank|hutch|cage|coop|food bowls?')}|(?:clean|muck) out ${the(PETS)}`,
		),
		doneWhen: 'It’s clean and ready to use',
		ways: [WAYS.podcast, WAYS.askSomeoneTo],
		movement: 'Get a bag out.',
	},
	{
		fits: andSoOn(
			`(?:take down|put away) ${the('christmas tree|tree|decorations|lights|tinsel|bunting')}|(?:take|put) ${the('christmas tree|tree|decorations|lights|tinsel|bunting')} (?:down|away)`,
		),
		doneWhen: 'It’s all back in its box',
		ways: [WAYS.help, WAYS.music],
		startWith: 'Get the boxes out',
	},
	{
		fits: andSoOn(
			`put up ${the('tree|decorations|tinsel|bunting')}|put ${the('tree|decorations|tinsel')} up`,
		),
		doneWhen: 'It’s up',
		ways: [WAYS.help, WAYS.music],
		startWith: 'Get the boxes out',
	},
	{
		fits: andSoOn(`(?:sort|separate)(?: out)? ${the('washing|laundry')}`),
		doneWhen: 'It’s all in piles',
		ways: [WAYS.telly, WAYS.music],
		movement: 'Tip it all out.',
	},
	{
		fits: andSoOn(`(?:match up|match|pair up|pair|sort) ${the('socks')}`),
		doneWhen: 'It’s all in piles',
		ways: [WAYS.telly, WAYS.music],
		movement: 'Tip them all out.',
	},
	{
		fits: andSoOn(
			`wash ${the(`${WASHING}|curtains|blankets?|throws?|duvet covers?|pillow ?cases|cushion covers|bath ?mats?`)}`,
		),
		doneWhen: 'The machine is running',
		ways: [WAYS.kettle, WAYS.breakfast],
		movement: 'Pick up one thing.',
	},
	{
		fits: andSoOn(
			`(?:rake|sweep)(?: up)? ${the('leaves')}|pull(?: up| out)? ${the('weeds')}|weed ${the('path|patio|drive|flower ?beds?|beds?|borders?|front|yard')}`,
		),
		doneWhen: 'They’re in a bag or a pile',
		ways: [FEW_MINUTES, WAYS.music],
		movement: 'Put some gloves on.',
	},
	{
		fits: andSoOn(`wrap ${things('presents?|gifts?|parcels?')}`),
		doneWhen: 'It’s wrapped, with a name on',
		ways: [WAYS.telly, WAYS.music],
		movement: 'Get the paper and the tape out.',
	},
	{
		fits: andSoOn(
			`(?:label|name) ${the(`${CLOTHES}|lunch ?box|water bottle`)}|sew(?: on)? ${the('name tags?|name labels?')}(?: on)?`,
		),
		doneWhen: 'There’s a name on all of it',
		ways: [WAYS.telly, WAYS.help],
		movement: 'Find a pen.',
	},
	{
		fits: andSoOn(`(?:sort|separate)(?: out)? ${the('recycling')}`),
		doneWhen: 'It’s all in the right bins',
		ways: [WAYS.kettle, WAYS.music],
		movement: 'Pick up one thing.',
	},
	{
		fits: andSoOn(
			`(?:clean|polish) ${things('shoes|boots|trainers|glasses|phone|laptop|keyboard|screen|jewellery')}`,
		),
		doneWhen: 'It looks clean when I step back',
		ways: [WAYS.telly, WAYS.kettle],
		movement: 'Get a cloth out.',
	},
	{
		fits: andSoOn(`(?:cut|mow|do|strim) ${the('grass|lawns?')}`),
		doneWhen: 'The grass is short',
		ways: [FEW_MINUTES, WAYS.podcast, WAYS.askSomeoneTo],
		movement: 'Get the mower out.',
	},
	{
		fits: andSoOn(`(?:cut|trim) ${the('hedges?|bushes|bush|tree')}`),
		doneWhen: 'It’s cut, and the bits are cleared up',
		ways: [FEW_MINUTES, WAYS.help],
		movement: 'Put some gloves on.',
	},
	{
		fits: andSoOn(
			`(?:plant(?: out)?|repot|pot up) ${things('bulbs|seeds|seedlings|flowers|herbs|plants?|tomatoes')}`,
		),
		doneWhen: 'They’re in the soil and watered',
		ways: [WAYS.music, WAYS.someone],
		movement: 'Get the soil out.',
	},
	{
		fits: andSoOn(
			`sew ${things('button|buttons|hem|badge|badges')}(?: (?:back )?on)?|(?:hem|mend|sew up) ${things(CLOTHES)}`,
		),
		doneWhen: 'It’s ready to wear',
		ways: [WAYS.telly, WAYS.askSomeoneTo],
		movement: 'Find a needle and thread.',
	},
	{
		fits: andSoOn(
			'(?:get|buy|put) (?:some )?(?:petrol|diesel|fuel)(?: in (?:the|my|our) (?:car|van))?|fill up (?:the|my|our) (?:car|van)|fill (?:the|my|our) (?:car|van) up',
		),
		doneWhen: 'There’s enough in to get about',
		ways: [WAYS.onTheWay],
		movement: 'Find the keys.',
	},
	// Food and drink
	{
		fits: andSoOn('put the kettle on|boil the kettle'),
		doneWhen: 'The kettle is on',
		movement: 'Put some water in it.',
	},
	{
		fits: withSomeone(
			'(?:make|have|get) (?:(?:a|some|my) )?(?:(?:cup|mug|pot) of (?:tea|coffee)|cuppa|brew|coffee|hot drink|hot chocolate)|(?:make|have) some tea',
		),
		doneWhen: 'It’s in my hand',
		movement: 'Put the kettle on.',
	},
	{
		fits: andSoOn(
			`(?:make|prep|prepare|pack|do) (?:${THE}|some |a )?(?:packed |school )?(?:lunch|lunches|sandwich|sandwiches|breakfast|toast)`,
		),
		doneWhen: 'It’s made',
		ways: [WAYS.nightBefore, WAYS.music],
		startWith: 'Get the bread or a plate out',
	},
	{
		fits: withSomeone(
			`(?:cook|make|prep|prepare|start) (?:${THE}|some |a )?${LOOKS}${names(DISHES)}|cook ${things(`${MEALS}|chicken|fish|rice|potatoes|eggs|sausages|vegetables|veg|food`)}|cook (?:something|anything) (?:${A_WORD} )?for ${names(MEALS)}`,
		),
		doneWhen: 'It’s on the table',
		ways: (said) =>
			/ for /i.test(said) ? [WAYS.music, WAYS.help] : [WAYS.toast, WAYS.music, WAYS.help],
		startWith: 'See what’s in the fridge',
	},
	{
		fits: withSomeone(
			`(?:bake|make) ${things('cakes?|bread|cookies|biscuits|brownies|scones|muffins|flapjacks?|pancakes')}`,
		),
		doneWhen: 'It’s made',
		ways: [WAYS.music, WAYS.someone],
		movement: 'Get a bowl out.',
	},
	{
		fits: andSoOn(
			`pack (?:${THE}|an? )?${LOOKS}(?:bags?|suitcases?|cases?|rucksack|backpack|kit|pe kit|swimming things|things|stuff|clothes)|pack for (?:${THE}|an? )?${LOOKS}(?:holiday|trip|weekend|weekend away|camping|school|work|gym|swimming)`,
		),
		doneWhen: 'It’s packed and by the door',
		ways: (said) =>
			/(?:bag|rucksack|backpack|kit)$/i.test(said)
				? [WAYS.nightBefore, WAYS.music]
				: [FEW_MINUTES, WAYS.music, WAYS.someone],
		startWith: 'Get the bag out and put one thing in it',
	},
	{
		fits: andSoOn(
			`unpack|unpack ${the('bags?|suitcases?|cases?|rucksack|backpack|boxes|shopping')}`,
		),
		doneWhen: 'It’s empty, and it’s all put away',
		ways: [FEW_MINUTES, WAYS.music],
		movement: 'Take out one thing.',
	},
	{
		fits: andSoOn(`(?:set|lay) ${the('table')}`),
		doneWhen: 'The table is ready to sit down at',
		ways: [WAYS.help],
		movement: 'Put one plate out.',
	},
	{
		fits: withSomeone(`(?:eat|have) (?:some |a |my )?(?:proper |quick )?${names(MEALS)}`),
		doneWhen: 'The plate is empty',
		ways: [WAYS.noCooking, WAYS.someone],
		movement: 'Get a plate out.',
	},
	{
		fits: andSoOn('(?:drink|have|get) (?:some|more|a glass of|a drink of|my) water'),
		doneWhen: 'The glass is empty',
		ways: [WAYS.waterNearby],
		movement: 'Get a glass.',
	},
	// Looking after yourself
	{
		// At home or at a clinic, so there's nothing more to say about it.
		fits: whole(
			'(?:(?:my|the|his|her) )?(?:[a-z0-9-]+ )?(?:injections?|jabs?|infusion|insulin|physio|blood pressure check)(?: at .{1,20})?|fast (?:for|before|from|until) .{2,60}',
		),
	},
	{
		fits: andSoOn('get up|get out of bed'),
		doneWhen: 'I’m up',
		movement: 'Sit up first.',
	},
	{
		fits: whole('set (?:an|my|the) alarm(?: for .{1,40})?'),
		doneWhen: 'It’s set',
	},
	{
		fits: andSoOn(
			'(?:have|take|get) (?:a|my) (?:hot |quick |long |cool )?shower|shower|get in the shower',
		),
		doneWhen: 'I’m clean and dry',
		ways: [WAYS.sinkWash, WAYS.music],
		movement: 'Turn the water on.',
	},
	{
		fits: andSoOn('(?:have|take|run) (?:a|my) (?:hot |long |quick )?bath'),
		doneWhen: 'I’ve had it',
		ways: [WAYS.shower, WAYS.music],
		movement: 'Turn the water on.',
	},
	{
		fits: andSoOn('(?:dry|brush|do|plait|straighten) my hair'),
		doneWhen: 'I’m happy with how it looks',
		ways: [WAYS.music],
	},
	{
		fits: andSoOn('wash my hair'),
		doneWhen: 'It’s washed and rinsed',
		ways: [WAYS.music],
		movement: 'Turn the water on.',
	},
	{
		fits: andSoOn(
			'(?:cut|trim|clip|file|paint|do) my (?:nails|toenails|toe ?nails|fingernails)|moisturise|do my (?:eyebrows|make-?up)',
		),
		doneWhen: 'I’m happy with how it looks',
		ways: [WAYS.telly, WAYS.music],
	},
	{
		fits: andSoOn('(?:have a )?shave|shave my (?:legs|face|beard|head)|trim my beard'),
		doneWhen: 'It’s done and rinsed',
		ways: [WAYS.music],
		movement: 'Turn the tap on.',
	},
	{
		fits: andSoOn('wash my face'),
		doneWhen: 'It’s clean and dry',
		ways: [WAYS.oneSong],
		movement: 'Turn the tap on.',
	},
	{
		fits: andSoOn('wash my hands'),
		doneWhen: 'They’re clean and dry',
		movement: 'Turn the tap on.',
	},
	{
		fits: andSoOn('(?:brush|clean|floss) my teeth'),
		doneWhen: 'My mouth feels fresh',
		ways: [WAYS.oneSong],
		movement: 'Pick up the toothbrush.',
	},
	{
		fits: whole('(?:get dressed|put (?:some|my) clothes on)(?: for .{2,40})?'),
		doneWhen: 'I’m dressed',
		ways: [WAYS.clothesOut, WAYS.music],
		movement: 'Put one sock on.',
	},
	{
		fits: andSoOn(
			'(?:take|have) (?:my|the) (?:(?:morning|evening|daily|night[- ]?time) )?(?:meds|medication|medicine|tablets?|pills?|vitamins?|antibiotics)',
		),
		doneWhen: 'I’ve taken it',
		movement: 'Get them in front of you.',
	},
	// Paper and screens
	{
		fits: andSoOn(`delete ${things('photo|picture|email|message|app|file|account|game')}`),
		doneWhen: 'It’s not there any more',
		ways: [WAYS.tea],
		movement: 'Find it on the screen.',
	},
	{
		fits: andSoOn(`(?:delete|clear)(?: out)? ${things('photos|emails|messages|apps|files')}`),
		doneWhen: 'There are fewer than there were',
		ways: [FEW_MINUTES, WAYS.telly],
		movement: 'Delete just one.',
	},
	{
		fits: andSoOn('do (?:(?:a|the|my|some) )?(?:jigsaw|puzzle|crossword|sudoku)'),
		doneWhen: 'I’ve had one go at it',
		ways: [FEW_MINUTES, WAYS.tea],
	},
	{
		fits: andSoOn(`change ${the('passwords?')}`),
		doneWhen: 'The new one works',
		ways: [WAYS.tea],
		movement: 'Open the page, or find the form.',
	},
	{
		fits: andSoOn(
			`get ${things('passport photos?|photos|pictures')}(?: (?:done|taken|printed|developed))?`,
		),
		doneWhen: 'The photos are in my hand',
		ways: [WAYS.onTheWay],
		movement: 'Pick one place.',
	},
	{
		fits: andSoOn(`(?:scan|shred|file)(?: in)? ${things(`${PAPERS}|receipts?|photos?|bills?`)}`),
		doneWhen: 'The pile is gone',
		ways: [FEW_MINUTES, WAYS.music],
		movement: 'Pick up the top one.',
	},
	{
		fits: andSoOn(`(?:update|finish) ${the('cv|calendar|diary|budget')}`),
		doneWhen: 'It’s up to date',
		ways: [FEW_MINUTES, WAYS.tea],
		movement: 'Open it.',
	},
	{
		fits: andSoOn('learn (?:the|my|a|some) (?:song|lines|words|poem|speech)(?: by heart)?'),
		doneWhen: 'I can say it without looking',
		ways: [FEW_MINUTES, WAYS.someone],
		movement: 'Read the first line out loud.',
	},
	{
		fits: andSoOn('book (?:(?:a|the|our) )?(?:tennis|squash|badminton) court'),
		doneWhen: 'It’s booked, with a day and a time',
		ways: [WAYS.online],
		movement: 'Open the booking page.',
	},
	{
		fits: andSoOn(`print(?: out| off)? ${things(DOCUMENTS)}`),
		doneWhen: 'The pages are in my hand',
		ways: [WAYS.library, WAYS.askSomeoneTo],
		movement: 'Open it on the screen.',
	},
	{
		fits: andSoOn(
			'(?:write|make|do) (?:a|the|my|our) (?:(?:shopping|to-?do|packing|christmas|guest|food|birthday|present) )?list',
		),
		doneWhen: 'The list is written',
		ways: [WAYS.outLoud, WAYS.someone],
		startWith: 'Write down the first three things',
	},
	{
		fits: whole(
			`write ${things('thank[- ]you (?:cards?|letters?|notes?)|(?:birthday|christmas|anniversary|wedding|new baby) cards?|cards?|postcards?|letters?')}(?: (?:to|for) .{2,40})?`,
		),
		doneWhen: 'It’s in the envelope or sent',
		ways: [WAYS.twoLines, WAYS.tea],
		startWith: 'Write “Dear” and their name',
	},
	{
		fits: whole(
			'(?:write|leave|post) (?:a|the|my) (?:[a-z]+ )?review(?: (?:for|of|about|on) .{2,40})?',
		),
		doneWhen: 'It’s posted',
		ways: [WAYS.twoLines, WAYS.tea],
		movement: 'Write one bad line. It can be fixed later.',
	},
	{
		fits: andSoOn('write (?:in )?(?:my|a) (?:diary|journal)(?: entry)?|do my journal(?:l?ing)?'),
		doneWhen: 'Today has a line in it',
		ways: [WAYS.twoLines, WAYS.tea],
		movement: 'Write today’s date.',
	},
	{
		fits: andSoOn(
			`read (?:(?:a|the|another|one more) )?(?:bedtime )?stor(?:y|ies)|read ${the(CHILDREN)} a (?:bedtime )?story`,
		),
		doneWhen: 'We’ve got to the end',
		movement: 'Pick a short one.',
	},
	{
		fits: andSoOn(
			`write (?:${THE}|an? |some )?${LOOKS}(?:essay|blog|blog post|report|story|article|chapter|novel|poem|assignment|dissertation|speech)`,
		),
		movement: 'Write one bad line. It can be fixed later.',
		ways: [FEW_MINUTES, WAYS.outLoud, WAYS.tea],
	},
	{
		fits: whole(
			`(?:check|find out|look up|see) (?:if|whether|when|what time) (?:${THE}|an? )?${LOOKS}${names(`${PLACES}|trains?|bus|film|match|class|show|parcel|delivery|car park`)} (?:is|are|opens?|shuts?|closes?|starts?|finishes|goes|leaves|comes|gets here)(?: (?:open|shut|closed|on|here|due|running))?|find out how much .{2,40} (?:costs?|is|are)|(?:check|look up) ${things('bank balance|balance|weather|forecast|train times|bus times|times|opening times|calendar|diary|timetable|rota|shifts|emails?|messages|post|tyre pressures?|oil|meter|prices?|recipe|route|address|number|phone number')}|(?:compare|look up) (?:${A_WORD} ){0,3}(?:prices|quotes|deals)(?: for .{2,40})?`,
		),
		doneWhen: 'I know the answer',
		ways: [WAYS.tea],
	},
	{
		fits: andSoOn(
			`find an? (?:${A_WORD} )?${names(`${WORKERS}|dentist|doctor|gp|vet|garage|hairdresser|therapist|nursery|driving instructor`)}`,
		),
		doneWhen: 'A name or number is written down',
		ways: [WAYS.askAround, WAYS.online],
		startWith: 'Ask one person who or what they’d pick',
	},
	{
		fits: andSoOn(`(?:find|look for) ${the(LOSABLE)}`),
		...FINDING,
		ways: [WAYS.help],
	},
	{
		// How it was put is no name for another way: "where is my phone with someone's help".
		fits: andSoOn(
			`(?:(?:i|we) )?(?:can'?t|cannot) find ${the(LOSABLE)}|${LOST}|where(?: is|'s| are) ${the(LOSABLE)}`,
		),
		...FINDING,
	},
	{
		fits: andSoOn(
			`(?:finish |keep )?(?:read|reading) ${things('next chapter|chapters?|books?|articles?|magazine|comic|newspaper|paper')}|read \\d+ pages|finish ${the('book|chapter|article')}`,
		),
		doneWhen: 'I’ve got to the end',
		ways: [FEW_MINUTES, WAYS.comfy],
		movement: 'Open it and read one line.',
	},
	{
		fits: withSomeone(
			`read ${things('letters?|emails?|reports?|instructions|contract|lease|manual|leaflet|minutes')}|(?:watch|listen to|finish watching) ${things('films?|movie|episodes?|series|videos?|lectures?|recording|webinar|podcasts?|album|audiobook|documentary')}`,
		),
		doneWhen: 'I’ve got to the end',
		ways: [WAYS.tea, WAYS.comfy],
	},
	{
		fits: andSoOn(
			`(?:submit|send in) ${the('meter|gas meter|electric meter|water meter')} readings?`,
		),
		doneWhen: 'It says it’s been received',
		ways: [WAYS.online],
	},
	{
		fits: andSoOn(
			`(?:read|take) ${the('meter|gas meter|electric meter|water meter')}(?: readings?)?`,
		),
		doneWhen: 'The number is written down',
		ways: [WAYS.meterPhoto],
	},
	{
		fits: andSoOn(
			`(?:charge|charge up) ${things(`${MACHINES}|car|bike|scooter|drill|batter(?:y|ies)`)}`,
		),
		doneWhen: 'It’s plugged in and charging',
		ways: [WAYS.bed],
		movement: 'Find the charger.',
	},
	{
		fits: andSoOn(
			`(?:update|install|download|back up) ${things(`${MACHINES}|${PROGRAMS}`)}|set up ${things(MACHINES)}`,
		),
		doneWhen: 'It says it’s finished',
		ways: [WAYS.bed],
		movement: 'Turn it on.',
	},
	{
		fits: andSoOn(`open ${the('letter|envelope|parcel|package')}`),
		doneWhen: 'It’s open',
		ways: [WAYS.tea],
		movement: 'Put it in front of you.',
	},
	{
		fits: andSoOn(`open ${the('post|mail|letters|envelopes|parcels|packages')}`),
		doneWhen: 'Every one of them is open',
		ways: [WAYS.topOne, WAYS.tea],
		movement: 'Open the top one.',
	},
	{
		fits: andSoOn(
			`plan ${things(`meals?|${MEALS}|dinners|menu|route|week|weekend|day|journey|outfit`)}|(?:decide|work out) (?:what to (?:wear|cook|eat|watch|read|buy|pack|make|bring|plant|have)|where to (?:eat|go on holiday|put .{2,30})|which .{2,30} to (?:buy|get|wear|watch|read))|(?:choose|pick) ${things('films?|books?|colours?|paint|outfit|recipes?|restaurant|hotel|date|day|name|menu|photos?|present|paint colour|curtains|carpet|tiles')}`,
		),
		doneWhen: 'What I decided is written down',
		ways: [WAYS.someone, WAYS.tea],
		movement: 'Write down two ideas.',
	},
	{
		fits: andSoOn(
			'(?:practi[sc]e|play) (?:(?:the|my|some) )?(?:piano|guitar|violin|cello|drums|flute|clarinet|recorder|trumpet|keyboard|ukulele|scales|spanish|french|german|italian|welsh|driving|parking|lines|speech)|do (?:(?:some|my) )?(?:knitting|drawing|colouring|sewing)',
		),
		doneWhen: 'I’ve had one go at it',
		ways: [FEW_MINUTES, WAYS.someone],
	},
	{
		fits: andSoOn(
			'stretch|do (?:(?:some|my) )?(?:yoga|stretches|stretching|exercises|physio|physio exercises|pilates)',
		),
		doneWhen: 'I’ve had one go at it',
		ways: [WAYS.video, WAYS.oneSong],
		movement: 'Clear a bit of space.',
	},
	{
		fits: andSoOn('meditate|do (?:(?:some|my) )?meditation'),
		doneWhen: 'I’ve had one go at it',
		ways: [WAYS.video, WAYS.oneSong],
		movement: 'Get comfy, and breathe out.',
	},
	// Being somewhere
	{
		fits: whole(
			`(?!(?:prep|prepare|plan|sort|get|do|finish|book|cancel|change|move|make|arrange|chair|hold|miss|set|call|run)\\b)(?:${A_WORD} ){0,4}(?:appointment|interview|parents['’]? evening)(?: (?:at|in|with|on|for) .{2,60})?|(?:go to|attend) (?:${THE}|an? )?${LOOKS}(?:appointment|interview|meeting|class|parents['’]? evening|party|wedding)`,
		),
		doneWhen: 'I’ve been',
		startWith: 'Check the time and how long it takes to get there',
	},
]

const SAID = 'I’ve said it or sent it'
const CALLED = 'The call is made'
const SEEN = 'I’ve seen them'
/** Something to send, rather than someone to send it to. */
const isToSend = wholePhrases([
	{
		fits: whole(
			`(?:send|email|forward|text)(?: (?:back|off))? ${things('invoices?|forms?|photos?|pictures?|files?|documents?|cv|report|email|emails|message|messages|text|letters?|cards?|invitations?|invites|receipts?|details|address|link|money|parcel|flowers|application|meter readings?|apology|quote|order|essay|homework')}(?: (?:to|for|about|from) .{2,60})?|(?:reply|respond) to ${things('emails?|messages?|texts?|letters?|invitations?|invites?|comments?')}(?: (?:from|about) .{2,60})?`,
		),
	},
])
const WRITE_TO = /^write(?: back)? to (.{2,40}?)(?: about .{2,60})?$/iu
/** Something to write, rather than something to send with it. */
const A_FEW_WORDS =
	/^(?:reply|respond) to\b|^(?:send|text|email) (?:\S+ ){0,2}(?:emails?|messages?|texts?)\b/i
/** Someone to say something to, whether that's out loud or not. */
const TO_SAY =
	/^(?:ask|tell|invite|thank|remind|speak to|speak with|talk to|chase|chase up|say (?:hi|hello|happy birthday|thank you|thanks) to)\s+(.+)$/i
/** What can come after who it is. */
const THEN =
	/^(?:about|to|that|if|whether|for|when|what|where|how|why|who|i|i['’]m|i['’]ve|i['’]ll|we|we['’]re|it|it['’]s|he|she|they|not|and|over|round|out|again|happy birthday)\b/i

/** Who it is, if that's how this starts. */
function isToSomeone(words: string): boolean {
	const all = words.split(/\s+/)
	return [4, 3, 2, 1].some((count) => {
		if (count > all.length) return false
		const rest = all.slice(count).join(' ')
		return isPerson(all.slice(0, count).join(' ')) && (!rest || THEN.test(rest))
	})
}

/** What can come after who it is when it's a visit. */
const WHERE = /^(?:at|for|in|on|online|after|before|about|with)\b/i
const A_VISIT = /^(?:visit|see|meet|meet up with|go and see|pop round to|check on) (.+)$/i
const isAVisit = (title: string) => {
	const isSomeone = /^meet\b/i.test(title) ? isPerson : isTheirPerson
	const words = A_VISIT.exec(title)?.[1]?.split(/\s+/) ?? []
	return words.some((_, index) => {
		const rest = words.slice(index + 1).join(' ')
		// "Visit Paris" and "See Hamlet" aren't people.
		return isSomeone(words.slice(0, index + 1).join(' ')) && (!rest || WHERE.test(rest))
	})
}
/** "Pay Sam back". "Pay my respects to Jim" has nothing to do with money. */
const isPayingBack = (title: string) => {
	const [, after, before] = /^pay (?:back (.+?)|(.+) back)(?: for .{2,40})?$/i.exec(title) ?? []
	const who = after ?? before
	return who !== undefined && isPerson(who)
}

/** Putting a baby down is only hard news about a pet. */
const A_NAP = /\b(?:put|get) (?:(?:the|my|our) )?\S+ down for (?:a|the|their|his|her) nap\b/i

const A_CALL = 'Bring up their number.'
const A_MESSAGE = 'Open a message to them and write “Hi”.'

const help = (doneWhen: string | null, movement: string | null = null): TaskHelp => ({
	doneWhen,
	startWith: null,
	movement,
})

/** When it's for never changes what there is to do. */
const WHEN =
	/\s+(?:today|tonight|tomorrow|now|later|again|asap|please|first thing|this (?:morning|afternoon|evening|week|weekend)|(?:every|each) (?:day|morning|evening|night|week))$/i

/** Only what there is to do: no number, no day, and no other way that Nudge put on the end. */
export const plainly = (title: string) =>
	withoutWayOn(
		(contactsIn(title).length > 0 ? withoutContacts(title) : title)
			.replace(/[\s.!]+$/, '')
			.replace(WHEN, ''),
	)
const knownAs = wholePhrases(KNOWN)
const lookingAfter = wholePhrases(LOOKING_AFTER)

/** Other ways to do this, for after it has failed. Null if it's nothing Nudge knows. */
export function waysFor(title: string): WayOn[] | null {
	const plain = plainly(title)
	if (WRITE_TO.test(plain)) return [WAYS.oneLine, WAYS.breakfast]
	if (isToSend(plain))
		return A_FEW_WORDS.test(plain) ? [WAYS.oneLine, WAYS.breakfast] : [WAYS.breakfast]
	const known = knownAs(plain)
	if (!known) return null
	const { ways = [] } = known
	return typeof ways === 'function' ? ways(plain) : ways
}

/** What Nudge can be sure to say about this, or null. */
export function helpFor(title: string): TaskHelp | null {
	const how = reaching(title)?.how
	const hasContact = contactsIn(title).some(({ kind }) => kind !== 'map')
	// Finding the number is right whatever the news is. Writing “Hi” above it may not be.
	if (how === 'call') return help(CALLED, A_CALL)
	if (how === 'write') return help(SENT, isHard(title) ? null : A_MESSAGE)
	if (hasContact && /^(?:call|phone|ring|facetime)\b/i.test(title)) return help(CALLED)
	if (hasContact && /^(?:text|message|email|whatsapp)\b/i.test(title)) return help(SENT)
	const plain = plainly(title)
	if (isHard(title.replace(A_NAP, '')) && !isLost(plain)) return null
	const writingTo = WRITE_TO.exec(plain)?.[1]
	// It's still one small thing to do. There's only nothing that's safe to say about it.
	const isCareful = needsCare(plain)
	if (isCareful && !lookingAfter(plain))
		return isToSend(plain) || knownAs(plain) ? help(null) : null
	if (writingTo ? isPerson(writingTo) : isToSend(plain)) return help(SENT)
	const said = TO_SAY.exec(plain)?.[1]
	if (said) return isToSomeone(said) ? help(SAID) : null
	if (isPayingBack(plain)) return help(PAID, TO_PAY)
	const known = (isCareful ? undefined : knownAs(plain)) ?? lookingAfter(plain)
	if (!known) return isAVisit(plain) ? help(SEEN) : null
	return {
		doneWhen: known.doneWhen ?? null,
		startWith: known.startWith ?? null,
		movement: known.movement ?? null,
	}
}

/** Every line here that Nudge can show, for checking that it's all plain English. */
export const allHelpText = (): string[] => [
	...[...KNOWN, ...LOOKING_AFTER]
		.flatMap(({ doneWhen, startWith, movement }) => [doneWhen, startWith, movement])
		.filter((words) => words != null),
	...[SAID, SENT, CALLED, SEEN, PAID, TO_PAY, A_CALL, A_MESSAGE],
]

/** What Nudge used to guess. It's still in what people saved back then. */
const RETIRED = ['I’ve had it or taken it', 'It’s where it should be']
const OURS = new Set([...allHelpText(), ...RETIRED])
/** Whether these are Nudge's own words for a small thing, from now or from before. */
export const isHelpText = (words: string) => OURS.has(words)
