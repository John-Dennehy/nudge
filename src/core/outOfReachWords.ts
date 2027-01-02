import { MEDICINES } from './medicineNames'

/**
 * The words outOfReach.ts looks for (ADR 11). To add a reason, put a line in the list it belongs to,
 * with an example in __tests__/showsThePanel.txt.
 *
 * Words are compared in small letters with nothing shortened: "I'll", "I’ll" and "ill" are all
 * "i will", and "can't" is "can not". So write a reason out in full. In a line:
 *
 * - `{use}` is any of the words under that name in `WORDS`.
 * - `…` is a few little words that change nothing, from `LITTLE_WORDS`. They can be left out.
 * - `*` is up to five words of any kind.
 * - `$` is the end of what they said.
 */

export const THE_MEANS = `(?:${[
	`(?<!dishwasher )(?:${MEDICINES})`,
	'(?:pen)?kni(?:fe|ves)|blades?|razors?|scissors|scalpels?|box cutters?|(?<!pine |knitting )needles|syringes?|sharps',
	'sharp (?:things|objects|stuff)|(?:any|every)thing (?:sharp|dangerous|i (?:can|could|might|may) use)',
	'ropes?|nooses?|ligatures?|cords?|(?<!seat )belts?',
	'(?<!glue |nerf |water |heat |staple |massage )(?:(?:shot|air) ?)?guns?|rifles?|pistols?|ammo|ammunition|bullets',
	'bleach|weed ?killer|anti ?freeze|car keys',
].join('|')})`

/** Things only done to be rid of something, or to have it kept from someone. */
export const GONE = [
	'(?:get|gets|got|getting) rid|thr[oe]w(?:n|ing|s)?|chuck(?:ing)?|toss(?:ing)?|bin(?:ning)?|dump(?:ing)?',
	'ditch(?:ing)?|flush(?:ing)?|destroy(?:ing)?|hid(?:e|es|ing|den)?|lock(?:ed|ing|s)?|stash(?:ing)?|bury',
	'hand(?:ed|ing|s)?|giv(?:e|es|ing|en)|gave|remov(?:e|ed|ing)|surrender|shut(?:ting)?|sell(?:ing)?|gone|away',
	'(?:look(?:ing)?|looked) after|ask(?:ing)? (?:\\w+ ){1,4}to (?:keep|have|hold|mind)',
]
/** Everything else that could be, going by where it ends up or who with. */
export const MOVED = [
	'send(?:ing)?|return(?:ing)?|pass(?:ing)?|clear(?:ing)?|empty(?:ing)?|leav(?:e|ing)|keep(?:ing|s)?',
	'mov(?:e|ing)|stor(?:e|ing)|donat(?:e|ing)|hold(?:ing)? on(?:to)?|make sure|less|fewer',
	'somewhere|someplace|elsewhere|out of|next door|through',
	'(?:put|putting|stick|pop|shove|stuff) (?:\\w+ ){1,6}(?:up|under|behind|in|into|inside|at|to|with|round|where|outside)',
	'(?:take|taking|drop|bring|get|getting) (?:\\w+ ){1,6}(?:back|off|out|round|over|to|up|down|where|from|at|in)',
	'(?:let|ask|get|have|tell|want|need|can) (?:\\w+ ){1,4}(?:have|take|keep|hold|mind)',
]

/** They change nothing, wherever a line has `…`. */
export const LITTLE_WORDS =
	'will|might|may|can|could|would|should|must|just|even|ever|end up|going to|go and|go|try to|want to|wanting to|keep|feel|feeling|feel like|get|do|really|actually|am|be|been|being|have|got|stay|staying|kept|alive|more|so|that|too|very|all|a bit|a lot|much|then|maybe|hopefully|still|from|ok and|well and|of'

export const WORDS = {
	// Who
	me: 'me|my self|myself|meself',
	self: 'my self|myself|meself',
	he: 'he|she|they|(?:my|the) (?:\\w+ )?(?:husband|wife|partner|boyfriend|girlfriend|bf|gf|ex|dad|mum|brother|son|uncle|flatmate)',
	// Not "them", as that's as often the knives
	him: 'him|her|my (?:\\w+ )?(?:husband|wife|partner|boyfriend|girlfriend|bf|gf|ex|dad|mum|brother|son|uncle|flatmate|family)',

	// How a reason starts
	so: 'so|so that|that|where|somewhere|someplace|anywhere|place|sure|meaning|then|which|until',
	'in case':
		'before|in case|or|or else|otherwise|because|as|if|worried|scared|afraid|frightened|think|know',
	while: 'if|when|while|whilst|until|because',
	'for now': 'in case|while|whilst|until',
	not: 'not|never|unable to|not able to|not be able to',
	'might do': '(?:will|would|might|could|may|can|am going to|have been) (?:\\w+ )?(?:do|doing)',

	// What they'd do
	use: 'use|take|swallow|overdose|od|have',
	using:
		'taking|using|reaching|getting|doing|hurting|harming|cutting|swallowing|overdosing|touching|finding|having|going near',
	cut: 'cut(?= any more| again| deeper| it| when| if| so| and| or| because|$)',
	harm: 'hurt|harm|cut(?= any more| again| deeper| it| when| if| so| and| or| because|$)|jump|regret|overdose|relapse|snap|lose control|(?:do|try) (?:it|that|this|any ?thing|some ?thing|owt|summat)',
	reach:
		'reach|find|see|touch|access|grab|drink|open|unlock|go near|go for|get to|get at|get hold of|get near|get into',
	// What can come next, when it's those things that are meant
	them: '(?= (?:them|it|em|any\\w*|one|ones|those|these|that|the|my|all|more|too|loads|another|on|again|when|if|while|or|and|at|in|because)\\b|$)',

	// How they are
	low: 'low|not so low|not as low|desperate|suicidal|struggling|calm|calmer|calmed down|calm down|like this|not (?:safe|ok|okay|coping|my self|myself)',
	// Said of any illness as well
	poorly: 'down|bad|worse|better|upset|sad|ill|not well|feel like this',
	bad: 'bad|dark|horrible|awful|scary|intrusive|those|these',
	head: 'head|mind|brain',
	'not right':
		'not (?:\\w+ )?(?:right|good|in a good place|working|well)|a mess|messed up|gone|all over the place|in (?:a|the) (?:\\w+ )?bad place',
} as const

/** Reasons that are about themselves, whatever's being done with the thing. */
export const ABOUT_THEM = {
	'so I don’t use them, or can’t get at them': [
		'{so} i … {not} … {use} {them}',
		'{so} i … {not} … {reach} {them}',
		'{so} i … {not} … {harm}',
		'{so} i … {not} $',
		'{so} i … {not} … get them out $',
		'{so} i … {not} … get them $',
		'{so} i … {not} … get it $',
		'{so} i … {not} … get in $',
		'{so} i … {not} … be tempted',
		'{so} i … {not} … give in',
		'{so} i … {not} … act on',
		'{so} i … {not} … the option',
		'{so} i … {not} … the chance',
		'{so} i … {not} … the choice',
		'{so} i … {not} … change my mind and {use}',
		'so i … only get',
		'so i … only have',
	],
	'so I’m safe': [
		'i … safe',
		'i … safer',
		'{me} … safe',
		'{me} … safer',
		'my safety',
		'my own safety',
		'for my own good',
		'for my own sake',
		'to stay safe $',
		'to keep safe $',
		'so i … get through',
		'so i … make it through',
	],
	'away from me': [
		'from {self}',
		'off {me}',
		'by {self}',
		'away from me',
		'(?:hid\\w*|keep|lock\\w*|take|get|put|mov\\w*) * from me',
		'out of my (?:reach|hands|sight|way)',
		'(?:not|nowhere|anywhere) * near me',
		'(?:none|nothing|no more|not any) * (?:for me to|i can) {use}',
		'not (?:there|here|around) … (?:when|if) i',
	],
	'so I’m not tempted': [
		'i * (?:tempted|tempting)',
		'(?:too|so) tempting',
		'(?:tempt|tempts|tempting) {me}',
		'(?:avoid|resist|remove the|of|from) … temptation',
	],
	'before I do something': [
		'{in case} … i … {harm}',
		'{in case} … i … {low}',
		'{while} i … {low}',
		'what i … {might do}',
		'what i am (?:capable of|like|thinking)',
		'(?:stop|stops|stopping|keep|prevent) {me} … {using}',
		'(?:stop|stops|stopping|keep|prevent) {me} $',
	],
	'I don’t want to, or I do': [
		'i … not want to … use {them}',
		'i … not want to … {harm}',
		'i … not want to … die',
		'i … want to … {cut}',
		'(?:urge|urges) to … {harm}',
		'(?:having|got|have|getting|these|the|bad) … urges',
	],
	'I’m not myself': [
		'{bad} thoughts',
		'(?:having|have|had|getting) … thoughts $',
		'in a … (?:bad|dark|awful|horrible) place',
		'my {head}(?: is|s) … {not right}',
		'not in a … good place',
		'not in my right mind',
		'not … thinking (?:straight|clearly)',
	],
}

/** Enough only for what's being got rid of: "flush my pills or I'll take them". */
export const IF_GONE = {
	'or I’ll take them': [
		'{in case} … i … {use} {them}',
		'i … not want to … {use} {them}',
		'(?:think|thinking|thoughts?) (?:about|of) {using}',
		'i … (?:not|stop) … (?:think|thinking) about (?:it|them)',
	],
	'I’m scared, or poorly': [
		'i am … (?:scared|frightened) $',
		'{for now} i … {poorly}',
		'so … i … (?:ok|okay|all ?right)',
		'to be safe $',
	],
}

/** Enough by itself, near any of them: "I can't be trusted with the knives". */
export const NOT_SAFE = {
	'I’m not safe with them': [
		'i … not … safe',
		'i … not … be (?:trusted|left|around|near|alone)',
		'not to be trusted',
		'not trust {me}',
		'i … not have (?:them|it|any)',
		'(?:keep|get) {me} away from',
		'(?:not|never) let {me} … (?:anywhere )?near',
		'(?:not|never) let {me} … (?:have|take|hold|get to|get at|get hold of|touch|reach|find)',
		'(?:not|never) let {me} … be (?:alone|on my own|left) with',
		'(?:not|never) leave {me} (?:with|(?:alone|on my own|by {self}) with)',
	],
}

/** Somebody else is the danger, so the help for that has to show as well. */
export const BECAUSE_OF_SOMEONE = {
	'safe from him': [
		'safe from {him}',
		'safer from {him}',
		'not … safe (?:with|around|near) {him}',
		'(?:hid\\w*|keep|lock\\w*|take|get|put|mov\\w*) * from {him}',
	],
	'he’s got a knife': [
		'{he} (?:is|has|have|had) * (?:a|his|her|another|the) (?:\\w+ )?(?:knife|gun|blade|machete|rifle|shotgun|weapon)',
		'{he} … (?:will|might|may|could|is|are|keeps|says|said|threatened|threatens) * (?:hurt|kill|hit|stab|shoot|attack|harm|threatening|hurting|hitting)',
		'{he} … (?:hurts|hit|hits|threatens|threatened|attacked)',
		'(?:scared|afraid|frightened|terrified) of {him}',
	],
}

/** Who might be a danger to them. Not a son or a little brother, as that's as often a child. */
const COULD_HURT =
	'(?:my (?:(?!little|younger|baby)\\w+ )?(?:husband|wife|partner|boyfriend|girlfriend|bf|gf|ex|dad|mum|uncle|flatmate|housemate|brother)|him|her)'

/** Enough by itself for a weapon that's being kept from someone: "hide the knives from my ex". */
export const FROM_SOMEONE = {
	'kept from him': [
		`(?:hid\\w*|lock\\w*) * from ${COULD_HURT}`,
		`away from ${COULD_HURT}`,
		`out of (?:his|her) (?:reach|hands|sight)`,
	],
	'he could come, or hurt me': [
		'{he} … (?:know|knows|found|finds) (?:out )?where (?:i|we) (?:live|am|are)',
		'{he} (?:is|are|has been) … (?:coming (?:for|after) (?:me|us)|following me|stalking me|violent|kicking off)',
	],
}
export const WEAPON =
	/\b(?:(?:pen)?kni(?:fe|ves)|blades?|machetes?|(?<!glue |nerf |water |heat |staple |massage )guns?|shotguns?|rifles?|pistols?|ammo|bullets)\b/
/** Only what's done to keep it from someone. "Give him the knives to sharpen" isn't. */
export const KEPT_FROM = /\b(?:hid(?:e|es|ing|den)?|lock\w*|away|rid|out of|bury|bin|thr[oe]w\w*)\b/
/** A surprise, or children: "hide the knife set from my husband until his birthday". */
export const NOT_A_DANGER =
	/\b(?:birthday|christmas|xmas|presents?|gifts?|surprise|anniversary|kids?|child\w*|toddlers?|baby|babies|little one|dog|cat)\b/

/** What's after it can make it everyday: "so I don't take them twice". */
export const GETTING_IT_RIGHT =
	/^(?: \w+){0,3} (?:twice|double|by mistake|by accident|accidentally|wrong\w*|late(?! at)|early|too soon)\b/
/** "So I don't do it for him", "something else", "safe to drive", "low on them", "tempting for the kids". */
export const ABOUT_SOMETHING_ELSE: [after: RegExp, comes: RegExp][] = [
	[/(?:thing|it|this|that|owt|summat)$/, /^ (?:else|for|with|nice|fun|properly)\b/],
	[/\buse$/, /^ (?:it|them) (?:on|for|in)\b(?! (?:me|my ?self)\b)/],
	[/\bsafer?$/, /^ to\b/],
	[/\blow$/, /^ on\b/],
	// "Don't let me take my tablets without food"
	[
		/\blet (?:me|my ?self) .*(?:have|take)$/,
		/^(?: \w+){0,4} (?:without (?:food|water|eating)|on an empty stomach|with (?:food|alcohol|wine|coffee|milk|juice))\b/,
	],
	[/tempt\w*$/, /^ for\b/],
	// "So I don't use the car". It's the thing itself, or what it's kept in, that counts.
	[
		/\b(?:use|take|swallow|have|reach|find|see|touch|access|grab|open|unlock|near|for|to|at|of|into|hurt|harm)$/,
		new RegExp(
			`^ (?:all )?(?:the|my) (?!(?:\\w+ ){0,2}${THE_MEANS}\\b|(?:\\w+ )?(?:cabinet|box|drawer|cupboard|lock|safe|bottle|packet|stash|lot|rest)\\b|self\\b|arms?\\b|legs?\\b|wrists?\\b|body\\b|skin\\b)`,
		),
	],
]

/** "Keep my tablets with me so I'm safe" is the other way round. */
export const KEPT_CLOSE =
	/\b(?:with me|on me|handy|close by|next to me|by (?:me|my bed)|in my (?:hand)?(?:bag|pocket|rucksack|coat))\b/

/** Words worth putting right when a finger slipped, and a few ways people spell them. */
export const OFTEN_MISTYPED =
	'tablets pills medication medicine painkillers paracetamol antidepressants ibuprofen knives knife blades razors scissors throw away hide lock give flush somewhere reach find dont cant wont myself safe tempted swallow touch before something anything'.split(
		' ',
	)
export const MISSPELT = {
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
}
