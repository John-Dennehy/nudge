import { names } from './phrases'
import { alone, type Playbook, step, toGetTo } from './playbook'

/** Long-term goals Nudge knows, with a sign of getting there and small steps (see playbook.ts). */

const LANGUAGES =
	'sign language|bsl|spanish|french|german|italian|portuguese|welsh|irish|gaelic|dutch|polish|swedish|norwegian|danish|greek|turkish|arabic|hebrew|hindi|urdu|punjabi|bengali|japanese|korean|chinese|mandarin|cantonese|russian|ukrainian|latin|english'
const INSTRUMENTS =
	'guitar|piano|keyboard|drums|violin|ukulele|bass|flute|saxophone|sax|cello|trumpet|clarinet|harmonica|recorder'
/** What can be learned from a short video. "Learn to live without him" can't. */
const SKILLS =
	'swim|juggle|knit|crochet|sew|code|type|touch type|dance|draw|paint|sing|ski|skate|skateboard|surf|sail|whistle|bake|garden|climb|box|ride a bike|ride a horse|play chess|play tennis|play golf|play poker|use excel|do a handstand|do a cartwheel|fix a bike|cut hair'
const SUBJECTS =
	'pottery|photography|chess|coding|python|javascript|woodwork|carpentry|calligraphy|gardening|knitting|crochet|sewing|drawing|painting|dancing|yoga|karate|judo|first aid|excel|maths|history|astronomy|baking|cake decorating|juggling|origami|music theory'
const AN_AMOUNT =
	'(?:half a|a|an|one|two|three|four|\\d+) ?(?:stone|st|kg|kilos?|pounds?|lbs?)(?: and a half)?'
const A_SUM = '[£$€] ?\\d[\\d,.]*k?'
const LOVED_ONES =
	'kids?|children|son|daughter|family|friends?|mates|mum|dad|parents?|nan|gran|grandad|grandma|grandparents|grandkids|partner|husband|wife|girlfriend|boyfriend|brother|sister'
const CALLINGS =
	'teacher|nurse|midwife|doctor|vet|paramedic|plumber|electrician|carpenter|builder|mechanic|driver|driving instructor|chef|hairdresser|beautician|counsellor|therapist|social worker|accountant|solicitor|lawyer|developer|programmer|designer|writer|photographer|personal trainer|yoga teacher|childminder|carer|pilot|engineer|scientist'
const FAR_AWAY =
	'japan|america|the usa|the us|new york|canada|mexico|brazil|argentina|peru|australia|new zealand|india|china|thailand|vietnam|italy|rome|spain|france|paris|portugal|greece|germany|iceland|norway|sweden|ireland|jamaica|egypt|morocco|kenya|south africa|europe|africa|asia'
/** Worth trying at home for two minutes. "Try swimming for two minutes" wouldn't be. */
const HABITS =
	'meditating|painting|drawing|sketching|knitting|crocheting|sewing|journaling|writing|singing|dancing|stretching|gardening|colouring|practising|composing'
/** "Stop drinking so much tea", "stop buying ginger beer", and "cut out the gin labels". */
const NOT_ALCOHOL =
	/\b(?:drinking|drink) (?:less |so much |too much |as much |too many |so many |all )?(?:the )?(?:\S+ )?(?:water|tea|coffee|coke|cola|pop|squash|juice|milk|lemonade|fizzy|energy drinks?|diet \S+|red bull|caffeine)\b|\b(?:soft|fizzy|energy|sugary) drinks?\b|\bginger beer\b|\bcut(?:ting)? out .*\b(?:labels?|shapes?|pictures?|photos?|mats?|bottles?|glass(?:es)?|stickers?|coupons?|vouchers?)\b/
const DRINK = '(?:drinking|drink|alcohol|booze|wine|beer|lager|cider|spirits|vodka|gin|whisky|rum)'
const BAD_HABITS =
	'biting my nails|biting my lip|chewing my nails|picking my (?:nails|skin|spots|lip|lips)|scrolling|doom ?scrolling|snacking|swearing|gambling|interrupting people|online shopping|checking my phone'

const LANGUAGE = new RegExp(`\\b(${LANGUAGES})\\b`, 'i')
const INSTRUMENT = new RegExp(`\\b(${INSTRUMENTS})\\b`, 'i')
const AMOUNT = new RegExp(`^lose (${AN_AMOUNT})\\b`, 'i')
const habitIn = (title: string) => /\b\p{L}+ing\b/iu.exec(title)?.[0].toLowerCase()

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

/** What someone wants to get to, over weeks or months. */
export const GOALS: Playbook[] = [
	{
		kind: 'goal',
		fits: toGetTo(
			`(?:learn|improve|practi[sc]e|speak|get better at|brush up(?: on)?)(?: (?:to (?:speak|read|use)|how to (?:speak|use)))?(?: (?:some|a bit of|a little|more|basic|better))?(?: my)? ${names(LANGUAGES)}|learn a (?:new |foreign )?language`,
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
		fits: toGetTo(
			`(?:learn|play|practi[sc]e|get better at|take up|learn (?:how )?to play)(?: (?:the|my))?(?: (?:acoustic|electric|bass))? ${names(INSTRUMENTS)}`,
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
		fits: toGetTo(
			'learn (?:how )?to drive|pass my driving test|get my (?:full )?driving licen[cs]e',
		),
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
		fits: toGetTo(
			'learn (?:how )?to cook|get better at cooking|cook more(?: (?:often|at home|meals|from scratch))?',
		),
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
		fits: toGetTo(
			`learn (?:how )?to ${names(SKILLS)}|learn (?:some |a bit of |basic |more about |about )?${names(SUBJECTS)}`,
		),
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
		fits: toGetTo(
			'(?:start|take up|get (?:back )?into) running|(?:run|do|finish|train for) (?:a |the |my )?(?:first |next |london |great north )?(?:half |half-|full )?(?:marathon|\\d+ ?k(?: race)?|couch to 5k|park ?run|fun run)',
		),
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
		fits: toGetTo(`lose (?:some |a bit of |a little |more )?weight|lose ${AN_AMOUNT}|slim down`),
		sign: (title) => {
			const amount = AMOUNT.exec(title)?.[1]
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
		fits: toGetTo(
			'(?:get|be|become|feel|stay|keep)(?: myself)?(?: (?:really|more|a bit|much|back))? (?:fit|fitter|stronger|in shape|into shape|active)|(?:exercise|move|work out) more|start exercising|(?:do|get) more exercise',
		),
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
		fits: toGetTo(
			'(?:be|get|become|feel|live|eat)(?: (?:more|a bit|much))? health(?:y|ier|ily)|(?:start )?eat(?:ing)? (?:better|well|more (?:fruit|veg|vegetables|fruit and veg)|less (?:sugar|junk|junk food|meat|chocolate))|drink more water|(?:be|get|go) (?:vegetarian|vegan)|look after myself(?: better)?',
		),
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
		fits: toGetTo(
			"sleep (?:better|more|earlier)|(?:get|have) (?:more|better) sleep|(?:go|get) to bed earlier|fix my sleep|(?:i )?can'?t sleep",
		),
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
		// The help is free and it works, so it's worth showing however they go on: "every night".
		fits: {
			phrases: `cut(?:ting)? out (?:(?:the|my|all|all the|all my|so much) )?(?:smoking|vaping|cigarettes|fags|${DRINK})|cut (?:the |my )?(?:smoking|vaping|cigarettes|fags|${DRINK}) out|knock (?:(?:the|my|all the|all my) )?(?:smoking|vaping|cigarettes|fags|${DRINK}) on the head|(?:quit|stop|give up|cut down(?: on)?|cut back(?: on)?|pack in)(?: [\\p{L}\\d'-]+){0,4} (?:smoking|vaping|vape|cigarettes|fags|${DRINK})|(?:smoke|vape|drink) less`,
			after: '(?:,? .{1,90})?',
			unless: NOT_ALCOHOL,
		},
		sign: (title) =>
			/^(?:cut (?:down|back)|drink)|\bless\b|\bin the week\b/i.test(title)
				? 'I’ve gone a whole month the way I wanted'
				: 'I’ve gone a whole month without',
		steps: (title) => [
			alone(
				`Find the free NHS help for ${/smok|vap|cig|fag/i.test(title) ? 'stopping smoking' : 'drinking less'}`,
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
		fits: toGetTo(
			'(?:find|get|look for|land)(?: myself)? (?:a |an |another )?(?:(?:new|better|different|proper|first|part-time|full-time|weekend|summer) ){0,2}(?:job|work)|change (?:my )?(?:careers?|jobs?)|switch careers?|job hunt(?:ing)?',
		),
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
		fits: toGetTo(
			'(?:pay off|clear)(?: all)?(?: (?:the|my|our))?(?: (?:car|student|bank))? (?:debts?|loans?|credit cards?|overdraft|mortgage)|get out of (?:debt|my overdraft)|sort out my debts?',
		),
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
		fits: toGetTo(
			`save (?:up|(?:some |more |up )?money|up (?:some )?money|(?:up )?${A_SUM})(?: for [^,;:]{1,60})?|save (?:up )?for (?:a|the|my|our) [^,;:]{1,60}|start saving|build (?:up )?(?:my |some )?savings`,
		),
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
		fits: toGetTo(
			'(?:buy|get) (?:a|our|my) (?:(?:first|new|bigger|own) ){0,2}(?:house|flat|home)|(?:buy|get) a place of (?:my|our) own|get on the (?:housing|property) ladder',
		),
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
		fits: toGetTo(
			'(?:make|find|have|get) (?:(?:some|more|new|a few|better) ){0,2}friends|(?:be|feel) less lonely|stop (?:being|feeling) (?:so )?lonely|have more of a social life|get out more|see (?:people|my friends|friends) more',
		),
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
		fits: toGetTo(
			'(?:start|set up|build|launch|open|grow) (?:my|our|a|an) (?:(?:own|small|new|online|little) ){0,2}(?:business|company|shop|side hustle)|(?:go|become|be) (?:self[- ]employed|freelance)',
		),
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
		fits: toGetTo(
			'read more(?: (?:books|often))?|read a book a (?:week|month)|read \\d+ books|get (?:back )?into reading|start reading(?: (?:more|books))?',
		),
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
		fits: toGetTo(
			'(?:write|finish writing) (?:my|a|the) (?:(?:first|own) )?(?:novel|memoir|book|play|screenplay)|finish my (?:novel|memoir)',
		),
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
		fits: toGetTo(
			`(?:spend|have|make) more (?:(?:quality|proper) )?time (?:with|for) (?:(?:the|my|our) )?${names(LOVED_ONES)}|see more of (?:(?:the|my|our) )?${names(LOVED_ONES)}|be a (?:better|good|more present) ${names(LOVED_ONES)}`,
		),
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
		fits: toGetTo(
			'(?:get|be|become|feel) (?:more |properly |better )?organi[sz]ed|(?:sort|get) (?:my|our) (?:whole )?(?:life|act|shit|head)(?: (?:out|together|in order|straight))?|sort out (?:my|our) (?:whole )?life|everything|life',
		),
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
		fits: toGetTo(
			'(?:be|feel) (?:less|more|a bit|a bit less|a bit more) (?:stressed|calm|anxious|relaxed|overwhelmed|worried)|(?:be|feel) calmer|stop (?:being|feeling|getting) (?:so )?(?:stressed|anxious|overwhelmed|worried)(?: all the time)?|(?:stop worrying|worry less|relax more)(?: so much)?|look after my mental health|(?:my )?(?:depression|anxiety|stress|burnout|mental health)',
		),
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
		fits: toGetTo(
			`(?:become|train as|train to be|qualify as) an? (?:[\\p{L}-]+ )?${names(CALLINGS)}|(?:get|finish|do|start) (?:my |a |an )?(?:[\\p{L}-]+ )?(?:degree|diploma|masters?|phd|a[- ]levels?|gcses?)|go back to (?:college|university|uni|school)`,
		),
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
		fits: toGetTo(
			`travel(?: more| the world| round the world| abroad)?|go travelling|(?:move|live|work) abroad|emigrate|see the northern lights|(?:travel to|move to|live in|visit|go to) ${names(FAR_AWAY)}`,
		),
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
		fits: toGetTo(`(?:start|try|take up|get (?:back )?into|do more) ${names(HABITS)}`),
		sign: 'I do it most weeks without having to push myself',
		steps: (title) => {
			const habit = habitIn(title)
			return [
				alone(`Try ${habit} for two minutes`, 2, 'I’ve done two minutes'),
				alone(`Pick a good time of day for ${habit}`, 2, 'I know when I’ll next try it'),
			]
		},
		again: (title) => {
			const habit = habitIn(title)
			return [
				alone(`Do five more minutes of ${habit}`, 5, 'I’ve done five minutes'),
				alone(`Do one more short go at ${habit}`, 5, 'I’ve had one more go'),
			]
		},
	},
	{
		kind: 'goal',
		fits: toGetTo(`(?:stop|give up|quit) ${names(BAD_HABITS)}`),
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
