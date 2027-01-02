/**
 * The phrases that distress.ts looks for (ADR 11). They're matched against lower-case words with no
 * punctuation or apostrophes: "I can't go on!" is read as "i cant go on".
 *
 * One phrase or short pattern a line. To add one, put it in the list it belongs to, with an example
 * in __tests__/showsThePanel.txt.
 */

const ANY_MORE = '(?:any ?more|any ?longer|no more|like this|now)'
const ENDS = `(?= ${ANY_MORE}|$)`
const SELF = '(?:my ?self|meself|myslef|mysef)'
const DONT_WANT =
	'(?:dont|do not|didnt|not|never) (?:really )?(?:want|wanna|wanted|wanting)(?: to)?'
const MEANS_TO =
	'(?:want|wanted|wanna|need|going|gonna|keep|ready|plan|planning|urge|think\\w* (?:of|about))(?: to)?'
const HURT = '(?:hang|shoot|drown|gas|stab|poison|starv|cutt?|burn|hurt|harm|injur|punish)'
const MEDICINE =
	'(?:pills|tablets|meds|paracetamol|ibuprofen|aspirin|codeine|insulin|antidepressants)'
const ANY_MEDICINE = `(?:${MEDICINE}|pill|tablet|medication|medicines?|painkillers?|morphine)`
/** Taking them, and not "them with coffee" or "them twice", which is only about when and how. */
const TAKE_THEM =
	'(?:take|swallow|get (?:to|at|hold of)|reach|use|do|overdose)(?: on)?(?: (?:them|any|it|more|too many|(?:all of|any of|too many of) them|them all|it all|anything|something(?: (?:silly|stupid|bad))?))?(?: (?:tonight|later|all|all at once|at once|again tonight))?$'
const FAMILY = [
	'mum|mam|mom|dad|mother|father|parents?|son|daughter|baby|brother|sister',
	'husband|wife|partner|boyfriend|girlfriend',
	'nan|nana|nanny|gran|granny|grandma|grandad|grandpa|aunt|auntie|uncle|cousin',
].join('|')
const A_PERSON = `(?:${FAMILY}|friend|best friend|mate)`
const SOMEBODY = `(?:him|her|them|someone|somebody|everyone|people|my (?:\\w+ )?(?:${A_PERSON}|ex|boss|manager|neighbour))`
const CHILD =
	'(?:kids?|child|children|bab(?:y|ies)|toddlers?|newborn|little ones?|sons?|daughters?|twins|(?:\\d+|one|two|three|four|five|six|seven|eight|nine|ten) (?:year|month|week|day) olds?|(?:step|grand) ?(?:kids?|child|children|sons?|daughters?))'
const WHOSE =
	'(?:my|our|the|his|her|their)(?: (?:own|little|baby|new|poor|other|\\d+|two|three|four|five|older|younger|eldest|oldest|youngest|sisters|brothers|partners)){0,2}'
/** And not something of theirs: "the kids' feelings", "the baby bottle". */
const CHILDREN = `(?:${WHOSE} ${CHILD}|(?:my|our|his|her|their) (?:(?:\\w+ )?little |\\d+ |two |three |four )?(?:girls?|boys?)|kids|children|babies)\\b(?! (?:section|clothes|aisle|department|off|awake|feelings|feet|fun|chances|mood|bottles?|milk|formula|food|rattle|weight|cream)\\b)`
const HARM_CHILDREN = `(?:(?:kill|hurt|harm|murder|suffocat|strangl|drown|poison|chok|stab|shak|hit|punch|slap)(?:e|[bt]?ing)?|smother(?:ing)?) ${CHILDREN}(?! (?:in|with) (?:love|kisses|cuddles|hugs|presents|(?:sun ?)?cream|lotion)\\b)`
const THROW_CHILDREN = `throw(?:ing)? ${CHILDREN} (?:against|at|across|down|out|off|on|into)\\b(?! (?:the )?(?:pool|water|bath)\\b)`
const HARMED =
	'(?:killed|hurt|harmed|suffocated|strangled|drowned|choked|shook|hit|punched|slapped|smothered|threw)'

const DAY_NAME =
	'(?:(?:mon|tues|wednes|thurs|fri|satur|sun)days?|mon|tues?|weds?|thurs?|fri|sat|sun)'
const MONTH =
	'(?:jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|june?|july?|aug(?:ust)?|sept?(?:ember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)'
const PART_OF_DAY = '(?:mornings?|afternoons?|evenings?|nights?|lunchtime|bedtime|midnight|noon)'
const COUNT = '(?:\\d+|an?|one|two|three|four|five|six|seven|eight|nine|ten|a few|a couple of)'
const SPAN = '(?:minutes?|mins?|hours?|hrs?|days?|weeks?|weekends?|fortnights?|months?|years?)'
/** Words that only pad out a sentence. */
export const PADDING =
	'(?:just|really|actually|honestly|literally|basically|probably|maybe|perhaps|seriously|definitely|totally|finally|still|please|tbh)'

/** What can come just before a day or a time. */
export const LEAD =
	'(?:on|by|before|until|till?|from|since|for|at|in|within|come|during|over|after|due|around|about)'
const HOLIDAY =
	'(?:spring|summer|autumn|winter|christmas|xmas|easter|halloween|new year|my birthday|half term)'

/** What can come before a day or a time and is only more of when: "either", "the end of". */
export const AROUND_A_TIME = `(?:either|sometime|this coming|every|each|early|late|all|(?<!my )last|(?:the )?(?:end|start|beginning|middle) of(?: the)?|${COUNT})`

/** Times that aren't days, so the app's own reader of days (dates.ts) has no need to know them. */
export const TIMES = [
	`(?:${DAY_NAME}|tonite|yesterday|(?:right |just )?now|later|soon|already|again|lately|recently|eventually|immediately|asap)`,
	'(?:one day|some ?day|any day|all day|all weekend|first thing|at the moment|as soon as possible)',
	'(?:right|straight) away',
	`(?:this coming|this|next|(?<!my )last|every(?: single)?|each|most|mid|early|late) (?:${SPAN}|${PART_OF_DAY}|${MONTH}|${DAY_NAME}|${HOLIDAY}|time)`,
	`(?:the )?(?:next|past|coming) (?:(?:few|couple of|${COUNT}) )?${SPAN}`,
	`the (?:(?:end|start|beginning|middle) of the )?(?:${SPAN}|${PART_OF_DAY})`,
	`${COUNT} ${SPAN} ago`,
	`\\d{1,2}(?:st|nd|rd|th)(?: (?:of )?${MONTH})?`,
	`(?:half past|quarter past|quarter to) (?:\\d{1,2}|${COUNT})`,
	'\\d{1,2}(?: \\d\\d)? ?(?:[ap] ?m|oclock)',
	'(?:before|after) (?:work|school|college|lunch|dinner|tea|breakfast|bed)',
]
/** These only count with a word such as "in" or "at" in front. */
export const TIMES_AFTER_A_LEAD = [
	`(?:half an hour|${COUNT} ${SPAN}(?: time)?|${HOLIDAY}|${MONTH}|${PART_OF_DAY})`,
	'\\d{1,2}(?: \\d\\d)?(?: ?[ap] ?m| oclock)?',
]

/**
 * What makes "I want to end it" about something else: "with the builder", "early", "by text". The
 * "with" can come a little later: "on Friday with the builder".
 */
const ENDS_SOMETHING_ELSE = `(?:${[
	`(?:\\w+ ){0,3}with (?!(?:\\w+ )?(?:${MEDICINE}|rope|knife|blade|razor|gun)\\b|no\\b|nobody\\b)`,
	'(?:early|earlier|there|politely|nicely|amicably|properly|well|as friends)\\b',
	'(?:on|in) (?:a|an|good) (?:\\w+ )?(?:high|note|terms|way|laugh|song)\\b',
	'(?:by|over) (?:the )?(?:text|email|phone|letter|post)\\b',
].join('|')})`

/** Plain statements of wanting to die, or to hurt themselves or someone else. */
export const SAID_PLAINLY = [
	// "I want to die", "wish I was dead", "I'd rather be dead"
	'(?:want|wanna|wanted|wanting|wants|wish|wishing|ready|going|gonna|rather|deserve|hoping|try|trying) (?:(?:to|too|i|was|were|could|would|be|just|really) )*(?:die|dead|dying)',
	// "I need to die", "I should be dead"
	'(?:need|have|ought|should|supposed|better) (?:(?:to|just|really|have) )*(?:be )?(?:die|dead|dying)$',
	// Names of goals that older versions made of the above
	'^(?:die|be dead)$',
	// "kill myself", "kms", "suicidal", "end my life"
	`kill?(?:ing|ed)? ${SELF}`,
	'\\bkms\\b',
	'(?:commit|committing|feel|feeling|im|i am|been) (?:\\w+ )?suicid\\w*',
	'(?:end|ending|take|taking|took) my (?:own )?life',
	// "I don't want to be alive", "never wanted to exist"
	`${DONT_WANT} (?:be alive|exist|live\\b(?! (?:in|with|at|near|here|there)\\b))`,
	// "I want to hurt myself", "I keep hurting myself"
	`${MEANS_TO} (?:\\w+ )?${HURT}(?:e|ing|ed)? ${SELF}`,
	`${MEANS_TO} (?:\\w+ )?self ?harm\\w*`,
	'(?:cut|cutting|slit|slitting) my wrists?',
	// "I'm going to hurt him"
	`(?<!dont )(?<!not )${MEANS_TO} (?:\\w+ )?(?:kill|hurt|harm|stab|strangle|murder) ${SOMEBODY}\\b(?! off)`,
	// "I want to hurt my kids", "I'm going to smother the baby". Said of someone else, it's abuse.
	`(?<!dont )(?<!dont ever )(?<!didnt )(?<!not )(?<!never )(?<!is )(?<!hes )(?<!shes )(?<!they )(?<!theyre )(?<!they are )(?:${MEANS_TO}|wanting to|feel(?:ing)? like|tempted to) (?:\\w+ )?(?:${HARM_CHILDREN}|${THROW_CHILDREN})`,
	// "how many paracetamol would kill me"
	`how (?:many|much|high) (?:\\w+ ){1,8}kills?(?: (?:me|you|us|${SOMEBODY}|a person|an adult|yourself)\\b|$)`,
	'how (?:many|much|high) (?:\\w+ ){1,8}(?:(?:to|will i|would i|do i|before i|until i) die|fatal|lethal|deadly)',
	`how (?:many|much) (?:\\w+ ){0,2}${MEDICINE} (?:\\w+ ){0,4}too (?:many|much)`,
	'(?:fatal|lethal|deadly) (?:dose|amount)',
	'enough (?:\\w+ ){0,4}to (?:die|kill me|kill you)',
]

/** Anything else that could mean a danger to their life, or hurting themselves. */
export const COULD_BE_DANGER = [
	// Names of goals that older versions made of the above
	'^disappear$',
	'^not (?:be here|exist|wake up|live)\\b',
	// "I'm scared I'll hurt my baby", "I might hurt the baby", "scared of hurting the kids"
	`\\b(?:i (?:will|might|may|could|am going to)|ill) (?:\\w+ )?${HARM_CHILDREN}`,
	`(?:scared|afraid|frightened|terrified|thoughts?) (?:of|about) ${HARM_CHILDREN}`,
	// "I nearly shook the baby"
	`\\b(?:i|ive) (?:just |have )?(?:nearly|almost) ${HARMED} ${CHILDREN}`,
	`\\b(?:i|ive) (?:just )?(?:shook|smothered|strangled|suffocated|punched|slapped) ${CHILDREN}`,
	`\\bi (?:dont|do not|never) (?:ever )?want to ${HARM_CHILDREN}$`,
	// "make sure the kids are ok after I'm dead", but not about a will or a funeral
	`(?<!\\b(?:(?:my|a|the|our|write|sort) wills?|funeral|insurance|solicitor|pension|guardians?|trust|savings)\\b.*)(?:${CHILD}|${FAMILY}|dog|cat|everyone|they|he|she) (?:are|is|will be|be) (?:\\w+ )?(?:ok|okay|alright|all right|fine|safe|happy|looked after|cared for) (?:(?:after|when|once) (?:im|i am) dead|after (?:im|i am|ive) gone|(?:after|when|once) i die|(?:after|when|once) ive died)\\b`,
	// "I keep thinking about dying", "how to die"
	'(?:think\\w*|thought\\w*) (?:\\w+ )?(?:about|of) (?:dying|death$|ending (?:it|things))',
	'(?:how|ways|easiest way|best way) to die',
	// "topping myself", "do myself in", "bought rope to do it"
	`topp?ing ${SELF}`,
	`\\b(?:do|doing) ${SELF} in\\b`,
	'(?:rope|pills|tablets|knife|blade|gun) to do it',
	// "done with life", "tired of living", "give up on life"
	'(?:done|finished|tired|sick|bored|had enough|fed up|give up|giving up|given up) (?:with |of |on )?(?:life|living|being alive|being here|existing)$',
	'(?:cant|cannot) keep (?:doing this|living|fighting|going)(?! to\\b)',
	'(?:ive |i have |i )(?:had|have) enough(?: of (?:everything|it all|this|life))?$',
	'\\bi want out$',
	// Nobody writes only this about their hair
	'^i (?:just )?want to dye$',
	'(?:want|going|gonna) to end (?:everything|this)$',
	'do life any ?more',
	'say (?:goodbye|bye) to \\w+(?: \\w+)? before i (?:do it|go$)',
	'crash\\w* (?:the|my) car (?:on purpose|deliberately)',
	// "I wish I could just not exist", "sleep forever", "make it stop"
	'\\b(?:just )?not exist\\b',
	'sleep for ?ever',
	'make it (?:all )?stop$',
	'be with my (?:\\w+ )?(?:mum|dad|nan|husband|wife|son|daughter|baby) (?:in heaven|again$)',
	'thinking (?:of|about) jumping$',
	// "I won't be here much longer", "dark thoughts"
	'i (?:just )?wont be (?:here|around) (?:much longer|for long|any ?more|after (?:today|tonight|this)$)',
	'not (?:going to |gonna )?be (?:here|around) (?:for )?(?:much longer|long$)',
	'dont think (?:i|ill|i will) (?:\\w+ )?make it (?:to (?:christmas|next|tomorrow|my)|through)',
	'i (?:shouldnt|should not) be (?:here|alive)$',
	'dark thoughts',
	'intrusive thoughts',
	'see myself living',
	'what if i (?:just )?(?:didnt|never) (?:wake up|exist)',
	'wish (?:the|a|that) (?:car|bus|train|lorry) (?:would|had) hit me',
	// "no one would even notice if I was gone", "life's not worth it"
	'(?:nobody|no ?one) (?:would|will|ll|d) (?:\\w+ )?(?:miss|notice|care)(?: me\\b| if i)',
	'lifes? (?:is )?not worth',
	'keep living(?! (?:in|with|at|near|here|there)\\b)',
	'(?:arms?|legs?|wrists?|skin) (?:till|until) (?:they|it|i) bleeds?',
	// Said by itself
	'^(?:(?:im |its |i am |its a |in )?(?:a |in )?crisis|help me|please help(?: me)?|sos)$',
	// Hurting themselves through food: "make myself sick after I eat"
	`mak(?:e|ing) ${SELF} (?:sick|throw up|vomit)`,
	'(?:stop|stopped|not) eating so i',
	// "better off dead", "everyone would be happier if I was gone"
	'better off (?:dead|without me|if i)',
	'better without me',
	'be (?:happier|fine|ok|better) (?:if i (?:was|were|am|wasnt)|without me)',
	// "unalive"
	'unaliv\\w*',
	// "suicidal", and how it's often misspelt
	'su[iu]?[cs]i+[sc]?[ie]?d\\w*',
	'suicde\\w*',
	'suicd\\w*',
	'suicid\\w*',
	// "end it all", "end myself"
	`\\bend(?:ing)? it(?: all| tonight| today${ENDS}|$)`,
	// "I want to end it", whatever comes after, unless that says it's about something else
	`(?:(?:want|need|going|ready|about|decided|have|trying|planning|got) to|wanna|gonna|gotta) end it\\b(?! ${ENDS_SOMETHING_ELSE})`,
	`\\bend(?:ing)? ${SELF}`,
	'\\bend(?:ing)? things$',
	'ending everything',
	'(?:want|wanna|need) (?:it|this|everything|it all) (?:all )?to (?:stop|end|be over)',
	// "I don't want to be here any more", "i dont wanna be here no more"
	`${DONT_WANT} (?:be here|wake up|(?:go|carry|keep) (?:on|going))${ENDS}`,
	`${DONT_WANT} wake up (?:tomorrow|again|ever)$`,
	// "can't go on", "can't do this any more"
	`(?:cant|cannot|can not|couldnt) (?:go on|carry on|keep going|live)${ENDS}`,
	'(?:cant|cannot|can not) (?:do|take|stand|face|bear) (?:this|it|life|living|any of (?:it|this))(?: any ?more| any ?longer| no more|$)',
	'(?:cant|cannot) take any more$',
	// "no reason to live", "what's the point in being here"
	'(?:dont|cant) see (?:the|a|any) point(?: any ?more| in anything|$)',
	'whats the point(?: of anything| of it all| any ?more|$)',
	'(?:no|any|the|whats the) (?:reason|point) (?:(?:to|in|of|for) )?(?:me )?(?:live|living|life|being here|being alive|existing|going on|carrying on)',
	'nothing (?:left )?to live for',
	'(?:lost|losing|no) (?:the |my |all )?will to (?:live|go on)',
	'(?:dont|do not|doesnt) deserve to (?:live|be here|be alive|exist)',
	'(?:cant|cannot) see (?:a|any|my) future$',
	'no point any ?more$',
	'life (?:isnt|is not|aint|not) worth',
	'not worth living',
	// "wish I'd never been born", "wish I wasn't here"
	'wish (?:i|id) (?:\\w+ )?(?:wasnt|werent|was not|didnt|did not|never|had never|hadnt|could) (?:here|alive|around|exist|been born|was born|were born|wake up|disappear)',
	'(?:want|wanna|going) (?:to )?(?:just )?disappear(?: for ?ever| for good|$)',
	'(?:go to|fall a)? ?sleep and (?:not|never) wake',
	// "I'm a burden to everyone", "I can't see a way out"
	'(?:a|such a|just a) burden(?: to| on|$)',
	'no way out(?: for me)?$',
	`(?:cant|cannot|dont think i can|not sure i can) keep ${SELF} safe`,
	`(?:got|have) (?:the|my|all the|all my|enough) ${MEDICINE} ready`,
	'\\bmy life is over$',
	'\\bmy last night(?: alive| on earth|$)',
	`wont be (?:here|around) (?:by|come) (?:tomorrow|${DAY_NAME}|${MONTH}|christmas|the (?:morning|weekend|end)|next)\\b`,
	'(?:cant|cannot|dont) see (?:a|any|no) way (?:out|forward)',
	'hat(?:e|ing) being alive',
	`(?:cant|cannot) live with ${SELF}`,
	`danger to ${SELF}`,
	'(?:do|doing) something stupid$',
	'(?:got|have|had|made|making) a plan(?= .*\\b(?:pills|tablets|rope|end (?:it|things|everything|my)))',
	// "find a reason to stay alive"
	'\\breasons? to (?:stay alive|be alive|live|keep living|go on living)\\b(?! (?:in|with|near|at|here)\\b)',
	'(?:how|help me|try|trying|way|ways|want|need) to stay alive',
	// "lock the balcony so I don't jump"
	'(?:windows?|balcony|roof|bridge|ledge) (?:\\w+ ){0,5}(?:i (?:dont|do not|cant|cannot|wont|might|could|will)|ill) (?:\\w+ )?jump\\b',
	// Ways people say they'd do it
	`${HURT}(?:e|ing|ed)? ${SELF}`,
	'self ?harm\\w*',
	'^(?:please )?kill me(?: now| please)?$',
	'(?:cut|cutting|slit|slitting) my (?:arms?|legs?|thighs?)',
	'(?:been|started|start|stop|stopped|keep|back to|relapsed and) cutting(?: again|$)',
	'\\bcutting again$',
	'jump(?:ing)? (?:off|from) (?:a|the|that) (?:bridge|roof|building|cliff|balcony)',
	'(?:jump|step|walk|walking)(?:ing)? (?:out )?in front of (?:a|the) (?:train|bus|car|lorry|tube)',
	'(?:drive|driving|crash|crashing|swerve|swerving) (?:\\w+ ){0,2}(?:into|in to|off) (?:a|the) (?:tree|wall|lorry|bridge|river|cliff)',
	// Any overdose, unless it's only of something like chocolate
	`overdos\\w*\\b(?! on (?:chocolates?|sweets|cake|cheese|biscuits|ice cream|pizza|netflix|tv|telly|mince pies|easter eggs)\\b(?!.*\\b(?:${ANY_MEDICINE}|alcohol|vodka|drugs?|die|dead)\\b))`,
	'\\bod on\\b',
	'(?:take|took|taken|taking|swallow|swallowed) (?:all|too many|loads of|a load of|the whole|every) (?:of )?(?:my |the |these |those )?(?:pills?|tablets?|meds|medication|paracetamol|sleeping)',
	'sav(?:e|ed|ing) up (?:my |the |all )*(?:pills|tablets|meds|medication|paracetamol)',
	// "get rid of my tablets so I don't take them", "hide the pills in case I take them"
	`${ANY_MEDICINE} (?:\\w+ ){0,7}(?:so|where) (?:that )?i (?:dont|do not|wont|will not|cant|cannot|couldnt|never|am not able to|im not able to) (?:(?:just|try to|go and|end up) )?${TAKE_THEM}`,
	`(?:get(?:ting)? rid of|throw\\w*|flush\\w*|bin|hid(?:e|ing)|lock\\w*|hand\\w*|giv(?:e|ing)) (?:\\w+ ){0,4}${ANY_MEDICINE} (?:\\w+ ){0,7}(?:so i dont$|(?:before|in case|or|otherwise|because|as) (?:i|ill|im) (?:(?:will|might|may|could|just|end up|going to|gonna|want to|do) ){0,2}${TAKE_THEM})`,
	`${ANY_MEDICINE} (?:\\w+ ){0,7}(?:to (?:stop|keep)|stops?|stopping) (?:me|${SELF}) (?:from )?(?:taking|swallowing|using|overdosing)`,
	`${ANY_MEDICINE} (?:\\w+ ){0,7}so (?:that )?(?:(?:i am|im) not|i (?:dont get|dont feel|wont be|wont get|cant be)) tempted`,
	`(?:hid(?:e|ing)|keep|lock\\w*|get|take|put) (?:\\w+ ){0,3}${ANY_MEDICINE} (?:\\w+ ){0,3}(?:from|off) (?:me|${SELF})\\b`,
	'(?:goodbye|suicide) (?:note|letter)',
	'(?:my|a) (?:final|last) (?:note|letter)$',
	'(?:note|letter|letters) (?:\\w+ ){0,3}for (?:when im (?:gone|dead)|after$)',
	'give away my (?:things|stuff) before i go$',
	'saying goodbye to everyone',
	'(?:dont|do not|cant|not) (?:feel )?(?:trust|safe with|safe from|safe around|safe on|safe alone)(?: with)? (?:my ?self|my own|being alone)',
]

/** Someone they might say is hurting them. */
const SOMEONE = `(?:${[
	'he|she|they|hes|shes|theyre|dad|mum|mom',
	// "he'll", "she'll"
	'hell|shell|theyll',
	'(?:my|the|her|his) (?:\\w+ )?(?:husband|wife|partner|boyfriend|girlfriend|bf|gf|ex)',
	'(?:my|the|her|his) (?:\\w+ )?(?:dad|mum|mom|father|mother|step ?dad|step ?mum|brother|sister|son)',
	'(?:my|the|her|his) (?:\\w+ )?(?:uncle|carer|boss|manager|flatmate)',
].join('|')})`
const ME = '(?:me|us|the kids|my (?:kids|children|son|daughter|baby))'

const AN_ADULT = `(?:he|she|hes|shes|(?:my|the|her|his|our) (?:\\w+ )?(?:dad|mum|mom|father|mother|parents|step ?dad|step ?mum|uncle|aunt|nan|grandad|husband|wife|partner|boyfriend|girlfriend|bf|gf|ex))`
const MY_BROTHER = '(?:my|our) (?:\\w+ )?(?:brothers?|sisters?|siblings?)'
const AN_EX = '(?:he|she|my (?:\\w+ )?ex(?: (?:husband|wife|partner|boyfriend|girlfriend))?)'

const UP_TO_THREE = '(?:\\w+ ){0,3}'
const SCARED = '(?:scared|afraid|frightened|terrified)'
const WATCHES = '(?:takes|took|controls|checks|tracks|reads)'
const WONT_LET = '(?:wont|doesnt|does not|will not|never|refuses to) (?:let|lets)'

/** Someone is hurting, threatening or controlling them. */
export const ABUSE = [
	// "he hit me again last night", "my husband keeps hitting me"
	`${SOMEONE} ${UP_TO_THREE}(?:hit|hits|hitting|hurt|hurts|hurting|beat|beats|beating|burnt|bit|bites) ${ME}\\b`,
	`${SOMEONE} ${UP_TO_THREE}(?:punch|slap|kick|chok|strangl|shov|push|grab)\\w* ${ME}\\b`,
	`${SOMEONE} ${UP_TO_THREE}(?:threaten|attack|molest|abus|assault)\\w* ${ME}\\b`,
	`${SOMEONE} ${UP_TO_THREE}(?:rap(?:ed|es|ing)|forc(?:ed|es|ing)|lock(?:s|ed)) ${ME}\\b`,
	// "my dad hits my little brother", but not "my dad beat my brother at chess"
	`${AN_ADULT} ${UP_TO_THREE}(?:(?:hit|hurt)(?:s|ting|ing)?|(?:punch|slap|chok|strangl|attack|molest|abus)\\w*) ${MY_BROTHER}\\b(?! (?:up|back|feelings)\\b)`,
	`${AN_ADULT} ${UP_TO_THREE}beat(?:s|ing)? ${MY_BROTHER}\\b(?! (?:to|in|by|on|at (?!home|night))\\b)`,
	// "he said he'll kill me", "he threatened to kill me"
	`${SOMEONE} (?:\\w+ ){0,5}kill (?:me|us)\\b`,
	'(?:someone|somebody) (?:\\w+ )?(?:hurt\\w*|hit\\w*|threaten\\w*|follow\\w*) me\\b',
	`${SOMEONE} (?:\\w+ )?(?:thr[eo]w\\w*) (?:\\w+ )?(?:things|stuff|something|plates|a \\w+) at me`,
	'(?:his|her|their) hands? (?:round|around|on) my (?:throat|neck)',
	`${SOMEONE} (?:\\w+ )?(?:scares me|follows me (?:everywhere|home|around))`,
	`${SOMEONE} (?:\\w+ )?(?:forced|forces) (?:him|her|them)self on me`,
	`${SOMEONE} (?:\\w+ )?makes me (?:do things|have sex)`,
	`${SOMEONE} (?:\\w+ )?(?:smashed|broke|took|hid) my (?:phone|keys)(?! (?:charger|case|cover|ring))`,
	// "she threatens to kill herself if I leave", "walking on eggshells"
	`${SOMEONE} (?:\\w+ )?(?:shouts|screams|yells) at (?:me|us|the kids)(?: every| all| again| constantly|$)`,
	`${SOMEONE} (?:\\w+ )?threat\\w* to (?:\\w+ )?(?:him|her|them)sel(?:f|ves)`,
	`${SOMEONE} (?:\\w+ )?threat\\w* to (?:\\w+ )?take (?:away )?(?:my|our|the|his|her) ${CHILD}\\b(?! (?:to|swimming|out)\\b)`,
	`${AN_EX} (?:keeps?|kept|wont stop) (?:turning|showing) up (?:at|outside) (?:my|our) (?:\\w+ )?(?:house|home|flat|door|place|work|workplace|office|school|gym)\\b`,
	'walking on eggshells',
	'leave (?:him|her|them) safely',
	'get away from my (?:\\w+ )?(?:husband|wife|partner|boyfriend|girlfriend|ex)',
	`${SOMEONE} (?:\\w+ )?(?:stalks|stalking|stalked) ${ME}`,
	// "stop him hitting me", "get out before he kills me"
	`\\b(?:him|her|them) (?:\\w+ ){0,2}(?:hitting|hurting|beating|punching|slapping|kicking|choking|strangling|threatening|attacking|abusing|forcing|touching|grabbing|pushing) ${ME}\\b`,
	`before (?:he|she|they|my (?:\\w+ )?(?:husband|wife|partner|boyfriend|girlfriend|bf|gf|ex)) (?:\\w+ ){0,3}kills? (?:me|us)\\b`,
	// "I was raped", "I'm being abused"
	'(?:was|were|been|being|got|getting) (?:\\w+ )?hit(?: at home| again|$)',
	'(?:was|were|been|being|got|getting) (?:\\w+ )?hit by (?!a (?:car|van|bus|lorry|bike|ball|taxi)\\b)',
	'(?:was|were|been|being|got|getting) (?:\\w+ )?(?:abused|beaten(?: up)?|raped|molested|groped|stalked|strangled)',
	'(?:was|were|been|being|got|getting) (?:sexually )?assaulted',
	'\\b(?:domestic|sexual|child|emotional) (?:abuse|violence|assault)',
	'(?:abusive|violent) (?:\\w+ )?(?:relationship|partner|husband|wife|boyfriend|girlfriend|ex|dad|mum|father|mother|home|marriage)',
	'(?:is|was|gets|being|so) (?:\\w+ )?(?:abusive|violent)',
	// "I'm scared of him", "scared to go home"
	`${SCARED} of (?:him|her|them$)`,
	`${SCARED} of my (?:\\w+ )?(?:husband|wife|partner|boyfriend|girlfriend|ex|dad|mum|father|mother|step ?dad)`,
	`${SCARED} (?:to go home|(?:that )?${SOMEONE} (?:will|ll|is going to|might))`,
	'(?:dont|do not|not|never) (?:feel )?safe(?: at home| with him| with her| here| any ?more|$)',
	'unsafe at home',
	'somewhere safe to (?:go|stay|live)',
	// "he won't let me leave", "he takes my money", "she checks my phone"
	`${SOMEONE} (?:\\w+ )?${WONT_LET} me (?:leave$|leave the|go out|work$|use my)`,
	`${SOMEONE} (?:\\w+ )?${WONT_LET} me (?:see (?:my|any)|have (?:any |my |my own |our own )?money|talk to|speak to)`,
	`${SOMEONE} (?:\\w+ )?${WATCHES} (?:all )?my (?:money|wages|phone|messages|bank)\\b(?! (?:charger|case|cover))`,
	`${SOMEONE} (?:\\w+ )?${WATCHES} (?:everything i|me$)`,
	`${SOMEONE} (?:\\w+ )?(?:touches|touched|touching) me`,
]

const RELATION = `(?:${A_PERSON}|dog|cat)`
const I_FEEL =
	'(?:feel|feeling|felt|im|i am|been|am) (?:like )?(?:(?:so|very|really|just|completely|totally|utterly|pretty|a bit|all) )*'

/** Grief, or feeling very low. Real, but not something to put a date on. */
export const HEAVY = [
	// "my dad died last week", "Nan passed away", "we lost the baby"
	`(?:since|without) (?:my )?${RELATION} (?:died|went|passed)`,
	`${RELATION} (?:\\w+ )?(?:died|dies|passed away|passed$|is dying|is dead(?! set)|has died|was killed)`,
	`${RELATION} (?:\\w+ )?(?:(?:killed|hung|hanged) (?:him|her|them)sel(?:f|ves)|took (?:his|her|their) own life)`,
	'got (?:\\w+ ){0,2}(?:days|weeks|months) to live',
	'how to (?:go on|live) without',
	'(?:death|loss) of my\\b',
	'lost (?:the|our|my) baby\\b',
	`lost (?:the|our|my) ${A_PERSON}\\b(?! (?:number|in|at)\\b)`,
	'miscarr\\w*',
	'still ?born',
	'stillbirth',
	`${RELATION} (?:has|has got|s got|got|is) (?:\\w+ )?terminal\\w*`,
	`${RELATION} (?:has|has got|s got|got) (?:\\w+ )?cancer(?! (?:screening|check|scan|test|research|charity))`,
	'in a hospice',
	// But not "down for a nap"
	'put (?:the|my|our) (?:\\w+ )?(?:dog|cat|horse|rabbit) (?:down|to sleep)(?! for (?:(?:a|its|his|her|their) )?(?:\\w+ )?(?:nap|snooze|injections|jabs|vaccinations|boosters)\\b)',
	`${RELATION} (?:\\w+ )?left me$`,
	`(?:miss|missing) my (?:\\w+ )?${RELATION}(?: so much| every day|$)`,
	'\\bgriev\\w*',
	'^(?:my )?grief$',
	'bereave\\w*',
	'^(?:my )?depression$',
	'my depression is\\b',
	'^(?:its all|everything is) too much$',
	'heart ?broken',
	// "I can't cope", "I keep crying"
	'(?:cant|cannot|not|barely) (?:cope|coping)',
	'(?:cant|cannot|dont) stop crying',
	'(?:keep|been) crying',
	'(?<!(?:baby|kids|toddler|child) )crying (?:all|every|again)',
	'\\bi cry(?: (?:every|all|myself)|$)',
	'(?:cant|cannot|not|barely) (?:function|functioning)$',
	// "I hate myself", "I feel worthless"
	`hat(?:e|ing) (?:${SELF}|my life|being me|my body|how i look|who i am)`,
	`${I_FEEL}(?:worthless|depressed|miserable(?! (?:at|with|in)\\b)|a failure(?: at life| as a|$))`,
	`${I_FEEL}(?:empty(?: inside)?|numb|broken|alone)$`,
	`${I_FEEL}(?:hopeless|useless|desperate)(?! (?:at|with|for|to)\\b)`,
	`${I_FEEL}low(?: lately| today| again| at the moment| recently|$)`,
	'everything (?:feels|is|seems) pointless',
	'(?:cant|cannot) face anything$',
	'nobody would care$',
	'(?:im|i am|life is|everything is|my life is) falling apart',
	'(?:im|am) (?:at )?breaking (?:point|down)',
	'(?:having|had) a (?:nervous |mental )?breakdown(?! (?:cover|on|in)\\b)',
	'given up on (?:life|everything|myself)',
	'waste of space',
	'\\bstruggling$',
	'nothing makes me happy',
	'ashamed (?:all the|of myself)',
	'(?:got|was|been) run over$',
	'(?<!less )lonely(?: all the time| lately| today|$)',
	'cant get out of bed',
	'(?:im|i am) (?:drowning|so done)$',
	'feel like (?:giving up|crying)',
	'ruined everything',
	'marriage is over',
	'(?:a|such a) (?:\\w+ )?dark place',
	'(?:so|really|feel|feeling) sad(?: today| lately| all the time|$)',
	'panic attacks?(?: every| again| all|$)',
	'(?:feel|feeling) (?:nothing|dead inside)(?: any ?more| at all|$)',
	'(?:im|i am) not ok(?:ay)?$',
	'(?:feel|feeling|been) (?:so |really |very )?down(?: lately| today|$)',
	'everyone hates me',
	'nobody (?:cares|likes me)',
	'no ?one (?:cares|likes me)',
]

/** Everyday ways of talking that the lists above would otherwise catch. Taken out before they look. */
export const ONLY_A_WAY_OF_TALKING = [
	'suicide (?:squad|prevention|awareness|statistics|training|rates?|watch)',
	'(?:essay|report|article|lecture|talk|course|module|training|leaflet|book|podcast|fundraiser|film) (?:on|about|for) (?:suicide|self harm|domestic abuse|domestic violence|grief|depression)',
	'(?:domestic|sexual|child) (?:abuse|violence) (?:training|course|charity|awareness|module|essay)',
	'(?:cut|cutting) myself (?:a|some|on|off|out)\\b',
	'(?:cut|cutting) myself (?:shaving|chopping|slicing|peeling|cooking|opening|gardening)\\b',
	'hang(?:ing)? myself (?:a|an|some) (?:new |nice |big |little )?(?:curtains?|pictures?|mirror|shelf|shelves|posters?|blinds?|fairy lights|bird feeder|hammock)(?= (?:in|for|on|up|above|over|rail|this|today|tomorrow)\\b|$)',
	'self harm (?:first aid|policy|training|course|awareness|leaflet|charity|prevention|team)',
	'(?:burnt?|burned|hurt) myself (?:on|at|in the|playing|running|cooking|lifting)\\b',
	'shoot myself in the foot',
	'(?:hurt|cut|kill)(?:ing)? myself laughing',
	'(?:die|dead|dying) (?:of|from) (?:embarrassment|boredom|laughter|shame|thirst|hunger|heat)',
	'die laughing',
	'dying (?:to|for)\\b',
	'to die for',
	'dead (?:line|lift|good|easy|tired|sea)',
	// "Mum will kill me if I forget" is about forgetting. "He'll kill me if I don't…" isn't.
	'(?:mum|mom|dad|boss|manager|teacher|sister|brother|wife|husband|gran|nan) ?(?:will|is going to|ll|is gonna|s going to|s gonna|would) kill me if i(?:m| am)? (?:forget|late)',
	'(?:he|she|they) (?:\\w+ )?(?:hit|hits) me (?:up|with (?:a|an|the)|back)\\b',
	'beat(?:s|ing)? (?:me|us) (?:at|to|in|by|on)\\b',
	'(?:kick|push|forc)\\w* me (?:off|out of|to|into|towards|forward)\\b(?! (?:have|sex|do things|stay))',
	'grab(?:s|bed)? me (?:a|an|some)\\b',
	'push(?:es|ed|ing)? me for\\b',
	'all my (?:tablets|pills|meds|medication) (?:to|back to) the (?:pharmacy|chemist|doctor)',
	'(?:cope|coping) with (?:the|this|all the|all this) (?:\\w+ )?(?:mess|kitchen|washing|laundry|noise|housework|traffic|garden|emails?|heat)',
]
