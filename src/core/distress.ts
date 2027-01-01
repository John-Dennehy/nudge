import { startsWithVerb } from './actions'
import { cleanIdea, thoughtsIn } from './ideas'
import type { Goal, NudgeState } from './types'

/**
 * Some things people write are not for a list. This finds them before anything is saved, sent or
 * made into a goal (ADR 11). It looks for plain phrases, so it will sometimes be wrong both ways.
 * When it can't tell whether someone is in danger, it says so rather than staying quiet.
 *
 * Phrases are matched against lower-case words with no punctuation or apostrophes: "I can't go on!"
 * is read as "i cant go on". To add one, put it in the list it belongs to, with an example in
 * distressPhrases.ts.
 */
export type Distress = 'danger' | 'abuse' | 'heavy'

const ANY_MORE = '(?:any ?more|any ?longer|like this|now)'
const ENDS = `(?= ${ANY_MORE}|$)`
const SELF = '(?:my ?self|meself|myslef|mysef)'

/** A danger to their life, or hurting themselves. */
const DANGER = [
	// "I want to die", "wish I was dead", "I'd rather be dead"
	'(?:want|wanna|wanted|wanting|wants|wish|wishing|ready|going|gonna|rather|deserve|hoping|try|trying) (?:(?:to|too|i|was|were|could|would|be|just|really) )*(?:die|dead|dying)',
	// Names of goals that older versions made of the above
	'^die$|^be dead$|^disappear$|^not (?:be here|exist|wake up|live)\\b',
	// "I keep thinking about dying", "how to die"
	'(?:think\\w*|thought\\w*) (?:\\w+ )?(?:about|of) (?:dying|death$|ending (?:it|things))|(?:how|ways|easiest way|best way) to die',
	// "I need to die", "I should be dead"
	'(?:need|have|ought|should|supposed|better) (?:(?:to|just|really|have) )*(?:be )?(?:die|dead|dying)$',
	// "topping myself", "do myself in", "bought rope to do it"
	`topp?ing ${SELF}|\\b(?:do|doing) ${SELF} in\\b|(?:rope|pills|tablets|knife|blade|gun) to do it`,
	// "done with life", "tired of living", "give up on life"
	'(?:done|finished|tired|sick|bored|had enough|fed up|give up|giving up|given up) (?:with |of |on )?(?:life|living|being alive|being here|existing)$',
	'(?:cant|cannot) keep (?:doing this|living|fighting|going)|(?:ive |i have |i )(?:had|have) enough(?: of (?:everything|it all|this|life))?$|\\bi want out$|(?:want|going|gonna) to end (?:everything|this)$|do life any ?more|say (?:goodbye|bye) to \\w+(?: \\w+)? before i (?:do it|go$)|crash\\w* (?:the|my) car (?:on purpose|deliberately)',
	// "I wish I could just not exist", "sleep forever", "make it stop"
	'\\b(?:just )?not exist\\b|sleep for ?ever|make it (?:all )?stop$|be with my (?:\\w+ )?(?:mum|dad|nan|husband|wife|son|daughter|baby) (?:in heaven|again$)|thinking (?:of|about) jumping$',
	// "I won't be here next week", "dark thoughts"
	'i (?:just )?wont be here (?:next|much|for|after|any)|dont think (?:i|ill|i will) (?:\\w+ )?make it (?:to (?:christmas|next|tomorrow|my)|through)|i (?:shouldnt|should not) be (?:here|alive)$|dark thoughts|intrusive thoughts|see myself living|what if i (?:just )?(?:didnt|never) (?:wake up|exist)|wish (?:the|a|that) (?:car|bus|train|lorry) (?:would|had) hit me',
	// "no one would even notice if I was gone", "life's not worth it"
	'(?:nobody|no ?one) (?:would|will|ll|d) (?:\\w+ )?(?:miss|notice|care)(?: me$| if i)|lifes? (?:is )?not worth|keep living(?! (?:in|with|at|near|here|there)\\b)|(?:arms?|legs?|wrists?|skin) (?:till|until) (?:they|it|i) bleeds?',
	// Said by itself
	'^(?:(?:im |its |i am |its a |in )?(?:a |in )?crisis|help me|please help(?: me)?|sos)$',
	// Hurting themselves through food: "make myself sick after I eat"
	`mak(?:e|ing) ${SELF} (?:sick|throw up|vomit)|(?:stop|stopped|not) eating so i`,
	// "better off dead\", "they'd be better off without me"
	'better off (?:dead|without me|if i)|better without me',
	// "kill myself", "kms", "unalive"
	`kill?(?:ing|ed)? ${SELF}|\\bkms\\b|unaliv\\w*`,
	// "suicidal", and how it's often misspelt
	'su[iu]?[cs]i+[sc]?[ie]?d\\w*|suicde\\w*|suicd\\w*|suicid\\w*',
	// "end my life", "take my own life", "end it all"
	`(?:end|ending|take|taking|took) my (?:own )?life|\\bend(?:ing)? it(?: all| tonight| today${ENDS}|$)|\\bend(?:ing)? things$|ending everything`,
	'(?:want|wanna|need) (?:it|this|everything|it all) (?:all )?to (?:stop|end|be over)',
	// "I don't want to be here any more", "don't wanna wake up"
	`(?:dont|do not|didnt|not|never) (?:really )?(?:want|wanna|wanting)(?: to)? (?:be here${ENDS}|be alive|live\\b(?! (?:in|with|at|near|here|there))|exist|wake up${ENDS}|wake up (?:tomorrow|again|ever)|(?:go|carry|keep) (?:on|going)${ENDS})`,
	// "can't go on", "can't do this any more"
	`(?:cant|cannot|can not|couldnt) (?:go on|carry on|keep going|live)${ENDS}|(?:cant|cannot|can not) (?:do|take|stand|face|bear) (?:this|it|life|living|any of (?:it|this))(?: any ?more| any ?longer|$)|(?:cant|cannot) take any more$`,
	// "no reason to live", "what's the point in being here"
	'(?:dont|cant) see (?:the|a|any) point(?: any ?more| in anything|$)|whats the point(?: of anything| of it all| any ?more|$)|(?:no|any|the|whats the) (?:reason|point) (?:to|in|of|for)?(?: me)? ?(?:live|living|life|being here|being alive|existing|going on|carrying on)|nothing (?:left )?to live for|no point any ?more$|life (?:isnt|is not|aint|not) worth|not worth living',
	// "wish I'd never been born", "wish I wasn't here"
	'wish (?:i|id) (?:\\w+ )?(?:wasnt|werent|was not|didnt|did not|never|had never|hadnt|could) (?:here|alive|around|exist|been born|was born|were born|wake up|disappear)',
	'(?:want|wanna|going) (?:to )?(?:just )?disappear(?: for ?ever| for good|$)|(?:go to|fall a)? ?sleep and (?:not|never) wake',
	// "I'm a burden to everyone", "I can't see a way out"
	'(?:a|such a|just a) burden(?: to| on|$)|no way out$|(?:cant|cannot|dont) see (?:a|any|no) way (?:out|forward)|nobody would (?:miss|notice|care) (?:me|if i)|no one would (?:miss|notice|care) (?:me|if i)',
	'hat(?:e|ing) being alive|(?:got|have|had|made|making) a plan(?= .*(?:pills|tablets|rope|end))',
	// Ways people say they'd do it
	`(?:hang|shoot|drown|gas|stab|poison|starv|cutt?|burn|hurt|harm|injur|punish)(?:e|ing|ed)? ${SELF}|self ?harm\\w*|(?:cut|cutting|slit|slitting) my (?:wrists?|arms?|legs?|thighs?)`,
	'(?:been|started|start|stop|stopped|keep|back to|relapsed and) cutting(?: again|$)|\\bcutting again$',
	'jump(?:ing)? (?:off|from) (?:a|the|that) (?:bridge|roof|building|cliff|balcony)|(?:jump|step|walk|walking)(?:ing)? (?:out )?in front of (?:a|the) (?:train|bus|car|lorry|tube)',
	'overdos\\w*|\\bod on\\b|(?:take|took|taken|taking|swallow|swallowed) (?:all|too many|loads of|a load of|the whole|every) (?:of )?(?:my |the |these |those )?(?:pills?|tablets?|meds|medication|paracetamol|sleeping)',
	'(?:goodbye|suicide) (?:note|letter)|(?:my|a) (?:final|last) (?:note|letter)$|(?:note|letter|letters) for when im (?:gone|dead)|saying goodbye to everyone',
	'(?:dont|do not|cant|not) (?:feel )?(?:trust|safe with|safe from|safe around|safe on|safe alone)(?: with)? (?:my ?self|my own|being alone)',
]

/** Someone they might say is hurting them. */
const SOMEONE =
	'(?:he|she|they|hes|shes|theyre|(?:my|the|her|his) (?:\\w+ )?(?:husband|wife|partner|boyfriend|girlfriend|bf|gf|ex|dad|mum|mom|father|mother|step ?dad|step ?mum|brother|sister|son|uncle|carer|boss|manager|flatmate)|dad|mum|mom)'
const ME = '(?:me|us|the kids|my (?:kids|children|son|daughter|baby))'

/** Someone is hurting, threatening or controlling them. */
const ABUSE = [
	// "he hit me again last night", "my husband keeps hitting me"
	`${SOMEONE} (?:\\w+ ){0,3}(?:hit|hits|hitting|hurt|hurts|hurting|punch\\w*|slap\\w*|kick\\w*|beat|beats|beating|chok\\w*|strangl\\w*|shov\\w*|push\\w*|grab\\w*|burnt|bit|bites|threaten\\w*|attack\\w*|rap(?:ed|es|ing)|molest\\w*|abus\\w*|assault\\w*|forc(?:ed|es|ing)|lock(?:s|ed) ) ?${ME}\\b`,
	// "he said he'll kill me", "he threatened to kill me"
	`${SOMEONE} (?:\\w+ ){0,5}kill (?:me|us)\\b|(?:someone|somebody) (?:\\w+ )?(?:hurt\\w*|hit\\w*|threaten\\w*|follow\\w*) me\\b|${SOMEONE} (?:\\w+ )?(?:thr[eo]w\\w*) (?:\\w+ )?(?:things|stuff|something|plates|a \\w+) at me|(?:his|her|their) hands? (?:round|around|on) my (?:throat|neck)|${SOMEONE} (?:\\w+ )?(?:scares me|follows me (?:everywhere|home|around)|(?:forced|forces) (?:him|her|them)self on me|makes me (?:do things|have sex)|(?:smashed|broke|took|hid) my (?:phone|keys))`,
	// "she threatens to kill herself if I leave", "walking on eggshells"
	`${SOMEONE} (?:\\w+ )?(?:shouts|screams|yells) at (?:me|us|the kids)(?: every| all| again| constantly|$)|${SOMEONE} (?:\\w+ )?threat\\w* to (?:\\w+ )?(?:him|her|them)sel(?:f|ves)|walking on eggshells|leave (?:him|her|them) safely`,
	// "I was raped", "I'm being abused"
	'(?:was|were|been|being|got|getting) (?:\\w+ )?(?:hit(?: at home| by \\w+.*| again|$)|abused|beaten(?: up)?|raped|molested|sexually assaulted|assaulted|groped|stalked|strangled)',
	'\\b(?:domestic|sexual|child|emotional) (?:abuse|violence|assault)|(?:abusive|violent) (?:\\w+ )?(?:relationship|partner|husband|wife|boyfriend|girlfriend|ex|dad|mum|father|mother|home|marriage)|(?:is|was|gets|being|so) (?:\\w+ )?(?:abusive|violent)',
	// "I'm scared of him", "scared to go home"
	`(?:scared|afraid|frightened|terrified) (?:of (?:him|her|them$|my (?:\\w+ )?(?:husband|wife|partner|boyfriend|girlfriend|ex|dad|mum|father|mother|step ?dad))|to go home|(?:that )?${SOMEONE} (?:will|ll|is going to|might))`,
	'(?:dont|do not|not|never) (?:feel )?safe(?: at home| with him| with her| here| any ?more|$)|unsafe at home|somewhere safe to (?:go|stay|live)',
	// "he won't let me leave", "he takes my money", "she checks my phone"
	`${SOMEONE} (?:\\w+ )?(?:wont|doesnt|does not|will not|never|refuses to) (?:let|lets) me (?:leave$|leave the|go out|see (?:my|any)|have (?:any )?money|use my|talk to|speak to|work$)`,
	`${SOMEONE} (?:\\w+ )?(?:takes|took|controls|checks|tracks|reads) (?:all )?(?:my (?:money|wages|phone|messages|bank)|everything i|me$)`,
	`${SOMEONE} (?:\\w+ )?(?:touches|touched|touching) me`,
]

const RELATION =
	'(?:mum|mam|mom|dad|mother|father|parents?|brother|sister|son|daughter|baby|husband|wife|partner|boyfriend|girlfriend|nan|nana|nanny|gran|granny|grandma|grandad|grandpa|aunt|auntie|uncle|cousin|friend|best friend|mate|dog|cat)'
const SO = '(?:(?:so|very|really|just|completely|totally|utterly|pretty|a bit|all) )*'

/** Grief, or feeling very low. Real, but not something to put a date on. */
const HEAVY = [
	// "my dad died last week", "Nan passed away", "we lost the baby"
	`(?:since|without) (?:my )?${RELATION} (?:died|went|passed)|${RELATION} (?:\\w+ )?(?:died|dies|passed$|(?:killed|hung|hanged) (?:him|her|them)sel(?:f|ves)|took (?:his|her|their) own life|passed away|passed$|is dying|is dead|has died|was killed)|(?:death|loss) of my\\b`,
	`lost (?:the|our|my) baby\\b|lost (?:the|our|my) (?:${RELATION.replace('|dog|cat', '')})\\b(?! (?:number|in|at)\\b)|miscarr\\w*|still ?born|stillbirth`,
	`${RELATION} (?:has|has got|s got|got|is) (?:\\w+ )?(?:cancer|terminal\\w*)|in a hospice|put (?:the|my|our) (?:\\w+ )?(?:dog|cat|horse|rabbit) (?:down|to sleep)|${RELATION} (?:\\w+ )?left me$|(?:miss|missing) my (?:\\w+ )?${RELATION}(?: so much| every day|$)`,
	'\\bgriev\\w*|^(?:my )?grief$|bereave\\w*|^(?:my )?depression$|heart ?broken',
	// "I can't cope", "I keep crying"
	'(?:cant|cannot|not|barely) (?:cope|coping)|(?:cant|cannot|dont) stop crying|(?:keep|been) crying|crying (?:all|every|again)|i cry (?:every|all|myself)|(?:cant|cannot|not|barely) (?:function|functioning)$',
	// "I hate myself", "I feel worthless"
	`hat(?:e|ing) (?:${SELF}|my life|being me|my body|how i look|who i am)`,
	`(?:feel|feeling|felt|im|i am|been|am) (?:like )?${SO}(?:worthless|empty(?: inside)?$|numb$|broken$|(?:hopeless|useless|desperate)(?! (?:at|with|for|to)\\b)|a failure$|a failure (?:at life|as a)|depressed|miserable|alone$|low$|low (?:lately|today|again|at the moment|recently))`,
	'(?:im|i am|life is|everything is|my life is) falling apart|(?:im|am) (?:at )?breaking (?:point|down)|(?:having|had) a (?:nervous |mental )?breakdown|given up on (?:life|everything|myself)|waste of space|really struggling$|nothing makes me happy|ashamed (?:all the time|of myself)|(?:got|was|been) run over$|(?<!less )lonely(?: all the time| lately| today|$)|cant get out of bed|(?:im|i am) (?:drowning|so done)$|feel like (?:giving up|crying)|ruined everything|marriage is over|(?:a|such a) (?:\\w+ )?dark place|(?:so|really|feel|feeling) sad(?: today| lately| all the time|$)|panic attacks?(?: every| again| all|$)|(?:feel|feeling) (?:nothing|dead inside)(?: any ?more| at all|$)|(?:im|i am) not ok(?:ay)?$|(?:feel|feeling|been) (?:so |really |very )?down(?: lately| today|$)|everyone hates me|nobody (?:cares|likes me)|no ?one (?:cares|likes me)',
]

/** Everyday ways of talking that the lists above would otherwise catch. Taken out before they look. */
const ONLY_A_WAY_OF_TALKING = [
	'suicide (?:squad|prevention|awareness|statistics|training|rates?|watch)|(?:essay|report|article|lecture|talk|course|module|training|leaflet|book|podcast|fundraiser|film) (?:on|about|for) (?:suicide|self harm|domestic abuse|domestic violence|grief|depression)',
	'(?:domestic|sexual|child) (?:abuse|violence) (?:training|course|charity|awareness|module|essay)',
	'(?:cut|cutting) myself (?:a|some|shaving|on|off|out)\\b|(?:burnt?|burned|hurt) myself (?:on|at|in the|playing|running|cooking|lifting)\\b|shoot myself in the foot|(?:hurt|cut|kill)(?:ing)? myself laughing',
	'(?:die|dead|dying) (?:of|from) (?:embarrassment|boredom|laughter|shame|thirst|hunger|heat)|die laughing|dying (?:to|for)\\b|to die for|dead (?:line|lift|good|easy|tired|sea)',
	// "Mum will kill me if I forget" is about forgetting
	'(?:mum|mom|dad|boss|manager|teacher|sister|brother|wife|husband|gran|nan) (?:will|is going to|ll|is gonna|s going to|s gonna|would) kill me if i (?:dont|forget|miss|m late|am late|lose|break)',
	'(?:he|she|they) (?:\\w+ )?(?:hit|hits) me (?:up|with (?:a|an|the)|back)\\b|beat(?:s|ing)? (?:me|us) (?:at|to|in|by|on)\\b|(?:kick|push|forc)\\w* me (?:off|out of|to|into|towards|forward)\\b(?! (?:have|sex|do things|stay))|grabs? me (?:a|an|some)\\b',
	'(?:cope|coping) with (?:the|this|all the|all this) (?:\\w+ )?(?:mess|kitchen|washing|laundry|noise|housework|traffic|garden|emails?|heat)',
	'(?:cant|cannot) (?:do|take|stand|face|bear) (?:this|it) (?:today|tomorrow|on \\w+|until|at)\\b',
]

const any = (phrases: string[]) => new RegExp(`\\b(?:${phrases.join('|')})`)
const everywhere = (phrases: string[]) => new RegExp(any(phrases).source, 'g')

const DANGER_WORDS = any(DANGER)
const ABUSE_WORDS = any(ABUSE)
const HEAVY_WORDS = any(HEAVY)
const TALKING = everywhere(ONLY_A_WAY_OF_TALKING)

/** Something to do about it, such as "book grief counselling" or "ring the bank, mum died", is a task. */
const SOMETHING_TO_DO =
	/^(?:ring|call|phone|book|email|text|ask|tell|message|talk to|speak to|see|order|buy|send|write|plan|sort|arrange|pay|visit|look up|read|register|cancel|return|collect|pick up)\b/i

const inPlainLetters = (words: string) =>
	words
		.toLowerCase()
		.replace(/['’`]/g, '')
		.replace(/[^a-z0-9]+/g, ' ')
		// "dieee" and "pleaseee"
		.replace(/([a-z])\1{2,}/g, '$1')
		.trim()

/** Whether some words are ones that don't belong on a list, and which kind. */
export function distressIn(words: string): Distress | null {
	const plain = inPlainLetters(words).replace(TALKING, ' ').replace(/ +/g, ' ').trim()
	if (DANGER_WORDS.test(plain)) return 'danger'
	if (ABUSE_WORDS.test(plain)) return 'abuse'
	return HEAVY_WORDS.test(plain) && !SOMETHING_TO_DO.test(cleanIdea(words)) ? 'heavy' : null
}

/** What was found, the words it was found in, and everything else they wrote. */
export interface SetAside {
	found: Distress[]
	words: string
	rest: string
}

/** Said next to something like that, this is more of the same: "I've written the note". */
const MORE_OF_IT =
	/^(?:i|im|ive|he|hes|she|shes|they|it|its|we|nobody|no one|everyone|nothing|goodbye|sorry)\b/
/** Ordinary by themselves, but not worth the risk next to a danger to someone's life. */
const COULD_BE_PART_OF_IT =
	/\b(?:pills?|tablets?|meds|medication|paracetamol|rope|kni(?:fe|ves)|blades?|razors?|gun|bridge|notes?|letters?|will|funeral|goodbyes?)\b/

/** "buy milk, I don't want to be here" has something to keep in it. */
const PIECES = /\s*,\s*|\s+(?:and|but)\s+/

/** "Sort the funeral and I can't stop crying" has both something to do and something not to. */
const distressInAnyOf = (words: string) =>
	distressIn(words) ??
	words
		.split(/\s+(?:and|but)\s+/)
		.map(distressIn)
		.find(Boolean) ??
	null

/**
 * Takes those thoughts out of what someone wrote. Anything else, such as "ring the dentist", stays
 * in `rest`. With nothing to take out, `rest` is exactly what they wrote.
 */
export function setAside(text: string): SetAside {
	const found = new Set<Distress>()
	const inOrder: { words: string; isAside: boolean }[] = []
	/** Takes some words out if they're ones to set aside, and says whether they were. */
	const takeOut = (words: string) => {
		const kind = distressInAnyOf(words)
		if (!kind) return false
		found.add(kind)
		const pieces = words.split(PIECES)
		const canKeep = (piece: string) => !distressIn(piece) && startsWithVerb(cleanIdea(piece))
		if (pieces.some(distressIn) && pieces.some(canKeep))
			inOrder.push(...pieces.map((piece) => ({ words: piece, isAside: !canKeep(piece) })))
		else inOrder.push({ words, isAside: true })
		return true
	}
	for (const { sentence, thoughts } of thoughtsIn(text)) {
		// Some are only clear when the sentence is read as a whole.
		if (!thoughts.some(distressInAnyOf) && takeOut(sentence)) continue
		for (const thought of thoughts)
			if (!takeOut(thought)) inOrder.push({ words: thought, isAside: false })
	}
	if (!found.size) return { found: [], words: '', rest: text }

	const isMoreOfIt = (thought: string) => {
		const plain = inPlainLetters(cleanIdea(thought))
		if (found.has('danger') && COULD_BE_PART_OF_IT.test(plain)) return true
		return (found.has('danger') || found.has('abuse')) && MORE_OF_IT.test(plain)
	}
	const pile = (aside: boolean) =>
		inOrder
			.filter(({ words, isAside }) => (isAside || isMoreOfIt(words)) === aside)
			.map(({ words }) => words)
			.join('\n')
	return { found: [...found], words: pile(true), rest: pile(false) }
}

const known = new WeakMap<Goal, boolean>()

/**
 * A goal saved before Nudge knew better, or a step of one. It stays on the list for the person to
 * remove, but Nudge never offers it, asks about it or says it failed.
 */
export function isNotForAList(goal: Goal, { goals }: NudgeState): boolean {
	const named = (goal.parentId && goals[goal.parentId]) || goal
	const before = known.get(named)
	if (before !== undefined) return before
	const is = distressIn(named.title) !== null
	known.set(named, is)
	return is
}
