import { ANY_ACTION } from './actions'
import * as THINGS from './everydayThings'
import { nameFinder } from './phrases'
import { choicesIn, inSmallLetters } from './writeOut'

/**
 * Whether every word of something is an everyday one (ADR 14). It goes by what Nudge knows, rather
 * than by looking for worrying words, so a word nobody thought of is never taken for an ordinary one.
 */

/** Known, but not always a light thing: money that may not be there, health, and being let down. */
const COULD_MATTER =
	"rent|mortgage|fines?|deposit|fees?|credit card(?: bill)?|bank card|service charge|prescriptions?|doctor(?:['’]s)?|gp|vets?|therapist|solicitor|locksmith|landlord|hearing test|vaccinations?|flu jab|jab|claim(?: form)?|application(?: form)?|lease|tenancy(?: agreement)?|agreement|petition|permission slip|letters?|things|stuff|money|locks?|interview|apology|wine|beer|visa|birth certificate|bank balance|balance|pharmacy|chemist|plasters|physio(?: exercises)?|church|mosque|temple|synagogue|appointments?|check[- ]?up"

/** Nothing Nudge would ever have an idea about, though other parts of it know what these are. */
const NEVER =
	'(?:blood|smear) tests?|medications?|medicines?|paracetamol|ibuprofen|bleach|drill|overdraft|loan|knife|knives|blades?|rope|pills?|court(?<!(?:tennis|squash|badminton) court)'

/** Words that say which one, when, how or who, without changing what sort of thing it is. */
const LITTLE_WORDS =
	"a|an|the|my|our|his|her|their|its|it|this|that|these|those|me|i|i['’]m|we|us|you|your|some|any|more|another|all|both|each|every|few|couple|lots?|bit|one|two|three|four|five|six|seven|eight|nine|ten|first|next|last|other|of|and|or|to|in|into|on|onto|for|with|from|out|off|up|down|over|under|behind|round|around|through|about|before|after|away|at|by|than|as|is|are|be|not|so|if|whether|what|which|who|when|where|how|then|back|again|together|new|old|big|small|little|large|long|short|quick|proper|good|best|nice|clean|dirty|spare|broken|dripping|squeaky|wobbly|empty|full|top|bottom|front|back|left|right|upstairs|downstairs|main|whole|extra|half|own|same|red|orange|yellow|green|blue|purple|pink|brown|black|white|grey|gray|gold|silver|wooden|plastic|glass|paper|cotton|wool|warm|cold|hot|cool|winter|summer|spring|autumn|school|work|home|christmas|easter|halloween|birthday|anniversary|wedding|party|family|online|needs?|going|running|nearly|low|run|only"
const TIMES =
	'today|tonight|tomorrow|now|later|soon|please|time|times|noon|midday|lunchtime|bedtime|mornings?|afternoons?|evenings?|nights?|days?|weeks?|weekends?|months?|years?|minutes?|mins?|hours?|half-term|(?:mon|tues|wednes|thurs|fri|satur|sun)days?|january|february|march|april|may|june|july|august|september|october|november|december|(?:spring|summer|autumn|half) term'
const PEOPLE =
	'mum|mam|mom|mummy|dad|daddy|nan|nana|nanna|gran|granny|grandma|grandad|granddad|grandpa|sister|brother|auntie|aunty|aunt|uncle|cousins?|parents|grandparents|wife|husband|partner|girlfriend|boyfriend|(?:best )?friends?|mates?|housemates?|flatmates?|neighbours?|boss|manager|colleagues?|team|teachers?|baby|toddler|everyone|guests'
/** What the phrases in taskHelp.ts and otherWays.ts are made of, besides what's in the lists. */
const AND_THE_REST =
	'rake|pull|wrap|tape|name|tags?|tissue|plait|straighten|delete|jigsaw|crossword|sudoku|passwords?|newsletters|house ?plants?|weeds|blankets?|bath ?mats?|throws?|high ?chair|bed ?sheets?|bottles|bottle bank|asap|clients?|customers?|rid|have|unpack|repeat|done|get|needle|badges?|jewellery|screen|bush(?:es)?|budget|words|by heart|(?:tennis|squash|badminton) court|cat litter|box|developed|taken|printed|done|cut|fixed|serviced|checked|repaired|cleaned|looked|hoovering|sweeping|mopping|cleaning|dusting|tidying|weeding|filing|gardening|housework|unpacking|stick|scoop|brush|groom|trim|mow|weed|dig|plant|sand|strip|shave|moisturise|stretch|meditate|walk(?:ing)?|jog(?:ging)?|cycle|cycling|swim(?:ming)?|ride|stroll|walkies|km|k|miles?|pop|nip|head|grab|hand|shred|scan|edit|complete|build|polish|clip|play|sew|knit|dry|fill|attend|reach|bath|defrost|open|list|swap|keep|answer|rsvp|wish|happy|merry|match|pair|separate|label|bag|box|rearrange|unsubscribe|brew|cuppa|mug|cup|pot|something|anything|bite|load|wash(?:ing)?|dish(?:es)?|pots|plates|dry cleaning|click and collect|takeaway|donations?|charity shop|notes?|thank[- ]you|thanks|presents?|gifts?|invitations?|invites?|postcards?|envelopes?|packing|menu|meals?|lunch(?:es)?|dinners?|snacks?|sandwich(?:es)?|toast|packed|cakes?|cookies|brownies|scones|muffins|flapjacks?|pancakes|sausages|emails?|messages?|texts?|inbox|group|class|chat|photos?|albums?|receipts?|news|weather|forecast|calendar|diary|timetable|rota|shifts|route|address|number|recipes?|films?|movie|episodes?|series|videos?|lectures?|recording|webinar|podcasts?|album|audiobook|documentary|chapters?|articles?|comics?|magazines?|manual|instructions|leaflet|essay|blog|report|presentation|slides|story|novel|poem|assignment|dissertation|speech|coursework|homework|revision|theory|test|driving|cv|cover letter|accounts|admin|hair|face|hands?|teeth|toenails|fingernails|beard|legs|eyebrows|make-?up|dressed|haircut|yoga|stretches|stretching|exercises?|pilates|knitting|drawing|colouring|sewing|guitar|piano|violin|cello|drums|flute|clarinet|recorder|trumpet|keyboard|ukulele|scales|spanish|french|german|italian|welsh|song|lines|lawn|grass|garden|hedges?|flower ?beds?|beds?|borders?|greenhouse|leaves|bulbs|seedlings|herbs|hanging baskets?|vegetable patch|litter|litter tray|tray|tank|hutch|cage|bowl|coop|petrol|fuel|diesel|oil|screen ?wash|fire ?place|fire ?pit|smoke alarms?|gas|electric(?:ity)?|energy|internet|meters?|readings?|recycling|rubbish|bins?|bin bags?|duvet covers?|covers?|pillow ?cases|tv|telly|football|game|bus|train|car park|plans?|ideas?|outfit|colours?|date|name|day|deals|quotes|prices?|batter(?:y|ies)|buttons?|hem|hole|holes|tree|lights|decorations|tinsel|bunting|balloons|tennis|squash|badminton|football pitch|swimming lessons|pictures?|frames?|paint(?:ing)?|walls?|fence|ceiling|lego|toys|crumbs|spills?|pe kit|kit|gym kit|costume|book bag|reading|spellings|nit|lunch ?boxes?|water bottles?|ironing board|salt|rinse aid|filters?|hoover bag|lint|plug ?hole|extractor fan|grill|worktops|splashback|grout|tiles|limescale|cobwebs|blinds|cushions?|cushion covers|throws'

/** Never in the middle of a longer word, and "mum's" and "kids'" count as "mum" and "kids". */
const NEVER_ORDINARY = new RegExp(`(?<![\\p{L}\\d'-])(?:${NEVER})(?:'s|s')?(?![\\p{L}\\d-])`, 'gu')
const MATTERS = nameFinder([COULD_MATTER])
const ORDINARY = nameFinder([
	// "Credit card" before "card": the longest names are looked for first.
	...Object.values(THINGS)
		.flatMap(choicesIn)
		.sort((a, b) => b.length - a.length),
	AND_THE_REST,
	ANY_ACTION,
	PEOPLE,
	TIMES,
	LITTLE_WORDS,
])
const NUMBERS = /(?<![\p{L}\d'-])\d+(?:[.:]\d+)?(?:am|pm|k|th|st|nd|rd)?(?:'s|s')?(?![\p{L}\d-])/gu

/** Every word is one Nudge knows. */
function isAllKnown(words: string): boolean {
	const marked = inSmallLetters(words).replace(NEVER_ORDINARY, ' ¿ ')
	return !/[\p{L}\d¿'-]/u.test(ORDINARY.takeOut(MATTERS.takeOut(marked)).replace(NUMBERS, ' '))
}

/** Every word is one Nudge knows, and none of them could matter more than it says. */
export const isAllOrdinary = (words: string) =>
	isAllKnown(words) && !MATTERS.isIn(inSmallLetters(words))

/** One word that's the name of someone, in a place where nothing else could go. */
const A_NAME = "[\\p{L}'’-]+"
const NAME_PLACES = [
	new RegExp(
		`(?<=\\b(?:presents?|gifts?|cards?|cakes?|party|postcards?) (?:for|to) )${A_NAME}`,
		'giu',
	),
	new RegExp(`(?<=^pay )${A_NAME}(?= back\\b)`, 'giu'),
	new RegExp(`(?<=\\bwith )${A_NAME}$`, 'giu'),
	new RegExp(`${A_NAME}['’]s (?=(?:birthday|party|presents?|cards?|cake)\\b)`, 'giu'),
]

/** Every word is one Nudge knows, apart from the name of someone that Nudge has no way to know. */
export const isKnownButForAName = (words: string) =>
	isAllKnown(NAME_PLACES.reduce((rest, place) => rest.replace(place, ' '), words))
