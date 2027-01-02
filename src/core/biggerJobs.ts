import { ROOMS } from './everydayThings'
import { names } from './phrases'
import { about, alone, OURS, type Playbook, SORT, SORT_OF, step, toDo } from './playbook'

/** Bigger jobs Nudge knows, with a sign of being done and small steps (see playbook.ts). */

/** Someone comes to look at these, so a photo is a real first step. */
const BUILT_IN =
	'taps?|toilet|cistern|sink|bath|shower|radiators?|boiler|heating|roof|gutters?|drains?|pipes?|windows?|doors?|fence|gate|washing machine|dishwasher|oven|cooker|extractor fan'
/** Sorting one of these out could as well mean throwing old food away. */
const FIXABLE = `${BUILT_IN}|fridge|freezer`
/** What you'd ring up to get a time for. */
const HEALTH_VISITS =
	"dentists?|doctors?|doctor's|gp|hygienist|opticians?|eye test|hearing test|smear test|smear|blood test|vets?|vaccinations?|vaccines?|counselling|counsellor|therapy|therapist|contact lenses"

const CLEAR_A_SURFACE = step('Put on a song and clear one surface', 5, 'One surface is clear')

/** Bigger jobs that would otherwise look like one quick thing: "reply to all my emails". */
export const BIGGER_THAN_THEY_LOOK: Playbook[] = [
	{
		kind: 'job',
		fits: toDo(
			`(?:reply to|answer|respond to|catch up (?:on|with)|deal with|go through|sort(?: out)?|sort through|clear|tackle)(?: (?:all|every one of))?(?: (?:my|the|our|these|those))?(?: (?:work|unread|old))? (?:emails|inbox|messages|texts)|(?:reply to|answer) everyone|sort (?:out )?my email`,
		),
		sign: 'Nothing that matters is waiting for a reply',
		steps: () => [
			alone('Reply to the one message that matters most', 5, 'One reply is sent'),
			step('Archive everything older than a month', 5, 'The old ones are out of the way'),
		],
		again: () => [alone('Reply to one more message', 5, 'One more reply is sent')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:book|plan|sort(?: out)?|organi[sz]e|arrange) ${OURS}${SORT_OF}(?:holidays?|trip|weekend away|honeymoon|getaway)(?: (?:to|with) [^,;:]{1,40})?`,
		),
		sign: 'It’s booked, and I know the dates',
		steps: () => [
			step('Write down the dates I could go', 5, 'The dates are written down'),
			step('Save three places I like the look of', 10, 'Three are saved'),
			step('Look up the price of one of them', 10, 'The price is written down'),
		],
		again: () => [step('Book one part of it', 15, 'I have a booking number')],
	},
	{
		kind: 'job',
		fits: toDo(
			"(?:my )?(?:[\\p{L}-]+ and )?[\\p{L}-]+(?:'s|s') (?:[\\p{L}\\d]+ )?(?:birthday|anniversary|leaving do)",
		),
		sign: 'There’s a card or a present ready to give',
		steps: () => [
			step('Write down three things they’d like', 5, 'Three things are written down'),
			step('Buy a card or one of those things', 15, 'It’s bought'),
		],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:(?:buy|get|sort(?: out)?|order|find|do|choose)(?: all)? )?(?:(?:the|my|our|some) )?(?:(?:christmas|birthday|wedding|eid|diwali) )?(?:presents|gifts)`,
		),
		sign: 'There’s something for everyone on the list',
		steps: () => [
			step('Write down who I’m buying for', 5, 'The names are written down'),
			step('Write one idea next to each name', 10, 'Each name has an idea'),
		],
		again: () => [step('Buy one of the presents', 10, 'One more is bought')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:plan|organi[sz]e|sort(?: out)?|host|do) ${OURS}(?:christmas|eid|diwali|easter|new year|(?:christmas|birthday|easter|big|family|sunday) (?:dinner|lunch|meal))`,
		),
		sign: 'Everyone has eaten, and had a nice time',
		steps: () => [
			step('Write down who’s coming', 5, 'The names are written down'),
			step('Write down what we’ll eat', 5, 'It’s written down'),
			step('Buy or order one thing off that list', 15, 'One thing is bought'),
		],
		again: () => [step('Sort out one more thing for the day', 10, 'One more thing is settled')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:plan|organi[sz]e|sort(?: out)?|arrange|host|throw) (?:(?:a|an|the|my|our|[\\p{L}-]+'s) )?${SORT_OF}(?:party|wedding|event|reunion|christening|baby shower|stag do|hen do|barbecue)(?: (?:for|with) [^,;:]{1,40})?`,
		),
		sign: 'Everyone knows when and where it is',
		steps: () => [
			step('Write down who should be there', 5, 'The names are written down'),
			step('Pick two dates that could work', 5, 'Two dates are written down'),
			step('Ask one place whether it’s free', 10, 'I’ve asked'),
		],
		again: () => [step('Sort out one more thing for the day', 10, 'One more thing is settled')],
	},
	{
		kind: 'job',
		fits: toDo(
			"(?:(?:renew|apply for|get|replace|sort(?: out)?) )?(?:(?:my|our|a|the|[\\p{L}-]+'s) )?(?:new )?(?:passports?|driving licen[cs]e|visa)(?: renewed)?",
		),
		sign: 'The new one is in my hand',
		steps: (title) => [
			/visa/i.test(title)
				? step('Look up which visa I need', 10, 'Its name and price are written down')
				: step('Find the old one and check its date', 5, 'I know when it runs out'),
			step('Take a photo against a plain wall', 10, 'One photo looks right'),
			step('Open the form on the government website', 5, 'The form is on my screen'),
		],
		again: () => [step('Fill in the next page of the form', 10, 'One more page is filled in')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:update|write|do|finish|sort(?: out)?|redo|fix) ${OURS}${SORT_OF}(?:cv|resume|linkedin)|(?:my )?cv`,
		),
		sign: 'It’s up to date and saved',
		steps: () => [
			alone('Open my CV and read it through once', 5, 'I’ve read to the end'),
			alone('Add what I do now to my CV', 10, 'It says what I do now'),
			alone('Take one old thing out of my CV', 5, 'It’s one thing shorter'),
		],
		again: () => [alone('Tidy one more part of my CV', 10, 'One more part reads well')],
	},
	{
		kind: 'job',
		fits: toDo(
			`apply (?:for|to) [^,;:]{2,60}|sign up (?:for|to) [^,;:]{2,60}|register (?:for|with|to) [^,;:]{2,60}|claim (?:back )?${OURS}${SORT_OF}(?:expenses|refund|insurance|compensation|tax back|mileage)|appeal (?:the|my|a|this) ${SORT_OF}(?:fine|ticket|decision)|switch ${OURS}${SORT_OF}(?:supplier|provider|broadband|energy|bank|banks|bank account|phone contract)`,
		),
		sign: 'It’s sent, and I have a message saying so',
		steps: () => [
			step('Find the form and read what it asks for', 5, 'I know what I need to have ready'),
			step('Put what it asks for in one place', 10, 'It’s all in one place'),
		],
		again: () => [step('Fill in the next part of the form', 10, 'One more part is filled in')],
	},
	{
		kind: 'job',
		fits: toDo(
			'(?:move|moving) (?:house|home|flat|out(?: of (?:the|my|our|this) (?:flat|house))?|in)(?: with [^,;:]{1,40})?|(?:the )?house move|pack up the (?:house|flat)',
		),
		sign: 'Everything is in the new place',
		steps: () => [
			step('Pack one box of things I rarely use', 15, 'One box is taped up'),
			step('Write down who needs the new address', 10, 'The names are written down'),
			step('Ask one moving firm for a price', 10, 'I’ve asked'),
		],
		again: () => [step('Pack one more box', 15, 'One more box is taped up')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:paint|decorate|redecorate|wallpaper|do up) ${OURS}${SORT_OF}${names(`${ROOMS}|walls?|ceiling|fence|shed|front door|doors?|nursery`)}`,
		),
		sign: 'It’s dry, and everything is back in its place',
		steps: () => [
			step('Measure it and write the numbers down', 10, 'The numbers are written down'),
			step('Pick two colours I like', 10, 'Two are picked'),
			step('Move the small things out of the way', 10, 'There’s room to work'),
		],
		again: () => [step('Do one wall or one side', 20, 'One more part is done')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:fill in|fill out|complete) (?:(?:the|my|our|a|an|this|that) )?${SORT_OF}(?:forms?|applications?)`,
		),
		sign: 'It’s sent',
		steps: () => [step('Fill in just the first page', 10, 'The first page is filled in')],
		again: () => [step('Fill in the next page', 10, 'One more page is filled in')],
	},
]

/** Any other bigger jobs, known by a whole phrase, once it's clear it isn't a goal or one quick thing. */
export const JOBS: Playbook[] = [
	{
		kind: 'job',
		fits: toDo(
			"(?:i'm|im|i am|i feel)(?: (?:so|really|very|a bit|just))? (?:worried|stressed|anxious|nervous|overwhelmed|stuck|fed up|behind|lost|lonely|sad|unhappy|miserable)(?: (?:about|with|by|at|in) [^,;:]{1,60})?|i hate (?:my|this) [^,;:]{2,40}",
		),
		sign: 'It feels lighter than it did',
		steps: () => [
			step('Write down what’s bothering me most', 5, 'It’s on paper, not in my head'),
			step('Tell one person about it', 5, 'One person knows'),
		],
		again: () => [step('Do one small thing about it', 10, 'One small thing is different')],
	},
	{
		kind: 'job',
		fits: toDo(
			'(?:find|look for|look at|get|rent|view|search for) (?:a|another|somewhere) (?:[\\p{L}\\d-]+ ){0,2}(?:flat|house|bungalow|place to live|to live)|find somewhere to live|(?:flat|house)[- ]hunt(?:ing)?|(?:a )?new (?:flat|house)',
		),
		sign: 'I have the keys',
		steps: () => [
			step('Write down three things it must have', 5, 'Three are written down'),
			step('Write down the most I can pay each month', 5, 'The number is written down'),
			step('Save one advert I like', 10, 'One is saved'),
			step('Ask to see one place', 10, 'I’ve asked'),
		],
		again: () => [step('Look through today’s new adverts', 10, 'I’ve seen what’s new')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:(?:${SORT}|file|submit) )?${OURS}(?:tax return|taxes|tax|self[- ]assessment|paye tax|paye)(?: out)?`,
		),
		sign: 'It’s sent, and I know what I owe',
		steps: (title) => [
			about(
				title,
				5,
				'It’s all in one pile or folder',
				(thing) => `Find where the paperwork for ${thing} is`,
				'Find the paperwork',
			),
			step('Log in to the tax website', 5, 'I’m logged in'),
			step('Write down what I earned that year', 10, 'The number is written down'),
		],
		again: () => [step('Fill in the next page of the form', 15, 'One more page is filled in')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:${SORT}|make|write|set) (?:a |${OURS})${SORT_OF}(?:budget|finances|money)(?: out)?|(?:my |our )?(?:budget|finances)`,
		),
		sign: 'I know what comes in, what goes out and what’s left',
		steps: () => [
			step('Open my bank app and write down today’s balance', 5, 'The number is written down'),
			step('Write down what I have to pay each month', 10, 'They’re in one list'),
			step('Find one thing I pay for and don’t use', 10, 'One is found, or there aren’t any'),
		],
		again: () => [step('Check the balance against the list', 5, 'I know what’s left')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:(?:${SORT}|pay) )?${OURS}(?:(?:gas|electric|electricity|energy|water|phone|broadband|internet|council tax|heating|credit card) )?(?:bills?|council tax|rent|parking (?:ticket|fine))(?: out)?`,
		),
		sign: 'It’s paid or sent, and nothing is owed',
		steps: () => [
			step('Find the letter or email about it', 5, 'It’s in front of me'),
			step('Write down the amount and the last day for it', 2, 'Both are written down'),
			step('Pay it, send it or ring them', 10, 'The payment, form or call has gone through'),
		],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:(?:sort(?: out)?|arrange|make|get|book|chase(?: up)?|deal with) )?(?:(?:the|my|our|an?) )?${names(HEALTH_VISITS)}(?: appointment)?(?: (?:sorted|booked))?`,
		),
		sign: 'I have a day and a time for it',
		steps: () => [
			step('Find the phone number or booking page', 2, 'It’s in front of me'),
			step('Write down what I want to say or ask', 5, 'It’s written in a few words'),
			step('Make the call or booking', 10, 'I have a day and a time'),
		],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:${SORT} )?(?:(?:the|my|our|a|an|that|this) )?${SORT_OF}(?:form|application)|(?:there'?s|i(?:'ve)? (?:have|got)) an? ${SORT_OF}form(?: to (?:do|sign|fill in))?`,
		),
		sign: 'It’s filled in and handed over',
		steps: () => [
			step('Find it and put it where I’ll see it', 5, 'It’s where I’ll see it'),
			step('Fill in just the first part', 10, 'The first part is filled in'),
		],
		again: () => [step('Fill in the next part', 10, 'One more part is filled in')],
	},
	{
		kind: 'job',
		fits: toDo(
			'(?:write|make|send|put in) (?:a|the|my) complaint(?: (?:to|about) [^,;:]{2,60})?|complain (?:to|about) [^,;:]{2,60}',
		),
		sign: 'It’s sent, and I’ve kept a copy',
		steps: () => [
			step('Write down what went wrong', 5, 'It’s written in a few words'),
			step('Find out where to send it', 5, 'I know where it goes'),
			step('Say what would put it right, and send it', 10, 'It’s sent'),
		],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:make|build|finish|fix|update|work on|carry on with|start|do|sort(?: out)?|create|design) (?:(?:the|my|our|a|an|this|that) )?${SORT_OF}(?:website|app|portfolio|prototype|blog)|(?:my |the |our )?(?:website|portfolio)`,
		),
		sign: 'Someone else can open it and use it',
		steps: (title) =>
			/^(?:finish|fix|update|work on|carry on)\b/i.test(title)
				? [
						about(
							title,
							5,
							'I know what’s next',
							(thing) => `Open ${thing} and read where I left off`,
							'Open it and read where I left off',
						),
						step('Write down the next three small changes', 10, 'Three are written down'),
					]
				: [
						step('Write down the three parts it needs most', 5, 'Three are written down'),
						step('Draw the first page on paper', 10, 'There’s a drawing'),
					],
		again: () => [
			step('Do the smallest thing left on it', 15, 'One thing works that didn’t before'),
		],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:${SORT}|weed) ${OURS}${SORT_OF}(?:garden|allotment|back yard)(?: out)?|(?:(?:the|my|our) )?(?:garden|gardening|allotment)|the garden(?: is|'s) (?:a mess|a jungle|overgrown)`,
		),
		sign: 'The ground is clear and I can sit out there',
		steps: () => [
			step('Fill one bag with weeds or leaves', 10, 'One bag is full'),
			step('Cut back one plant', 10, 'One plant is cut back'),
			step('Write down what to buy for it', 5, 'The list is written'),
		],
		again: () => [step('Clear one more corner of it', 10, 'One more corner is clear')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:${SORT}|sort through|back up) ${OURS}${SORT_OF}(?:photos|pictures|files|downloads|folders|desktop)(?: out)?`,
		),
		sign: 'I can find what I want in a minute',
		steps: () => [
			step('Delete ten I don’t want', 5, 'Ten are gone'),
			step('Make one folder and put five in it', 5, 'Five are in the folder'),
		],
		again: () => [step('Delete or move ten more', 5, 'Ten more are sorted')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:(?:the|my|our) )?${names(`${FIXABLE}|car|van|bike`)}(?: is|'s| keeps|s)? (?:making (?:a|an|this|that) (?:[\\p{L}-]+ ){0,2}noise|rattling|squeaking)|there(?: is|'s) a (?:[\\p{L}-]+ ){0,2}noise (?:in|from|under|coming from) the ${names(`${FIXABLE}|car|van`)}|warning light on the (?:car|van|dashboard)`,
		),
		sign: 'I know what it was, and it’s stopped',
		steps: () => [
			step('Write down when it happens and what it’s like', 5, 'It’s written in a few words'),
			step('Ask one person what it could be', 5, 'I’ve asked one person'),
			step('Book someone to look at it', 10, 'I have a day and a time'),
		],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:(?:the|my|our) )?(?:phone|tablet|laptop)(?: screen)?(?: is|'s| has)? (?:cracked|broken|smashed)|(?:cracked|broken|smashed) (?:phone|tablet|laptop)(?: screen)?`,
		),
		sign: 'It works, or I have another one',
		steps: () => [
			step('Look up what a repair would cost', 10, 'One price is written down'),
			step('Book the repair, or pick another one', 10, 'I know what’s happening and when'),
		],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:(?:the|my|our) )?(?:[\\p{L}-]+ )?${names(FIXABLE)}(?: (?:is|are|has|keeps?)|'s)? (?:leaking|dripping|broken|blocked|cracked|not working|stopped working|broken down)|(?:leaking|dripping|broken|blocked) ${names(FIXABLE)}|(?:do something about|sort(?: out)?|deal with|fix|get) (?:the|that|this|our|my) (?:[\\p{L}-]+ ){0,2}${names(`${BUILT_IN}|damp|mould|leak|drip`)}(?: (?:out|sorted|fixed|looked at))?|(?:do something about|fix|get) (?:the|that|this|our|my) (?:[\\p{L}-]+ ){0,2}${names('fridge|freezer')}(?: (?:out|sorted|fixed|looked at))?|(?:the )?(?:damp|mould)`,
		),
		sign: 'It’s fixed, and it has stayed fixed',
		steps: () => [
			step('Take a photo of the problem', 2, 'There’s a photo on my phone'),
			step('Write down one person who could fix it', 10, 'A name and number are written down'),
			step('Send them the photo and ask for a price', 5, 'The message is sent'),
		],
		again: () => [step('Chase it up once', 5, 'I’ve asked where it’s got to')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:revise|study)(?: for (?:(?:the|my|an?) )?${SORT_OF}(?:exams?|tests?|finals|mocks|gcses|a[- ]levels))?|(?:(?:do|start|finish) )?(?:some |my |the )?(?:revision|revising)|learn (?:my|the|these|this) (?:[\\p{L}-]+ )?(?:spellings|times tables?|lines|words|part|rules|highway code)`,
		),
		sign: 'I can do it without looking',
		steps: () => [
			step('Write down the parts I need to know', 5, 'The list is written'),
			step('Go over the first part, then say it without looking', 10, 'I’ve said it once'),
		],
		again: () => [step('Go over one more part', 10, 'I can say it without looking')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:(?:${SORT}|help with) )?(?:(?:the|my|our|some) )?${SORT_OF}(?:homework|coursework)`,
		),
		sign: 'It’s finished and handed in',
		steps: () => [
			step('Get it out and read what it asks for', 5, 'I know what it asks for'),
			step('Do just the first question or part', 10, 'The first part is done'),
		],
		again: () => [step('Do the next part of it', 10, 'One more part is done')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:write|draft|finish(?: writing)?|start|do|work on|carry on with|edit) (?:(?:the|my|our|a|an|this|that) )?${SORT_OF}(?:essay|report|slides|article|thesis|dissertation|chapter|newsletter|proposal|speech|presentation|assignment|personal statement|business plan|blog post)`,
		),
		sign: 'It’s finished, from start to end',
		steps: (title) =>
			/^(?:finish|carry on)\b/i.test(title)
				? [
						step('Open it and read the last bit I wrote', 5, 'I know where I got to'),
						step('Write one more paragraph, badly on purpose', 10, 'One more paragraph exists'),
					]
				: [
						about(
							title,
							2,
							'There’s a title on the page',
							(thing) => `Open a blank page and give ${thing} a title`,
							'Open a blank page and write a title',
						),
						step('Write three bullet points, badly on purpose', 10, 'Three points are on the page'),
						step('Write the messiest possible first paragraph', 15, 'One paragraph exists'),
					],
		again: () => [step('Write the next bit, as rough as I like', 15, 'One more paragraph exists')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:sort(?: out)?|do|tidy(?: up)?|clear(?: out| up)?|clean(?: out)?|organi[sz]e|declutter|blitz|empty) ${OURS}${SORT_OF}(?:garage|loft|attic|shed|spare room|cellar|basement|conservatory|utility room|store ?room)(?: out)?`,
		),
		sign: 'What’s left is there on purpose, and easy to get at',
		steps: () => [
			CLEAR_A_SURFACE,
			step('Fill one bag with things to throw away', 10, 'One bag is full and by the door'),
			step('Put three things for charity in a box', 5, 'Three things are in the box'),
		],
		again: () => [step('Clear one more shelf or corner', 10, 'One more is clear')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:sort(?: out| through)?|do|tidy(?: up)?|clear(?: out)?|clean(?: out)?|go through|organi[sz]e|declutter|empty) ${OURS}${SORT_OF}(?:wardrobes?|cupboards?|drawers?|clothes|toys|boxes|bookcase|shelves|pantry)(?: out)?|declutter|have a clear ?out`,
		),
		sign: 'What’s left is there on purpose, and easy to get at',
		steps: () => [
			step('Take out one thing I don’t need', 2, 'One thing is out'),
			step('Put three things for charity in a box', 5, 'Three things are in the box'),
			step('Fill one bag with things to throw away', 10, 'One bag is full and by the door'),
		],
		again: () => [step('Clear one more shelf or corner', 10, 'One more is clear')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:${SORT}|go through|catch up (?:on|with)) ${OURS}${SORT_OF}(?:paperwork|filing|(?:pile|stack|mountain) of (?:paperwork|papers|post|letters|paper))(?: out)?|(?:(?:the|my|our) )?(?:paperwork|filing)`,
		),
		sign: 'The pile is gone',
		steps: () => [
			step('Put it all in one pile', 5, 'It’s all in one pile'),
			step('Deal with just the top one', 10, 'The pile is one smaller'),
		],
		again: () => [step('Deal with the next one down', 10, 'The pile is one smaller')],
	},
	{
		kind: 'job',
		fits: toDo(
			`(?:sort(?: out)?|do|tidy(?: up)?|clean(?: up)?|clear(?: up)?|blitz|declutter) ${OURS}(?:whole )?${names(ROOMS)}(?: (?:out|up))?|(?:(?:the|my|our) )?${names(ROOMS)}(?: is|'s)(?: such| in)? (?:a|such a) (?:tip|mess|state|pigsty)|(?:the|my|our) ${names(ROOMS)}(?: is|'s) (?:messy|filthy|disgusting)|(?:do )?(?:the |some )?(?:cleaning|tidying|housework)|(?:do )?a (?:big|spring|deep) clean|spring clean(?: ${OURS}(?:house|flat))?`,
		),
		sign: 'It looks clear when I walk in',
		steps: () => [
			CLEAR_A_SURFACE,
			step('Fill one bag with rubbish', 5, 'One bag is tied up and by the door'),
			step('Do one small corner and stop there', 10, 'One corner is done'),
		],
		again: () => [step('Do one more corner', 10, 'One more corner is done')],
	},
]
