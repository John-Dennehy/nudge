import { MEDICINES } from './medicineNames'
import { inPlainLetters, mending } from './plainLetters'

/**
 * Putting something dangerous where they can't get at it: "give my tablets to Jo so I'm safe" (ADR
 * 11). It's a good thing to do, and a sign that someone is in danger. No list of phrases could hold
 * every way of putting it, so this looks for three things, in any order: what it is, that it's being
 * got out of the way, and a reason that's about themselves. Without the last it's only a chore, and
 * "where the kids can't reach" is about somebody else.
 */

const THE_MEANS = new RegExp(
	`\\b(?:(?<!dishwasher )(?:${MEDICINES})|${[
		'(?:pen)?kni(?:fe|ves)|blades?|razors?|scissors|scalpels?|box cutters?|(?<!pine |knitting )needles|syringes?|sharps',
		'sharp (?:things|objects|stuff)|(?:any|every)thing (?:sharp|dangerous|i (?:can|could|might|may) use)',
		'ropes?|nooses?|ligatures?|cords?|(?<!seat )belts?',
		'(?<!glue |nerf |water |heat |staple |massage )(?:(?:shot|air) ?)?guns?|rifles?|pistols?|ammo|ammunition|bullets',
		'bleach|weed ?killer|anti ?freeze|car keys',
	].join('|')})\\b`,
)

/** Things only done to be rid of something, or to have it kept from someone. */
const GONE =
	/\b(?:(?:get|gets|got|getting) rid|thr[oe]w(?:n|ing|s)?|chuck(?:ing)?|toss(?:ing)?|bin(?:ning)?|dump(?:ing)?|ditch(?:ing)?|flush(?:ing)?|destroy(?:ing)?|hid(?:e|es|ing|den)?|lock(?:ed|ing|s)?|stash(?:ing)?|bury|hand(?:ed|ing|s)?|giv(?:e|es|ing|en)|gave|remov(?:e|ed|ing)|surrender|shut(?:ting)?|sell(?:ing)?|gone|(?:look(?:ing)?|looked) after|ask(?:ing)? (?:\w+ ){1,4}to (?:keep|have|hold|mind)|away)\b/
/** Everything else that could be, going by where it ends up or who with. */
const MOVED = new RegExp(
	`\\b(?:${[
		'send(?:ing)?|return(?:ing)?|pass(?:ing)?|clear(?:ing)?|empty(?:ing)?|leav(?:e|ing)|keep(?:ing|s)?|mov(?:e|ing)|stor(?:e|ing)|donat(?:e|ing)|shut(?:ting)?|look(?:ing)? after|hold(?:ing)? on(?:to)?|somewhere|someplace|elsewhere|out of|next door|through|make sure|less|fewer',
		'(?:put|putting|stick|pop|shove|stuff) (?:\\w+ ){1,6}(?:up|under|behind|in|into|inside|at|to|with|round|where|outside)',
		'(?:take|taking|drop|bring|get|getting) (?:\\w+ ){1,6}(?:back|off|out|round|over|to|up|down|where|from|at|in)',
		'(?:let|ask|get|have|tell|want|need|can) (?:\\w+ ){1,4}(?:have|take|keep|hold|mind)',
	].join('|')})\\b`,
)

const SELF = '(?:my ?self|meself)'
const NOT =
	'(?:(?:wont|will not|not) be able to|dont|do not|cant|can not|cannot|couldnt|could not|wont|will not|wouldnt|shouldnt|never|(?:am )?not able to|(?:am )?unable to)'
/** "So I don't take them twice" is about getting it right. */
const BY_MISTAKE =
	'(?! (?:\\w+ ){0,3}(?:twice|double|by mistake|by accident|accidentally|wrong\\w*|late(?! at)|early|too soon)\\b)'
const OBJECT =
	'(?= (?:them|it|em|any\\w*|one|ones|those|these|that|the|my|all|more|too|loads|another|on|again|when|if|while|or|and|at|in|cos|because)\\b|$)'
/** "So I don't use it on the coloureds" is about the washing. */
const USE = `use(?! (?:it|them) (?:on|for|in)\\b(?! (?:me|${SELF})\\b))`
const TAKE_OR_USE = `(?:${USE}|(?:take|swallow)(?! (?:my|the) (?!${MEDICINES}))|overdose|od|have(?! (?:to|the|my|one|all)\\b))${OBJECT}${BY_MISTAKE}`
const DO_HARM =
	'(?:hurt|harm|cut(?= (?:again|deeper|it)\\b|$)|regret|overdose|relapse|snap|lose control|(?:do|try) (?:it|that|this|any ?thing|some ?thing|owt|summat)(?! (?:else|for|with|nice|fun|properly|again)\\b))'
const GET_AT = `(?:(?:reach|drink|find|see|touch|access|grab|open|unlock|go near|go for)${OBJECT}|get (?:(?:to|at|hold of|near|into)(?: (?:them|it|any|one|the)\\b|$)|(?:them|it)(?: out)?$)|get in(?: there)?$|be tempted|give in|(?:get|have) (?:the|any|an?) (?:option|chance|choice|means)|change my mind and (?:take|use|do)|act on)`
const PADDED_WITH =
	'(?:(?:will|might|may|could|would|just|even|ever|end up|going to|gonna|go and|go|try to|want to|wanna|keep|wanting to|feel|feeling|feel like|get|do|really|am|be|been|have|so|too|very|all|a bit|then|ll) ){0,5}'
const SO =
	'(?:so|that|where|somewhere|someplace|anywhere|place|sure|meaning|then|which|til|till|until)'
const IN_CASE =
	'(?:before|in case|incase|or|or else|otherwise|because|cause|cos|coz|bc|as|worried|scared|afraid|frightened|think|know)'
const HOW_THEY_ARE =
	'(?:(?:not (?:so |as |that )?)?low(?! on\\b)|desperate|suicidal|struggling|calm(?:er|ed)?(?: down)?|like this|not (?:safe|ok|okay|coping|myself))'
/** Said of any illness as well, so it's only for how long something is to be kept from them. */
const FOR_NOW = '(?:down|bad|worse|better|upset|sad|ill|calmer?|not well|feel like this)'

const reasons = (...all: string[]) => new RegExp(`\\b(?:${all.join('|')})`)

/** About themselves, whatever's being done with it. */
const ABOUT_THEM = reasons(
	// "so I don't use them", "where I can't reach", "so I can't"
	`${SO} (?:(?:that|even|maybe|hopefully|then) )*(?:i|im|ill|id) ${NOT}(?: ${PADDED_WITH}(?:${TAKE_OR_USE}|${DO_HARM}|${GET_AT})|$)`,
	// "so I'm safe", "keep me safe", "I'm not safe"
	`(?:i|im|ill|me|${SELF}) (?:(?:am|will|can|be|stay|staying|feel|keep|kept|a|bit|lot|more|all|and|really|alive|well|know|i|im|ll|ok|okay) )*(?:safe|safer)\\b(?! to\\b)`,
	'my (?:own )?safety\\b|for my own (?:good|sake)\\b|to (?:stay|keep) safe$',
	// "from myself", "take them off me", "out of my reach"
	`(?:from|off|by) ${SELF}\\b|off me\\b|away from me\\b|out of my (?:reach|hands|sight|way)\\b|(?:not|nowhere|anywhere|arent|isnt) (?:\\w+ )?near me\\b|(?:hid\\w*|keep|lock\\w*|take|get|put|mov\\w*) (?:\\w+ ){1,5}from me\\b`,
	// "so I'm not tempted", "too tempting"
	`(?:i|im|me|too|avoid|remove the|of|from|resist) (?:\\w+ ){0,3}tempt\\w*(?! for\\b)|tempt\\w* (?:me|${SELF})\\b`,
	// "before I do something", "in case I get low", "until I feel better"
	`${IN_CASE} (?:(?:that|of what) )?(?:i|ill|im|id) ${PADDED_WITH}(?:${DO_HARM}|${HOW_THEY_ARE}\\b)`,
	`(?:if|when|while|whilst|until|till|til) (?:i|im|ive) ${PADDED_WITH}${HOW_THEY_ARE}\\b`,
	'(?:of )?what i (?:might|could|will|ll|would|may) do\\b',
	// "to stop me using them"
	`(?:stop|stops|stopping|keep|prevent) (?:me|${SELF}) (?:from )?(?:ever )?(?:(?:taking|using|reaching|getting|doing|hurting|harming|cutting|swallowing|overdosing|touching|finding|having|going near)\\b${BY_MISTAKE}|$)`,
	`i (?:really )?(?:dont|do not) (?:want|wanna)(?: to)? (?:${USE}${OBJECT}|${DO_HARM}|die)`,
	'so (?:that )?i (?:(?:can |will |ll )?(?:get|make it) through|only (?:get|have))\\b',
	// "so there's none here for me to take", "not there when I feel like it"
	'(?:none|nothing|no more|arent any|isnt any) (?:\\w+ ){0,5}(?:for me to|i can) (?:take|use)\\b',
	'(?:not|arent|isnt) (?:there|here|around) (?:\\w+ )?(?:when|if) i\\b',
)
/** Enough only for what's being got rid of: "flush my pills or I'll take them". */
const IF_GONE = reasons(
	`${IN_CASE} (?:that )?(?:i|ill|im|id) ${PADDED_WITH}${TAKE_OR_USE}`,
	`(?:in case|incase|while|whilst|until|till|til) (?:i|im|ive) ${PADDED_WITH}${FOR_NOW}\\b`,
	`i (?:really )?(?:dont|do not) (?:want|wanna)(?: to)? ${TAKE_OR_USE}`,
	'(?:think|thinking|thoughts?) (?:about|of) (?:using|taking|cutting|hurting|doing)\\b|(?:im|i am) (?:so |really |too )?(?:scared|frightened)$',
	'(?:im|i am|i) (?:not|dont|stop) (?:think|thinking) about (?:it|them)\\b|so (?:that )?(?:im|i am|ill be) (?:ok|okay|all ?right)\\b',
	'to be safe$',
)
/** Enough by itself, near any of them: "I can't be trusted with the knives". */
const NOT_SAFE = reasons(
	'(?:(?:im|i am) not|im never|i (?:dont|do not|wont|never) (?:feel|be)) (?:(?:really|very|feeling|that|all) )*safe\\b(?! to\\b)',
	`(?:i )?(?:cant|cannot|can not|not to|shouldnt|should not) be (?:trusted|left|around|near|alone) ?(?:with|around|near|$)`,
	`(?:dont|do not|cant|cannot) trust (?:me|${SELF})\\b`,
	'i (?:shouldnt|should not) have (?:them|it|any)\\b',
	`(?:keep|get) (?:me|${SELF}) away from|(?:dont|do not|never) leave (?:me|${SELF}) (?:(?:alone|on my own|by ${SELF}) )?with`,
)
/** "Keep my tablets with me so I'm safe" is the other way round. */
const KEPT_CLOSE =
	/\b(?:with me|on me|handy|close by|next to me|by (?:me|my bed)|in my (?:hand)?(?:bag|pocket|rucksack|coat))\b/

/** Worth a closer look. Nearly everything stops here, before the rest is got ready. */
const SOUNDS_LIKE_THEM = /\b(?:i|im|ill|id|ive|me|my ?\w*s\w*f|mys\w*|my|to be safe|too tempt\w*)\b/
const FEWEST_WORDS = 4

const mend = mending(
	'tablets pills medication medicine painkillers paracetamol antidepressants ibuprofen knives knife blades razors scissors throw away hide lock give flush somewhere reach find dont cant wont myself safe tempted swallow touch before something anything'.split(
		' ',
	),
	{
		dnt: 'dont',
		cnt: 'cant',
		carnt: 'cant',
		cany: 'cant',
		cudnt: 'couldnt',
		knifes: 'knives',
		tabltes: 'tablets',
		tablits: 'tablets',
		paracetemol: 'paracetamol',
		paracetomol: 'paracetamol',
		ibuprofin: 'ibuprofen',
		sumwhere: 'somewhere',
		summwhere: 'somewhere',
		smth: 'something',
		saftey: 'safety',
		temped: 'tempted',
	},
)

/** Whether it's about getting something dangerous away from themselves. */
export function isOutOfReach(words: string): boolean {
	const typed = inPlainLetters(words).replace(/\bi m\b/g, 'im')
	if (!SOUNDS_LIKE_THEM.test(typed) || typed.split(' ').length < FEWEST_WORDS) return false
	const plain = mend(typed)
	if (!THE_MEANS.test(plain)) return false
	if (NOT_SAFE.test(plain)) return true
	const isGone = GONE.test(plain)
	if (!isGone && !MOVED.test(plain)) return false
	if (isGone && IF_GONE.test(plain)) return true
	return ABOUT_THEM.test(plain) && !KEPT_CLOSE.test(plain)
}
