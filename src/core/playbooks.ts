import type { GoalKind } from './types'
import { couldBeIn } from './writeOut'

/**
 * Nudge's own ideas for bigger things: the sign that you've got there, and small first steps you
 * could see someone doing. Used when the AI is off, and when its own ideas run out. All of this text
 * is shown to people, so it follows the plain-English rule.
 */

export interface Step {
	title: string
	minutes: number
	/** What you'd see when it's finished. */
	doneWhen: string
	/** It makes sense by itself on a note, without the bigger thing's name above it. */
	standsAlone?: true
}

interface Playbook {
	kind: Exclude<GoalKind, 'task'>
	matches: RegExp
	/** What you'd see once the whole thing is there. */
	sign: string | ((title: string) => string)
	/** In the order that makes sense. */
	steps: (title: string) => Step[]
	/** What keeps it moving once those are done. Without any, the last step may well finish it. */
	again?: (title: string) => Step[]
}

const step = (title: string, minutes: number, doneWhen: string): Step => ({
	title,
	minutes,
	doneWhen,
})
const alone = (title: string, minutes: number, doneWhen: string): Step => ({
	...step(title, minutes, doneWhen),
	standsAlone: true,
})

const TAKES_A_THING = /^(?:sort out|sort|do|finish|start|clean|tidy|organi[sz]e|fix|write|plan)\s+/i
const POINTS_AT_A_THING = /^(?:my|our|the|this|that|these|those|his|her|their)$/i
/** Any of these after the first word means there is more to it than the name of one thing. */
const MORE_THAN_A_THING =
	/^(?:my|our|the|this|that|these|those|his|her|their|your|a|an|i|me|you|he|she|we|they|it|him|them|us|and|or|but|so|to|of|at|in|on|by|for|from|with|about|into|before|after|until|while|if|whether|because|which|who|what|when|where|how|up|out|off|down|away|over|back|again|soon|now|later|properly|together|online|first|asap|is|are|was|has|have)$/i
const MOST_WORDS = 5

/**
 * The thing a goal is about, if its own words are sure to read well inside a suggestion: "Sort out
 * my taxes" is about "my taxes". Null for anything else, such as "Ask the neighbours whether they
 * want it", so that a suggestion says "it" rather than something clumsy or cut off.
 */
function thingIn(title: string): string | null {
	const verb = TAKES_A_THING.exec(title)?.[0]
	if (!verb) return null
	const thing = title.slice(verb.length).trim()
	const [first = '', ...rest] = thing.split(/\s+/)
	// One word by itself can only be a thing after "sort out": "Finish reading" isn't.
	if (!rest.length)
		return /^sort out\s/i.test(verb) && !MORE_THAN_A_THING.test(first) ? thing : null
	const isOneThing =
		POINTS_AT_A_THING.test(first) &&
		rest.length < MOST_WORDS &&
		!/[,;:.!?()]/.test(thing) &&
		!rest.some((word) => MORE_THAN_A_THING.test(word))
	return isOneThing ? thing.charAt(0).toLowerCase() + thing.slice(1) : null
}

/** A step with the goal's own thing in it, which then stands alone, or worded without one. */
function about(
	title: string,
	minutes: number,
	doneWhen: string,
	withThing: (thing: string) => string,
	without: string,
): Step {
	const thing = thingIn(title)
	return thing ? alone(withThing(thing), minutes, doneWhen) : step(without, minutes, doneWhen)
}

const LANGUAGE =
	/\b(sign language|BSL|Spanish|French|German|Italian|Portuguese|Welsh|Irish|Gaelic|Dutch|Polish|Swedish|Norwegian|Danish|Greek|Turkish|Arabic|Hebrew|Hindi|Urdu|Punjabi|Bengali|Japanese|Korean|Chinese|Mandarin|Cantonese|Russian|Ukrainian|Latin|English)\b/i
const INSTRUMENT =
	/\b(guitar|piano|keyboard|drums|violin|ukulele|bass|flute|saxophone|sax|cello|trumpet|clarinet|harmonica|recorder)\b/i

const wordIn = (title: string, words: RegExp, otherwise: string) =>
	words.exec(title)?.[1] ?? otherwise

/** Longer than this, what someone wants to learn no longer fits inside a step. */
const LONGEST_SKILL = 25
/** Where the skill ends: "swim by summer", "juggle so I can show the kids". */
const AFTER_THE_SKILL =
	/\s+(?:by|before|this|next|in|for|so|because|with|properly|again|until|and)\b.*$/i

/** "how to swim" from "Learn to swim by summer", or "about pottery" from "Learn pottery". */
function skillIn(title: string): string {
	const [, to, said = ''] = /^learn\s+(how to\s+|to\s+)?(.+)$/i.exec(title) ?? []
	const skill = said.replace(AFTER_THE_SKILL, '')
	if (!skill || skill.length > LONGEST_SKILL) return 'for beginners'
	return to ? `on how to ${skill}` : `about ${skill}`
}

const WALK = alone('Go for a 10-minute walk', 10, 'I’ve been out and come back')

/** Something to do again and again, and nothing else: "start painting", not "start painting the fence". */
const HABIT =
	/^(?:start|try|take up|get (?:back )?into|do more) (?!being|having|getting|going|feeling|living|using|eating|dating|spending|sleeping|packing)(\w+ing)(?= (?:again|more|regularly|properly|every|for ages|because|so (?:i|that)|by|this|in)\b|$)/i

/** What someone wants to get to, over weeks or months. These only match how a wish begins. */
const GOALS: Playbook[] = [
	{
		kind: 'goal',
		matches: new RegExp(
			`^(?:learn|improve|practi[sc]e|speak|get better at|brush up)\\b.*${LANGUAGE.source}|^learn a (?:new |foreign )?language`,
			'i',
		),
		sign: (title) => `I can have a short chat in ${wordIn(title, LANGUAGE, 'it')}`,
		steps: (title) => {
			const language = wordIn(title, LANGUAGE, 'language')
			return [
				alone(`Do one 5-minute ${language} lesson`, 5, 'One lesson is finished'),
				alone(`Learn three ${language} words I’d really use`, 5, 'I can say them without looking'),
				alone(`Watch one short ${language} video`, 5, 'I’ve watched it to the end'),
			]
		},
		again: (title) => {
			const language = wordIn(title, LANGUAGE, 'language')
			return [
				alone(`Do another 5-minute ${language} lesson`, 5, 'One more lesson is finished'),
				alone(`Say five ${language} words out loud`, 2, 'I’ve said all five'),
			]
		},
	},
	{
		kind: 'goal',
		matches: new RegExp(
			`^(?:learn|play|practi[sc]e|get better at|take up)\\b.*${INSTRUMENT.source}`,
			'i',
		),
		sign: 'I can play one song all the way through',
		steps: (title) => {
			const instrument = wordIn(title, INSTRUMENT, 'it')
			return [
				alone(`Play the ${instrument} for five minutes`, 5, 'I’ve played for five minutes'),
				alone(`Pick one easy song to learn on the ${instrument}`, 5, 'One song is picked'),
				alone(`Play the first line of one ${instrument} song, slowly`, 10, 'I’ve played it once'),
			]
		},
		again: (title) => [
			alone(
				`Play the ${wordIn(title, INSTRUMENT, 'it')} for ten minutes`,
				10,
				'I’ve played for ten minutes',
			),
		],
	},
	{
		kind: 'goal',
		matches: /^(?:learn (?:how )?to drive|pass my driving test|get my driving licen[cs]e)\b/i,
		sign: 'I’ve passed my driving test',
		steps: () => [
			alone('Find my provisional licence and check its date', 5, 'I know whether it’s in date'),
			alone('Write down two driving teachers nearby', 10, 'Two names and prices are written down'),
			alone('Message one driving teacher about lessons', 5, 'The message is sent'),
		],
		again: () => [
			alone('Answer ten driving theory questions', 10, 'Ten are answered, right or wrong'),
		],
	},
	{
		kind: 'goal',
		matches: /^(?:learn (?:how )?to cook|get better at cooking|cook more)\b/i,
		sign: 'I can cook three meals without looking them up',
		steps: () => [
			alone('Pick one easy recipe to try', 5, 'One recipe is picked'),
			alone('Write the shopping list for one easy recipe', 5, 'The list is written'),
			alone('Cook one easy recipe', 30, 'It’s on a plate'),
		],
		again: () => [
			alone('Cook one easy meal', 30, 'It’s on a plate'),
			alone('Pick another easy recipe to try', 5, 'One recipe is picked'),
		],
	},
	{
		kind: 'goal',
		matches: /^learn (?!(?:my|the|this|these|that|our)\b)/i,
		sign: 'I can do a bit of it without any help',
		steps: (title) => [
			alone(`Watch one short video ${skillIn(title)}`, 10, 'I’ve watched it to the end'),
			alone('Find one beginners’ class or lesson', 10, 'One is saved or written down'),
			alone('Try the very first bit of it myself', 10, 'I’ve had one go'),
		],
		again: () => [alone('Spend ten minutes practising', 10, 'I’ve practised for ten minutes')],
	},
	{
		kind: 'goal',
		matches:
			/^(?:start running|get (?:back )?into running|(?:run|do|finish|train for) .*(?:marathon|\b\d+ ?k\b|couch to 5k|park ?run|race))/i,
		sign: 'I’ve run the whole distance',
		steps: () => [
			alone('Put my running shoes by the door', 2, 'They’re by the door'),
			alone('Walk and jog for ten minutes', 10, 'I’ve been out and come back'),
			alone('Pick a run to aim for and write down its date', 5, 'The date is written down'),
		],
		again: () => [
			alone('Go for a short run, as slow as I like', 20, 'I’ve been out and come back'),
			alone('Put my running things out for tomorrow', 2, 'They’re by the door'),
		],
	},
	{
		kind: 'goal',
		matches:
			/^(?:lose (?:some |a bit of )?weight|lose (?:a|an|half a|one|two|three|four|\d+) ?(?:stone|st|kg|kilos?|pounds?|lbs?)\b|slim down)/i,
		sign: (title) => {
			const amount =
				/^lose ((?:half a|a|one|two|three|four|\d+) ?(?:stone|st|kg|kilos?|pounds?|lbs?))\b/i.exec(
					title,
				)?.[1]
			return amount ? `I’ve lost ${amount.toLowerCase()}` : 'My clothes feel more comfortable'
		},
		steps: () => [
			alone('Write down one easy meal that’s good for me', 5, 'One meal is written down'),
			WALK,
			alone('Plan tomorrow’s lunch', 5, 'Tomorrow’s lunch is decided'),
		],
		again: () => [WALK, alone('Plan tomorrow’s lunch', 5, 'Tomorrow’s lunch is decided')],
	},
	{
		kind: 'goal',
		matches:
			/^(?:get|be|become|feel|stay|keep)\b.*\b(?:fit|fitter|stronger|in shape|active)\b|^(?:exercise|move|work out) more\b|^start exercising\b/i,
		sign: 'I can climb the stairs without getting out of breath',
		steps: () => [
			alone('Go once round the block', 10, 'I’ve been out and come back'),
			alone('Put my trainers by the door', 2, 'They’re by the door'),
			alone('Do five minutes of stretching', 5, 'I’ve stretched for five minutes'),
		],
		again: () => [
			WALK,
			alone('Do five minutes of stretching', 5, 'I’ve stretched for five minutes'),
		],
	},
	{
		kind: 'goal',
		matches:
			/^(?:(?:be|get|become|feel|live)\b.*\bhealth(?:y|ier)\b|(?:start )?eat(?:ing)? (?:better|well|health|more|less)|drink more water|(?:be|get) vegetarian|look after myself)/i,
		sign: (title) =>
			/drink/i.test(title)
				? 'I finish a bottle of water most days'
				: 'Most days have a proper meal and a bit of fresh air in them',
		steps: (title) => {
			const water = alone('Fill a water bottle and put it where I sit', 2, 'It’s where I sit')
			const veg = alone('Put some fruit or veg on the next plate', 5, 'It’s on the plate')
			return /drink/i.test(title) ? [water, veg, WALK] : [veg, WALK, water]
		},
		again: () => [WALK, alone('Put some fruit or veg on the next plate', 5, 'It’s on the plate')],
	},
	{
		kind: 'goal',
		matches:
			/^(?:sleep (?:better|more|earlier)|(?:get|have) (?:more|better) sleep|go to bed earlier|fix my sleep|(?:i )?can['’]?t sleep)/i,
		sign: 'I wake up rested most mornings',
		steps: () => [
			alone('Put my phone charger outside the bedroom', 2, 'The charger is in another room'),
			alone('Write down a time to turn the screens off', 2, 'The time is written down'),
			alone('Put out what I need for the morning', 5, 'It’s all in one place'),
		],
		again: () => [
			alone('Turn the screens off half an hour before bed', 5, 'The screens are off'),
			alone('Put out what I need for the morning', 5, 'It’s all in one place'),
		],
	},
	{
		kind: 'goal',
		matches:
			/^(?:quit|stop|give up|cut down(?: on)?|pack in)\b.*\b(?:smoking|vaping|cigarettes|fags|the vape|drinking|alcohol)\b|^drink less(?! coffee)/i,
		sign: (title) =>
			/^(?:cut|drink)/i.test(title)
				? 'I’ve gone a whole month the way I wanted'
				: 'I’ve gone a whole month without',
		steps: (title) => [
			alone(
				`Find the free NHS help for ${/drink|alcohol/i.test(title) ? 'drinking less' : 'stopping smoking'}`,
				5,
				'The page or number is saved',
			),
			alone('Write down the times of day it’s hardest', 5, 'The times are written down'),
			alone('Tell one person what I’m trying to do', 5, 'One person knows'),
		],
		again: () => [
			alone('Swap the next one for a five-minute walk', 5, 'I’ve been out and come back'),
		],
	},
	{
		kind: 'goal',
		matches:
			/^(?:(?:find|get|look for|land)\b.*\b(?:job|work)$|(?:find|get|look for|land) (?:a|an|another)\b.*\bjob\b|change (?:my )?(?:career|job)s?|switch careers?|get (?:a promotion|promoted)|job hunt)/i,
		sign: 'I’ve said yes to a job I want',
		steps: () => [
			alone('Save one job advert that looks interesting', 5, 'One advert is saved'),
			alone('Update the top line of my CV', 10, 'The top line says what I do now'),
			alone('Ask one person if they know of any work', 5, 'The message is sent'),
		],
		again: () => [
			alone('Look through job adverts for ten minutes', 10, 'One more is saved or ruled out'),
			alone('Send one application, even if it isn’t perfect', 20, 'It’s sent'),
		],
	},
	{
		kind: 'goal',
		matches:
			/^(?:pay off|clear|get out of|sort out)\b.*\b(?:debts?|loan|credit cards?|overdraft|mortgage)\b/i,
		sign: 'The balance says zero',
		steps: () => [
			alone('Write down what I owe and who to', 10, 'Every amount is in one list'),
			alone('Look up the interest on one card or loan', 5, 'The number is written down'),
			alone('Set up a payment a little over the minimum', 10, 'The payment is set up'),
		],
		again: () => [
			alone('Check what I still owe and write it down', 5, 'Today’s number is written down'),
		],
	},
	{
		kind: 'goal',
		matches:
			/^(?:save (?:up|money|more|some|for|£|\$|€|\d)|start saving|build (?:up )?(?:my |some )?savings)/i,
		sign: (title) => {
			const amount = /[£$€]\s?\d[\d,.]*k?/i.exec(title)?.[0]
			return amount ? `There’s ${amount} in the pot` : 'There’s money put by for it'
		},
		steps: () => [
			alone('Move £1 into savings, just to start the pot', 5, 'There’s £1 in the pot'),
			alone(
				'Find one thing I pay for and don’t use',
				10,
				'One thing is found, or there aren’t any',
			),
			alone(
				'Write down what comes in and goes out each month',
				15,
				'Both numbers are written down',
			),
		],
		again: () => [
			alone('Move a little more into savings', 5, 'There’s more in the pot than before'),
		],
	},
	{
		kind: 'goal',
		matches:
			/^(?:buy|get)\b.*\b(?:house|flat|first home|place of (?:my|our) own)\b|^get on the (?:housing|property) ladder/i,
		sign: 'I have the keys',
		steps: () => [
			alone('Write down what I earn, save and owe', 15, 'All three numbers are written down'),
			alone('Save one home I like the look of', 5, 'One is saved'),
			alone('Look up what a mortgage would cost each month', 10, 'The number is written down'),
		],
		again: () => [alone('Move a little into the house pot', 5, 'There’s more in it than before')],
	},
	{
		kind: 'goal',
		matches:
			/^(?:make|find|have|get)\b.*\bfriends\b|^(?:be|feel) less lonely\b|^(?:stop (?:being|feeling) (?:so )?lonely|have more of a social life|get out more|see people more)/i,
		sign: 'There’s someone I can message for a chat',
		steps: () => [
			alone('Text one person I haven’t seen for a while', 5, 'The message is sent'),
			alone('Find one group or class that meets nearby', 10, 'Its day and place are written down'),
			alone('Suggest a day to meet to one person', 5, 'The message is sent'),
		],
		again: () => [
			alone('Say hello to one person today', 5, 'I’ve said hello, or sent it'),
			alone('Suggest a day to meet to one person', 5, 'The message is sent'),
		],
	},
	{
		kind: 'goal',
		matches:
			/^(?:start|set up|build|launch|open|grow)\b.*\b(?:business|company|shop|side hustle)\b|^(?:go|become|be) (?:self[- ]employed|freelance)\b/i,
		sign: 'Someone has paid me for it',
		steps: () => [
			alone('Write one line on what I’d sell and who to', 5, 'One line is written down'),
			alone('Ask one person whether they’d buy it', 10, 'I’ve heard what they think, or asked'),
			alone('Look up what I need to do to work for myself', 10, 'The steps are saved'),
		],
		again: () => [
			alone('Do one small thing for the business', 15, 'One thing exists that didn’t before'),
		],
	},
	{
		kind: 'goal',
		matches: /^(?:read (?:more|a book a|\d+ books)|get back into reading|start reading)/i,
		sign: 'I’ve finished a book',
		steps: () => [
			alone('Put a book where I usually sit', 2, 'The book is there'),
			alone('Read two pages of any book', 5, 'Two pages are read'),
			alone('Pick the next book I’d enjoy', 5, 'One is picked'),
		],
		again: () => [alone('Read for ten minutes', 10, 'The bookmark has moved')],
	},
	{
		kind: 'goal',
		matches:
			/^(?:write|finish)\b.*\b(?:novel|memoir|(?:my|a|the) (?:\w+ )?book)\b|^write a (?:screen)?play\b/i,
		sign: 'There’s a whole first draft, however rough',
		steps: () => [
			alone('Write one bad paragraph of the book', 10, 'One paragraph exists'),
			alone('Say what the book is about in one line', 5, 'One line is written down'),
			alone('Write down three things that happen in it', 10, 'Three things are written down'),
		],
		again: () => [alone('Write a bit more of the book', 15, 'There are new lines on the page')],
	},
	{
		kind: 'goal',
		matches:
			/^(?:spend|have|make) more (?:\w+ )?time (?:with|for)\b|^see more of\b|^be a (?:better|good|more present) (?:\w+ )?(?:mum|dad|parent|friend|partner|husband|wife|son|daughter|brother|sister|grandad|gran)\b/i,
		sign: 'We do something together most weeks',
		steps: () => [
			alone('Ask what they’d like to do together', 5, 'They’ve told me one thing'),
			alone('Pick a time this week and put it on the calendar', 5, 'It’s on the calendar'),
			alone('Put my phone away and spend ten minutes together', 10, 'We’ve had ten minutes'),
		],
		again: () => [
			alone('Put my phone away and spend ten minutes together', 10, 'We’ve had ten minutes'),
			alone('Pick the next time and put it on the calendar', 5, 'It’s on the calendar'),
		],
	},
	{
		kind: 'goal',
		matches:
			/^(?:get|be|become|feel) (?:more |properly |better )?organi[sz]ed\b|^(?:sort|get) (?:my|our) (?:\w+ )?(?:life|act|shit|stuff|head)\b|^(?:everything|life)$/i,
		sign: 'I know where things are and what’s next',
		steps: () => [
			alone('Write down the three things bothering me most', 5, 'Three things are written down'),
			alone('Give my keys, purse and phone one place to live', 5, 'They’re all in it'),
			alone('Put this week’s dates in one calendar', 10, 'This week is all in one place'),
		],
		again: () => [alone('Sort out one small thing that’s bothering me', 10, 'It’s crossed out')],
	},
	{
		kind: 'goal',
		matches:
			/^(?:be|feel|get|stop (?:being|feeling|getting))\b.*\b(?:stress(?:ed)?|calm(?:er)?|anxious|anxiety|overwhelmed|worried|relaxed|burnt out)\b|^(?:stop worrying|worry less|relax more|look after my mental health)\b|^(?:my )?(?:depression|anxiety|stress|burnout|mental health)$/i,
		sign: 'Most days feel manageable',
		steps: () => [
			alone('Write down the one thing weighing on me most', 5, 'It’s on paper, not in my head'),
			alone('Step outside for five minutes', 5, 'I’ve been out and come back'),
			alone('Say no to one thing this week', 5, 'I’ve told them'),
		],
		again: () => [
			alone('Take ten minutes with no screen', 10, 'I’ve had ten minutes to myself'),
			alone('Write down the one thing weighing on me most', 5, 'It’s on paper, not in my head'),
		],
	},
	{
		kind: 'goal',
		matches:
			/^(?:become an?|train (?:as|to be)|qualify as)\b|^(?:get|finish|do|start) (?:my |a )?(?:degree|diploma|masters?|phd|a[- ]levels?|gcses?)\b|^go back to (?:college|university|uni|school)\b/i,
		sign: 'I have the letter that says I’ve done it',
		steps: () => [
			alone('Look up what it takes to get there', 10, 'The steps are saved or written down'),
			alone('Write down the next date that matters', 5, 'One date is written down'),
			alone('Ask someone who’s done it one question', 5, 'The message is sent'),
		],
		again: () => [
			alone('Spend ten minutes on the next part of the course', 10, 'I’ve spent ten minutes on it'),
		],
	},
	{
		kind: 'goal',
		matches:
			/^(?:travel|move to|move abroad|live (?:abroad|in)|emigrate|see the northern lights|go travelling|visit (?:japan|america|australia|new zealand|india|italy|every))\b/i,
		sign: 'I’m there, and I’ve sent someone a photo',
		steps: () => [
			alone('Look up roughly what the trip would cost', 10, 'One number is written down'),
			alone('Pick the month I’d like to go', 2, 'The month is written down'),
			alone('Find out one thing I’d need before going', 10, 'One thing is written down'),
		],
		again: () => [
			alone('Find out one more thing about going', 10, 'One more thing is written down'),
		],
	},
	{
		kind: 'goal',
		// "Start meditating", "get back into painting". Not "start being nicer", which isn't a thing to do.
		matches: HABIT,
		sign: 'I do it most weeks without having to push myself',
		steps: (title) => {
			const habit = HABIT.exec(title)?.[1]?.toLowerCase()
			return [
				alone(`Try ${habit} for two minutes`, 2, 'I’ve done two minutes'),
				alone(`Pick a good time of day for ${habit}`, 2, 'I know when I’ll next try it'),
			]
		},
		again: (title) => {
			const habit = HABIT.exec(title)?.[1]?.toLowerCase()
			return [
				alone(`Do five more minutes of ${habit}`, 5, 'I’ve done five minutes'),
				alone(`Do one more short go at ${habit}`, 5, 'I’ve had one more go'),
			]
		},
	},
	{
		kind: 'goal',
		matches:
			/^(?:stop|give up|quit) (?!being|having)\w+ing\b(?!.*\b(?:so|too) (?:much|many|often|late)\b)/i,
		sign: 'I’ve gone a whole week without',
		steps: () => [
			step(
				'Write down the last time I did it, and what set it off',
				5,
				'It’s written in a few words',
			),
			step('Pick one thing to do with my hands or mind instead', 5, 'One thing is picked'),
		],
		again: () => [
			step('Try the other thing once when I feel like doing it', 5, 'I’ve tried it once'),
			step('Write down what helped last time', 5, 'It’s written in a few words'),
		],
	},
]

const CLEAR_A_SURFACE = step('Put on a song and clear one surface', 5, 'One surface is clear')

/** Bigger jobs that would otherwise look like one quick thing: "reply to all my emails". */
const BIGGER_THAN_THEY_LOOK: Playbook[] = [
	{
		kind: 'job',
		matches:
			/^(?:reply|answer|respond|catch up|deal with|go through|sort|clear|read)\b.*\b(?:all|every|everyone|inbox|emails|messages)\b|^sort (?:out )?my email$/i,
		sign: 'Nothing that matters is waiting for a reply',
		steps: () => [
			alone('Reply to the one message that matters most', 5, 'One reply is sent'),
			step('Archive everything older than a month', 5, 'The old ones are out of the way'),
		],
		again: () => [alone('Reply to one more message', 5, 'One more reply is sent')],
	},
	{
		kind: 'job',
		matches:
			/^(?:book|plan|sort|sort out|organi[sz]e|arrange)\b.*\b(?:holidays?|trip|weekend away|honeymoon|getaway)\b/i,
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
		matches: /^(?:\S+ )?\S+['’]s (?:\w+ )?(?:birthday|anniversary|leaving do)$/i,
		sign: 'There’s a card or a present ready to give',
		steps: () => [
			step('Write down three things they’d like', 5, 'Three things are written down'),
			step('Buy a card or one of those things', 15, 'It’s bought'),
		],
	},
	{
		kind: 'job',
		matches: /\b(?:presents|gifts)\b/i,
		sign: 'There’s something for everyone on the list',
		steps: () => [
			step('Write down who I’m buying for', 5, 'The names are written down'),
			step('Write one idea next to each name', 10, 'Each name has an idea'),
		],
		again: () => [step('Buy one of the presents', 10, 'One more is bought')],
	},
	{
		kind: 'job',
		matches:
			/^(?:plan|organi[sz]e|sort|sort out|arrange|host|throw)\b.*\b(?:party|wedding|birthday|event|reunion|funeral|christening|baby shower|stag|hen|christmas|dinner|barbecue)\b/i,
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
		matches:
			/^(?:renew|apply for|get|replace|sort|sort out|find)?\s*(?:my |our |a |the |\w+['’]s )?(?:new )?(?:passports?|driving licen[cs]e|visa)\b(?! photo)/i,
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
		matches:
			/^(?:update|write|do|finish|sort|sort out|redo|fix)\b.*\b(?:cv|resume|linkedin)\b|^(?:my )?cv$/i,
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
		matches: /^(?:apply|register|sign up|claim|appeal|switch)\b/i,
		sign: 'It’s sent, and I have a message saying so',
		steps: () => [
			step('Find the form and read what it asks for', 5, 'I know what I need to have ready'),
			step('Put what it asks for in one place', 10, 'It’s all in one place'),
		],
		again: () => [step('Fill in the next part of the form', 10, 'One more part is filled in')],
	},
	{
		kind: 'job',
		matches: /^(?:move|moving) (?:house|home|flat|out|in)\b|^(?:the )?house move\b/i,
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
		matches: /^(?:paint|decorate|redecorate|wallpaper|do up|redo)\b/i,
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
		matches: /^(?:fill in|fill out|complete)\b.*\b(?:form|application)\b/i,
		sign: 'It’s sent',
		steps: () => [step('Fill in just the first page', 10, 'The first page is filled in')],
		again: () => [step('Fill in the next page', 10, 'One more page is filled in')],
	},
]

/** Bigger jobs, known by any of their words, once it's clear it isn't a goal or one quick thing. */
const JOBS: Playbook[] = [
	{
		kind: 'job',
		matches: /^i(?:['’]m| am| feel| hate| can['’]t)\b|^(?:why|how come)\b/i,
		sign: 'It feels lighter than it did',
		steps: () => [
			step('Write down what’s bothering me most', 5, 'It’s on paper, not in my head'),
			step('Tell one person about it', 5, 'One person knows'),
		],
		again: () => [step('Do one small thing about it', 10, 'One small thing is different')],
	},
	{
		kind: 'job',
		// "look for a new flat", "flat hunting"
		matches:
			/^(?:find|look for|look at|get|rent|buy|view|search for) (?:a|another|somewhere) (?:\w+ ){0,2}(?:flat|house|bungalow|place to live)\b(?! ?(?:plant|phone|warming|party|sitter))|\b(?:flat|house)[- ]hunt(?:ing)?\b|^(?:a )?new (?:flat|house)$/i,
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
		matches: /\b(?:tax|taxes)\b/i,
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
		matches: /\b(?:budget|finances|money)\b/i,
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
		matches:
			/\b(?:bills?|bank|invoice|pension|insurance|payslips?|receipts?|council|benefits?|refund|rent)\b/i,
		sign: 'It’s paid or sent, and nothing is owed',
		steps: () => [
			step('Find the letter or email about it', 5, 'It’s in front of me'),
			step('Write down the amount and the last day for it', 2, 'Both are written down'),
			step('Pay it, send it or ring them', 10, 'The payment, form or call has gone through'),
		],
	},
	{
		kind: 'job',
		matches:
			/\b(?:doctors?|gp|dentist|hygienist|prescription|meds|medication|therapy|therapist|counselling|hospital|optician|glasses|contact lenses|eye test|physio|vaccine|vet|smear|blood test)\b/i,
		sign: 'I have a day and a time for it',
		steps: () => [
			step('Find the phone number or booking page', 2, 'It’s in front of me'),
			step('Write down what I want to say or ask', 5, 'It’s written in a few words'),
			step('Make the call or booking', 10, 'I have a day and a time'),
		],
	},
	{
		kind: 'job',
		matches: /\b(?:forms?|applications?|paperwork)\b/i,
		sign: 'It’s filled in and handed over',
		steps: () => [
			step('Find it and put it where I’ll see it', 5, 'It’s where I’ll see it'),
			step('Fill in just the first part', 10, 'The first part is filled in'),
		],
		again: () => [step('Fill in the next part', 10, 'One more part is filled in')],
	},
	{
		kind: 'job',
		matches: /\b(?:website|app|code|portfolio|project|prototype|blog)\b/i,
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
		matches: /\b(?:garden|allotment|patio|lawn|hedge)\b/i,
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
		matches: /\b(?:photos|pictures|files|downloads|folders|laptop|computer|desktop)\b/i,
		sign: 'I can find what I want in a minute',
		steps: () => [
			step('Delete ten I don’t want', 5, 'Ten are gone'),
			step('Make one folder and put five in it', 5, 'Five are in the folder'),
		],
		again: () => [step('Delete or move ten more', 5, 'Ten more are sorted')],
	},
	{
		kind: 'job',
		matches: /\b(?:nois(?:e|y)|rattl(?:e|ing)|squeak(?:ing|y)?|warning light)\b/i,
		sign: 'I know what it was, and it’s stopped',
		steps: () => [
			step('Write down when it happens and what it’s like', 5, 'It’s written in a few words'),
			step('Ask one person what it could be', 5, 'I’ve asked one person'),
			step('Book someone to look at it', 10, 'I have a day and a time'),
		],
	},
	{
		kind: 'job',
		matches: /\b(?:phone|screen|tablet|laptop)\b.*\b(?:cracked|broken|smashed)\b/i,
		sign: 'It works, or I have another one',
		steps: () => [
			step('Look up what a repair would cost', 10, 'One price is written down'),
			step('Book the repair, or pick another one', 10, 'I know what’s happening and when'),
		],
	},
	{
		kind: 'job',
		matches:
			/\b(?:damp|mould|leak(?:ing|y|s)?|drip(?:ping|py|s)?|taps?|boiler|roof|gutters?|broken|radiators?|heating|drains?|cracked|noise|not working|stopped working|repairs?)\b/i,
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
		matches: /\b(?:revise|revision|exams?|tests?|coursework|course|homework)\b|^(?:learn|study) /i,
		sign: 'I can do it without looking',
		steps: () => [
			step('Write down the parts I need to know', 5, 'The list is written'),
			step('Go over the first part, then say it without looking', 10, 'I’ve said it once'),
		],
		again: () => [step('Go over one more part', 10, 'I can say it without looking')],
	},
	{
		kind: 'job',
		matches:
			/\b(?:essay|report|article|thesis|dissertation|chapter|newsletter|proposal|speech|presentation|assignment|statement)\b|^(?:write|draft) /i,
		sign: 'It’s finished and sent or handed in',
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
		matches:
			/\b(?:garage|loft|attic|shed|spare room|wardrobe|cupboards?|drawers?|declutter|storage|toys|clothes|clear out|boxes)\b/i,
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
		matches:
			// A room by itself, or something about tidying. "Measure the kitchen" is neither.
			/\b(?:clean|tidy|cleaning|tidying|a tip|a mess|messy)\b|^(?:(?:sort|sort out|do|clear|blitz) )?(?:the |my |our )?(?:whole )?(?:house|flat|kitchen|bathroom|bedroom|living room|spare room|room|fridge|oven)$/i,
		sign: 'It looks clear when I walk in',
		steps: () => [
			CLEAR_A_SURFACE,
			step('Fill one bag with rubbish', 5, 'One bag is tied up and by the door'),
			step('Do one small corner and stop there', 10, 'One corner is done'),
		],
		again: () => [step('Do one more corner', 10, 'One more corner is done')],
	},
]

export const WHATS_LEFT = step('Write down what’s left to do', 5, 'What’s left is written down')

/** When Nudge can't tell what something involves, writing it down is a real first step. */
const ANY_JOB: Omit<Playbook, 'matches'> = {
	kind: 'job',
	sign: 'There’s nothing left to do about it',
	steps: () => [
		step('Jot down what needs doing', 2, 'It’s written down in a few words'),
		step('Do the smallest thing I wrote down', 10, 'It’s crossed out'),
	],
	again: () => [step('Do the next thing I wrote down', 10, 'It’s crossed out'), WHATS_LEFT],
}

const ANY_GOAL: Omit<Playbook, 'matches'> = {
	kind: 'goal',
	sign: 'I can point to one thing that’s different',
	steps: () => [
		alone('Write one line on what would be different', 5, 'One line is written down'),
		alone('Write down one small thing that might help', 5, 'One thing is written down'),
		alone('Try the small thing I wrote down', 10, 'I’ve tried it once'),
	],
	again: () => [
		alone('Write down one more small thing to try', 5, 'One thing is written down'),
		alone('Try the small thing I wrote down', 10, 'I’ve tried it once'),
	],
}

function find(books: Playbook[], title: string): Playbook | undefined {
	const couldBe = couldBeIn(title)
	return books.find(({ matches }) => couldBe(matches.source) && matches.test(title))
}

export const soundsLikeAGoal = (title: string) => find(GOALS, title) !== undefined
export const isBiggerThanItLooks = (title: string) =>
	find(BIGGER_THAN_THEY_LOOK, title) !== undefined
export const soundsLikeAJob = (title: string) => find(JOBS, title) !== undefined

export interface Ideas {
	sign: string
	steps: Step[]
	/** Empty when the last step may well finish it. */
	again: Step[]
	/** False when Nudge had nothing that fits, so these would do for anything. */
	areAboutThis: boolean
}

/** What Nudge would suggest for something bigger. */
export function ideasFor(title: string, kind: Exclude<GoalKind, 'task'>): Ideas {
	const book = find([...GOALS, ...BIGGER_THAN_THEY_LOOK, ...JOBS], title)
	const { sign, steps, again } = book ?? (kind === 'goal' ? ANY_GOAL : ANY_JOB)
	return {
		sign: typeof sign === 'string' ? sign : sign(title),
		steps: steps(title),
		again: again?.(title) ?? [],
		areAboutThis: book !== undefined,
	}
}

/** Titles that bring out every step, with a thing to name and without one. */
const SAMPLES = ['Sort out my taxes', 'Finish the garden website', 'Write my essay', '']
const EVERY_BOOK = [...GOALS, ...BIGGER_THAN_THEY_LOOK, ...JOBS, ANY_JOB, ANY_GOAL]

const everyStep = (title: string) =>
	EVERY_BOOK.flatMap(({ steps, again }) => [...steps(title), ...(again?.(title) ?? [])])

const STEPS = SAMPLES.flatMap(everyStep)
const DONE_WHEN = new Map(STEPS.map(({ title, doneWhen }) => [title, doneWhen]))

/** What you'd see when one of Nudge's own steps is finished. */
export const doneWhenFor = (stepTitle: string): string | null => DONE_WHEN.get(stepTitle) ?? null

const NEEDS_A_NAME = new Set(
	STEPS.filter(({ standsAlone }) => !standsAlone).map(({ title }) => title),
)

/** Whether a step only makes sense under the name of what it's for, such as "Pack one more box". */
export const needsAName = (stepTitle: string) => NEEDS_A_NAME.has(stepTitle)

/** Every piece of text here, for the plain-English check. */
export function allPlaybookText(): string[] {
	return [
		...STEPS.flatMap(({ title, doneWhen }) => [title, doneWhen]),
		...EVERY_BOOK.map(({ sign }) => (typeof sign === 'string' ? sign : sign('Lose two stone'))),
	]
}
