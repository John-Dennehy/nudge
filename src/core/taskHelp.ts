import { contactsIn, withoutContacts } from './contacts'
import { isHard, isPerson, isTheirPerson, reaching } from './reaching'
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

/** Little words that would make what comes before them something else. */
const LITTLE =
	'of|and|or|but|to|in|into|on|onto|for|with|without|from|not|no|out|off|up|down|over|under|behind|round|around|through|about|after|before|away|at|by|that|than|as|is|are'
const A_WORD = `(?!(?:${LITTLE})\\b)[\\p{L}\\d'’-]+`
const WHOSE = `(?:(?:the|my|our) )?(?:\\p{L}+['’]s|\\p{L}+s['’])`
const THE = `(?:(?:(?:all|both) )?(?:the|my|our|his|her|their|this|that|these|those|${WHOSE}) )`
const SOME =
	'(?:(?:a|an|some|any|more|another|a few|a couple of|\\d+|two|three|four|five|six) )?(?:(?:pint|loaf|bag|box|pack|packet|bottle|tin|jar|pair|bar|bunch|carton|roll|tube)s? of )?'
const LOOKS = `(?:${A_WORD} ){0,3}`
/** Where, when or who for never changes what there is to do. Who with can: "wipe the floor with Sam". */
const AND_SO_ON = `(?: (?:for|from|at|in|on|before|after|by) [^,;:]{1,40})?`
const WITH_SOMEONE = `(?: with [^,;:]{1,40})?`

/** Any of these things, or several of them: "my red shoes and a coat". */
function things(names: string): string {
	const one = `(?:${THE}|${SOME})${LOOKS}(?:${names})`
	return `${one}(?:(?:,| and|, and| &| or) ${one})*`
}
/** The same, but only as "the" or "my" something. "Mend fences" isn't "mend the fence". */
const the = (names: string) => `(?:${THE}|an? )${LOOKS}(?:${names})`
const whole = (phrase: string) => new RegExp(`^(?:${phrase})$`, 'iu')
const withSomeone = (phrase: string) => whole(`(?:${phrase})${WITH_SOMEONE}${AND_SO_ON}`)
const andSoOn = (phrase: string) => whole(`(?:${phrase})${AND_SO_ON}`)

const ROOMS =
	'house|flat|kitchen|bathroom|toilet|loo|bedroom|living room|front room|sitting room|lounge|dining room|hall|hallway|landing|office|study|playroom|utility room|conservatory|porch|room'
const SURFACES =
	'desk|table|worktops?|side|sides|surfaces?|counters?|shelf|shelves|window ?sills?|coffee table|dressing table'
const STORAGE =
	'drawers?|cupboards?|wardrobes?|pantry|larder|shed|garage|loft|toy box|bookcase|filing cabinet'
const FLOORS = 'floors?|stairs|carpets?|rugs?|patio|path|drive|decking|balcony|car|van'
const WASHING =
	'washing|laundry|ironing|clothes|towels?|sheets|bedding|socks|shirts?|t-shirts?|jumpers?|uniforms?'
const CLOTHES =
	'clothes|shoes|trainers|boots|slippers|sandals|coats?|jackets?|jumpers?|cardigans?|shirts?|t-shirts?|tops?|blouses?|trousers|jeans|leggings|shorts|skirts?|dress|dresses|suits?|ties?|socks|tights|pants|underwear|bras?|pyjamas|hats?|gloves|scarf|scarves|belts?|uniforms?|costumes?|swimsuit|wellies'
const GROCERIES =
	'milk|bread|eggs|butter|cheese|yoghurts?|yogurts?|fruit|apples|bananas|veg|vegetables|salad|potatoes|onions|tomatoes|pasta|rice|cereal|flour|sugar|meat|chicken|fish|snacks|crisps|biscuits|cake|chocolate|juice|water|wine|beer|food|groceries|shopping|coffee|tea|tea ?bags|cat food|dog food|pet food|cat litter|toilet (?:rolls?|paper)|kitchen roll|tissues|washing[- ]up liquid|washing powder|detergent|bleach|cleaning stuff|dishwasher tablets|shampoo|conditioner|soap|shower gel|toothpaste|toothbrush(?:es)?|deodorant|sun ?cream|plasters|paracetamol|ibuprofen|nappies|wipes|formula|bin bags|batteries|stamps|envelopes|light ?bulbs?'
const GOODS =
	'plates?|bowls?|cups?|mugs?|glasses|cutlery|pans?|kettle|toaster|microwave|hoover|vacuum|iron|fridge|freezer|washing machine|dishwasher|towels?|bedding|sheets|duvets?|pillows?|curtains|blinds?|lamps?|rugs?|mattress|sofa|chairs?|table|desk|shelves|bookcase|mirror|paint|brushes|tools?|screws|nails|drill|ladder|plants?|flowers|seeds|compost|pots?|books?|notebooks?|pens?|pencils?|paper|ink|printer|folders?|cards?|wrapping paper|sellotape|candles?|toys?|games?|puzzle|phone|phone case|charger|cable|headphones|laptop|tablet|watch|bags?|suitcase|rucksack|umbrella|lunch ?box|water bottle|tickets?|tyres?|helmet|lock|bike|tent|sleeping bag|lead|collar|cat flap|car seat|pram|cot|buggy|dummies'
const BILLS =
	'bills?|rent|invoices?|fines?|fees?|deposit|council tax|tax|mortgage|subscription|membership|parking|parking ticket|school trip|trip|school dinners|credit card|loan|insurance|tv licen[cs]e|service charge|direct debit|tickets?|lessons?'
const WORKERS =
	'window cleaner|cleaner|gardener|plumber|electrician|builder|roofer|decorator|painter|handyman|locksmith|mechanic|babysitter|childminder|nanny|tutor|dog walker|dog sitter|cat sitter|landlord|milkman|dentist|hairdresser|barber|accountant|solicitor|photographer|removal company|skip hire|carpet cleaner'
const PAPERS =
	'forms?|letters?|contracts?|cards?|lease|documents?|papers?|paperwork|permission slip|slip|cheques?|petition|agreement|tenancy agreement'
const FORMS =
	'application|application form|form|claim|claim form|tax return|expenses|timesheet|survey|questionnaire'
const PARCELS = 'parcels?|packages?|post|deliver(?:y|ies)|orders?'
const CHILDREN =
	'kids?|children|child|boys|girls|son|daughter|sons|daughters|grandkids|grandchildren|grandson|granddaughter|niece|nephew|twins'
const PETS =
	'cats?|dogs?|fish|goldfish|rabbits?|hamsters?|guinea pigs?|gerbils?|chickens|hens|ducks|birds|budgies?|parrot|tortoise|snake|horses?|pon(?:y|ies)|pets?|puppy|puppies|kittens?'
const PLACES = `shops?|supermarket|post office|library|pharmacy|chemist|park|gym|tip|dump|recycling centre|pool|swimming pool|leisure centre|cinema|theatre|museum|zoo|beach|market|garden centre|bank|dentists?|opticians?|hairdressers?|barbers?|garage|vets?|launderette|café|cafe|pub|allotment|playground|soft play|school|nursery|college|church|mosque|temple|synagogue|tesco|asda|lidl|aldi|sainsbury['’]?s|morrisons|waitrose|ikea|b&q`
const MACHINES =
	'phone|laptop|computer|pc|mac|tablet|ipad|kindle|watch|printer|tv|router|wi-?fi|speaker|console|xbox|playstation|switch|camera|headphones|toothbrush|power bank'
const PROGRAMS = 'software|apps?|windows|browser|antivirus|photos|files|drivers'
const BROKEN =
	'taps?|toilet|cistern|sink|shower|shower head|bath|plug|radiators?|boiler|doors?|door handle|handle|hinge|locks?|windows?|blinds?|curtain rail|shelf|shelves|drawers?|cupboard|chair|table|bed|fence|gate|shed|gutter|roof|lights?|lamp|light ?bulbs?|bulbs?|fuse|socket|switch|smoke alarm|batter(?:y|ies)|bike|puncture|tyres?|brakes|chain|washing machine|dishwasher|fridge|freezer|oven|cooker|hob|hoover|vacuum|toaster|kettle|printer|phone screen|filter|drains?'
const TO_BUILD =
	'shelf|shelves|bookcase|wardrobe|bed|bunk beds?|cot|desk|table|chairs?|chest of drawers|cabinet|tv stand|flat[- ]?pack|furniture|shed|tent|trampoline|barbecue|bbq|pram|buggy|blinds?|curtains|curtain rail|pictures?|picture frames?|mirror|posters?|christmas tree|christmas lights|fairy lights|decorations|bunting|notice ?board|clock|hooks?'
const UNWANTED = `${CLOTHES}|sofa|mattress|bed|chairs?|table|wardrobe|furniture|boxes|cardboard|junk|rubbish|clutter|toys?|books?|magazines|papers|paperwork|food|tv|fridge|freezer|washing machine|carpet|paint|tyres?|batteries|cables|stuff|things|bike|cot|pram`
const TO_SELL = `${CLOTHES}|sofa|bed|chairs?|table|desk|wardrobe|furniture|toys?|books?|games?|bike|phone|laptop|tablet|ipad|tv|camera|console|xbox|playstation|guitar|piano|keyboard|cot|pram|buggy|lego|records|tickets`
const MEALS = 'breakfast|lunch|dinner|tea|supper|brunch'
const DISHES =
	'dinner|meals?|supper|lasagne|curry|soup|stew|chilli|roast|roast dinner|sunday lunch|pasta|stir[- ]fry|casserole|pie|risotto|omelette|pizza'
const DOCUMENTS =
	'forms?|tickets?|boarding pass(?:es)?|labels?|returns label|letters?|photos?|pictures?|documents?|cv|essay|homework|map|recipe|invoice|worksheets?|posters?'
const LOSABLE =
	'keys?|car keys?|passport|phone|charger|glasses|wallet|purse|bag|remote|remote control|bank card|card|watch|ring|headphones|earphones|shoes|gloves|hat|coat|umbrella|birth certificate|certificates?|driving licen[cs]e|licen[cs]e|letter|form|receipt|paperwork|password|recipe|book|notebook|lunch ?box|pe kit|other sock'
const TO_BOOK = `haircuts?|dentists?|doctor|doctor['’]s|gp|table|trains?|train tickets|tickets?|flights?|hotel|campsite|holiday|mot|service|car|car service|appointments?|dentist appointment|doctor['’]s appointment|taxi|cab|blood test|eye test|smear test|hearing test|flu jab|jab|vaccinations?|boiler service|class|lessons?|driving lessons?|driving test|theory test|cleaner|plumber|electrician|babysitter|window cleaner|massage|vet|vets|meeting|meeting room|room|parents['’]? evening|restaurant|delivery|food delivery|slot|supermarket delivery|time off|annual leave|leave`
const TO_CANCEL =
	'subscriptions?|memberships?|gym|gym membership|appointments?|direct debits?|standing order|orders?|bookings?|reservation|free trial|trial|insurance|policy|contract|phone contract|broadband|tv package|netflix|spotify|prime|amazon prime|disney|disney plus|sky|now tv|audible|apple tv|dentist|hotel|flights?|tickets?|delivery|milk|newspaper'
const TO_RENEW =
	'passport|licen[cs]e|driving licen[cs]e|tv licen[cs]e|insurance|membership|subscription|permit|parking permit|bus pass|railcard|travel card|prescription|car tax|library books?|library card|lease|tenancy|warranty|visa|antivirus'

interface Known extends Partial<TaskHelp> {
	fits: RegExp
	/** Other ways to do it once it has failed, the most different first. Left out if none suits. */
	ways?: WayOn[] | ((said: string) => WayOn[])
}

const PAID = "It's paid"
const TO_PAY = 'Get out whatever you pay with.'

const TO_A_WORKER = new RegExp(`\\b(?:${WORKERS})\\b`, 'iu')
/** A person books these in, and there's often no page for it. */
const BY_MESSAGE = new RegExp(
	`\\b(?!dentist)(?:${WORKERS}|time off|(?:annual )?leave|meeting(?: room)?|parents['’]? evening|lessons?)\\b`,
	'iu',
)
/** Too small to be worth a delivery. */
const FROM_A_SHOP = new RegExp(`\\b(?:${GROCERIES})$`, 'iu')

/** In order: the first that fits is used. */
const KNOWN: Known[] = [
	// Getting people and things from one place to another
	{
		fits: whole(
			`(?:drop|take) (?:the|my|our) (?:${CHILDREN})(?: off)? (?:at|to) (?:the )?(?:school|nursery|college|playgroup|(?:breakfast|holiday|after[- ]school) club|childminder['’]?s?)|drop (?:the|my|our) (?:${CHILDREN}) off|(?:do )?(?:the )?school run`,
		),
		doneWhen: 'They’re where they need to be',
		startWith: 'Put the shoes and bags by the door',
	},
	{
		fits: whole(
			`(?:pick up|collect|fetch) (?:the|my|our) (?:${CHILDREN})(?: (?:from|at) .{2,40})?|pick (?:the|my|our) (?:${CHILDREN}) up(?: (?:from|at) .{2,40})?`,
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
		fits: andSoOn(`(?:walk|run|cycle) to (?:the )?(?:${PLACES}|work)`),
		doneWhen: 'I’ve been',
		ways: [WAYS.podcast, WAYS.someone],
		movement: 'Shoes on.',
	},
	{
		fits: withSomeone(
			`go to (?:${THE})?(?:${PLACES})|go (?:swimming|shopping|for a swim)|(?:visit|pop to) ${the(PLACES)}|take (?:the|my|our) (?:${CHILDREN}|${PETS}|car|van|bike) (?:to|for) (?:(?:the|a|an|its|his|her|their) )?(?:${PLACES}|swimming|mot|service|check[- ]?up|walk)`,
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
			`(?:return|take back|drop off|send back) ${things(`${PARCELS}|library books?|books?|${CLOTHES}|${GOODS}|clothes|dry cleaning|donations`)}(?: (?:to|from|at|for) .{2,60})?|drop ${the(`${PARCELS}|library books?|donations`)} (?:off|(?:at|to) .{2,60})(?: (?:at|to) .{2,60})?|take ${the(`${PARCELS}|library books?|${CLOTHES}`)} back(?: to .{2,60})?`,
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
			`pay (?:for )?${things(`${BILLS}|${WORKERS}`)}(?: (?:bill|back))?(?: \\d{4,})?|pay (?:off )?${the('credit card|credit card bill|overdraft')}|transfer ${things('money|rent|deposit')}(?: to .{2,40})?`,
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
			`cancel (?:${THE}|an? )?${LOOKS}(?:${TO_CANCEL})|stop ${the('subscription|membership|direct debit|standing order|free trial')}|unsubscribe from ${A_WORD}(?: ${A_WORD}){0,3}`,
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
		fits: andSoOn(`(?:fill in|fill out|complete) ${things(FORMS)}`),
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
	// Shopping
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
			`(?:${A_WORD} ){1,4}needs? (?:a|an|some|more|new|a new|some new) ${LOOKS}(?:${GROCERIES}|${CLOTHES}|${GOODS})`,
		),
		doneWhen: 'It’s bought',
		startWith: 'Check the size or sort that’s needed',
	},
	{
		fits: whole(GROCERIES),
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
			`(?:hang out|hang up|hang|fold|fold up|put away|put out|bring in) ${things(`${WASHING}|shopping`)}|(?:hang|put|fold|bring) ${the(`${WASHING}|shopping`)} (?:out|up|away|in)`,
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
			`(?:${verbs})(?: up)?(?: (?:under |behind |round )?${things(`${ROOMS}|${FLOORS}|sofa|bed`)})?|do (?:the|some) (?:${verbs})ing`,
		),
		doneWhen: 'There are no bits left on the floor',
		ways: [FEW_MINUTES, WAYS.music],
		movement,
	})),
	{
		fits: andSoOn(
			`change ${the('beds?|sheets|bedding|bed sheets')}|put (?:clean|fresh) sheets on ${the('beds?')}`,
		),
		doneWhen: 'Clean sheets are on the bed',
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
		fits: andSoOn(`(?:clean|clear)(?: out)? ${the('fridge|freezer')}`),
		doneWhen: 'Everything left in it is in date',
		ways: [FEW_MINUTES, WAYS.music],
		startWith: 'Take out anything past its date',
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
			`(?:clean|scrub|wipe|dust|polish)(?: down| out)? ${things(`${ROOMS}|${SURFACES}|sink|bath|shower|taps?|tiles|oven|hob|cooker|microwave|mirrors?|floors?|doors?|cupboards?|high chair|skirting boards?`)}|do (?:the|some) (?:cleaning|dusting)`,
		),
		doneWhen: 'It looks clean when I step back',
		ways: [FEW_MINUTES, WAYS.music, WAYS.help],
		startWith: 'Get a cloth and the spray out',
	},
	{
		fits: andSoOn(`(?:tidy|clear|empty)(?: up| off)? ${things(SURFACES)}`),
		doneWhen: 'I can see the top of it',
		ways: [FEW_MINUTES, WAYS.music, WAYS.help],
		startWith: 'Take away the cups and rubbish',
	},
	{
		fits: andSoOn(
			`(?:tidy(?: up)?|clear(?! (?:out )?.*(?:house|flat)\\b)(?: up| out)?) ${things(`${ROOMS}|floor|toys`)}|tidy up|have a tidy(?: up)?|do (?:the|some) tidying(?: up)?`,
		),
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
			`water ${things('plants?|flowers?|pots?|seeds|seedlings|tomatoes|herbs|hanging baskets?')}`,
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
		fits: andSoOn(
			`(?:put up|hang up|hang|assemble|build|put together) ${things(TO_BUILD)}|put ${the(TO_BUILD)} (?:up|together)`,
		),
		doneWhen: 'It’s up, and the tools are put away',
		ways: [WAYS.help, WAYS.video],
		startWith: 'Lay out the parts and see what’s missing',
	},
	{
		fits: andSoOn(
			`(?:get rid of|throw out|throw away|donate|bin|recycle) ${things(UNWANTED)}|throw ${the(UNWANTED)} (?:out|away)|take ${the(UNWANTED)} to (?:the )?(?:tip|dump|charity shop)`,
		),
		doneWhen: 'It’s out of the house',
		ways: [WAYS.help, WAYS.goingOut],
		startWith: 'Put it by the door, or take a photo if it’s big',
	},
	{
		fits: andSoOn(
			`sell ${things(TO_SELL)}|list ${things(TO_SELL)} (?:on (?:ebay|vinted|gumtree|facebook|facebook marketplace|marketplace)|for sale)`,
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
			`(?:cook|make|prep|prepare|start) (?:${THE}|some |a )?${LOOKS}(?:${DISHES})|cook ${things(`${MEALS}|chicken|fish|rice|potatoes|eggs|sausages|vegetables|veg|food`)}|cook (?:something|anything) (?:${A_WORD} )?for (?:${MEALS})`,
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
		ways: [FEW_MINUTES, WAYS.music, WAYS.someone],
		startWith: 'Get the bag out and put one thing in it',
	},
	{
		fits: withSomeone(`(?:eat|have) (?:some |a |my )?(?:proper |quick )?(?:${MEALS})`),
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
		fits: andSoOn('wash my hair'),
		doneWhen: 'It’s washed and rinsed',
		ways: [WAYS.music],
		movement: 'Turn the water on.',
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
		fits: andSoOn(
			`write (?:${THE}|an? |some )?${LOOKS}(?:essay|blog|blog post|report|story|article|chapter|novel|poem|assignment|dissertation|speech)`,
		),
		movement: 'Write one bad line. It can be fixed later.',
		ways: [FEW_MINUTES, WAYS.outLoud, WAYS.tea],
	},
	{
		fits: whole(
			`(?:check|find out|look up|see) (?:if|whether|when|what time) (?:${THE}|an? )?${LOOKS}(?:${PLACES}|trains?|bus|film|match|class|show|parcel|delivery|car park) (?:is|are|opens?|shuts?|closes?|starts?|finishes|goes|leaves|comes|gets here)(?: (?:open|shut|closed|on|here|due|running))?|find out how much .{2,40} (?:costs?|is|are)|(?:check|look up) ${things('bank balance|balance|weather|forecast|train times|bus times|times|opening times|calendar|diary|timetable|rota|shifts|emails?|messages|post|tyre pressures?|oil|meter|prices?|recipe|route|address|number|phone number')}|(?:compare|look up) (?:${A_WORD} ){0,3}(?:prices|quotes|deals)(?: for .{2,40})?`,
		),
		doneWhen: 'I know the answer',
		ways: [WAYS.tea],
	},
	{
		fits: andSoOn(
			`find an? (?:${A_WORD} )?(?:${WORKERS}|dentist|doctor|gp|vet|garage|hairdresser|therapist|nursery|driving instructor)`,
		),
		doneWhen: 'A name or number is written down',
		ways: [WAYS.askAround, WAYS.online],
		startWith: 'Ask one person who or what they’d pick',
	},
	{
		fits: andSoOn(`(?:find|look for) ${the(LOSABLE)}`),
		doneWhen: 'It’s in my hand',
		ways: [WAYS.help],
		startWith: 'Look in the last place I had it',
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
		fits: andSoOn(`open ${the('post|mail|letters?|envelopes?|parcels?|packages?')}`),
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
			'(?:practi[sc]e|play) (?:(?:the|my|some) )?(?:piano|guitar|violin|cello|drums|flute|clarinet|recorder|trumpet|keyboard|ukulele|scales|spanish|french|german|italian|welsh|driving|parking|lines|speech)|stretch|meditate|do (?:some|my) (?:yoga|stretches|stretching|exercises|physio|physio exercises|pilates|knitting|drawing|colouring|sewing)',
		),
		doneWhen: 'I’ve had one go at it',
		ways: (said) =>
			/yoga|stretch|pilates|exercises|physio|meditate/i.test(said)
				? [WAYS.video, WAYS.oneSong]
				: [FEW_MINUTES, WAYS.someone],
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
const SENT = "It's sent"
const CALLED = 'The call is made'
const SEEN = 'I’ve seen them'
/** Something to send, rather than someone to send it to. */
const TO_SEND = whole(
	`(?:send|email|forward|text)(?: (?:back|off))? ${things('invoices?|forms?|photos?|pictures?|files?|documents?|cv|report|email|emails|message|messages|text|letters?|cards?|invitations?|invites|receipts?|details|address|link|money|parcel|flowers|application|meter readings?|apology|quote|order|essay|homework')}(?: (?:to|for|about|from) .{2,60})?|(?:reply|respond) to ${things('emails?|messages?|texts?|letters?|invitations?|invites?|comments?')}(?: (?:from|about) .{2,60})?|write(?: back)? to (.{2,40}?)(?: about .{2,60})?`,
)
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
	const who = /^pay (.+) back(?: for .{2,40})?$/i.exec(title)?.[1]
	return who !== undefined && isPerson(who)
}

const A_CALL = 'Bring up their number.'
const A_MESSAGE = 'Open a message to them and write “Hi”.'

const help = (doneWhen: string, movement: string | null = null): TaskHelp => ({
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
const knownAs = (plain: string) => KNOWN.find(({ fits }) => fits.test(plain))

/** Other ways to do this, for after it has failed. Null if it's nothing Nudge knows. */
export function waysFor(title: string): WayOn[] | null {
	const plain = plainly(title)
	const sent = TO_SEND.exec(plain)
	if (sent) return !sent[1] || isPerson(sent[1]) ? [WAYS.oneLine, WAYS.breakfast] : []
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
	if (isHard(title)) return null
	const plain = plainly(title)
	const sent = TO_SEND.exec(plain)
	if (sent && (!sent[1] || isPerson(sent[1]))) return help(SENT)
	const said = TO_SAY.exec(plain)?.[1]
	if (said) return isToSomeone(said) ? help(SAID) : null
	if (isPayingBack(plain)) return help(PAID, TO_PAY)
	const known = knownAs(plain)
	if (!known) return isAVisit(plain) ? help(SEEN) : null
	return {
		doneWhen: known.doneWhen ?? null,
		startWith: known.startWith ?? null,
		movement: known.movement ?? null,
	}
}

/** Every line here that Nudge can show, for checking that it's all plain English. */
export const allHelpText = (): string[] => [
	...KNOWN.flatMap(({ doneWhen, startWith, movement }) => [doneWhen, startWith, movement]).filter(
		(words) => words != null,
	),
	...[SAID, SENT, CALLED, SEEN, PAID, TO_PAY, A_CALL, A_MESSAGE],
]

/** What Nudge used to guess. It's still in what people saved back then. */
const RETIRED = ['I’ve had it or taken it', 'It’s where it should be']
const OURS = new Set([...allHelpText(), ...RETIRED])
/** Whether these are Nudge's own words for a small thing, from now or from before. */
export const isHelpText = (words: string) => OURS.has(words)
