import { parentOf } from './kinds'
import { isEverydayCall, isHard, reaching } from './reaching'
import type { Goal, NudgeState } from './types'

/**
 * How to speak about something that failed (ADR 14). Nothing jokey, no guess and no other way to do
 * it, unless it's an everyday thing. When unsure, it's the plain screen: that's never wrong.
 *
 * - `urgent`: danger, health or money trouble. What helps is having another go now.
 * - `gentle`: loss, illness and hard news. It can wait.
 */
export type Tone = 'usual' | 'urgent' | 'gentle'

const words = (...all: string[]) =>
	new RegExp(`(?<![\\p{L}\\d-])(?:${all.join('|')})(?![\\p{L}\\d])`, 'iu')

/** Everyday things that only sound like something else. */
const EVERYDAY = words(
	'(?:tennis|squash|badminton|basketball|food) court|terminal \\d|dead (?:batter(?:y|ies)|leaf|leaves|plants?|flowers?|heads?)|wake (?:up|me|.{2,30} up)',
	'gas (?:bill|meter|supplier|readings?)|smoke alarms?|fire ?(?:pit|works?|place)',
)

/** Someone or some pet who has died, or is about to. */
const LOSS = words(
	'funeral\\w*|undertakers?|crematorium|cremat\\w+|cemetery|graveyard|graves?|graveside|gravestone|headstones?|tombstone|coffin|casket|urn|hearse|eulogy|obituary|order of service|wreaths?',
	'bury|buried|burying|burial|ashes|memorials?|remembrance|in memory of|the wake|sympathy|condolences?|bereave\\w*|grie(?:f|ve|ving)|mourn\\w*',
	'died|dead|dying|deaths?|passed away|passed on|hospice|terminal|end of life|stillb\\w+|miscarr\\w+|probate|next of kin',
	"late (?:husband|wife|mother|father|mum|dad|brother|sister|nan|gran|grandad)(?![’'])",
	"(?:husband|wife|mum|dad|nan|gran|grandad|grandma|grandpa|brother|sister|son|daughter)(?:['’]s)? (?:service|old (?:things|clothes)|belongings)",
	"(?:put|putting) .{1,30} (?:down|to sleep)|(?:clear|clean|sort|pack|tidy|empty)(?: (?:out|up))? (?:mum|dad|nan|gran|grandad|grandma|grandpa)['’]s (?:old )?(?:clothes|things|stuff|house|flat|wardrobe|belongings|papers|room)",
)

/** Danger, health, and money trouble. */
const URGENT = words(
	// Danger
	'leak\\w*|gas|flood\\w*|fire|smoke|burst|sparks|carbon monoxide|electric shock|emergenc\\w+|urgent\\w*|asap|danger\\w*|unsafe|threat\\w*|scared|attack\\w*|burgl\\w+|break-?in|broken into|stolen|robbed|locked out|missing (?:person|child|dog|cat)|no heating|no hot water',
	'999|112|101|111|105|116 ?123|police|ambulance|paramedics?|coastguard|samaritans|childline|helplines?|hotlines?|crisis|crimestoppers|(?:ring|call|phone) (?:refuge|shelter|mind|relate|cruse|macmillan)|victim support|safeguarding|social (?:worker|services)',
	// Health
	'a&e|casualty|hospitals?|clinics?|doctors?|drs?|gp|surgery|surgeon|nurses?|midwife|midwives|health visitor|consultant|therapists?|therapy|counsell\\w+|mental health|nhs|vets?|hospitalised',
	'pains?|painful|tooth(?!paste|brush)|toothache|hurts?|hurting|bleeding|chest (?!of)|breath\\w*|chok\\w+|faint\\w*|dizz\\w+|fever|rash|infect\\w+|injur\\w+|wounds?|burns?|broken (?:arm|leg|wrist|ankle|finger|toe|bone)|swollen|swelling|lumps?|symptoms?|seizures?|asthma|inhaler|epipen|insulin|diabet\\w+|allerg\\w+|sick|sickness|poison\\w*|overdose|operation|(?:my|a|the|mri|ct) scan|scan results|x-?ray|biops\\w+|smear|blood (?:test|pressure|sugar)|test results|cancer|chemo\\w*|stroke|heart|pregnan\\w+|contraception|morning after pill',
	'meds|medications?|medicines?|pills|antibiotics|painkillers|injections?|(?:take|have|had|taking) (?:my|the|his|her|their) (?:[\\p{L}-]+ )?(?:tablets?|pills?|vitamins?)',
	// Money trouble
	'debts?|arrears|overdrafts?|overdue|owed?|bailiffs?|evict\\w*|repossess\\w*|final (?:notice|demand|warning)|cut off|disconnect\\w*|bankrupt\\w*|payday loan|loans? (?:company|shark)|stepchange|citizens advice|food ?bank|homeless|universal credit|benefits?|pip|fraud|scam\\w*|hacked|lost card|cancel my (?:bank |credit |debit )?card|payment plan|court|solicitors?',
)
/** Illness of someone else, or a visit to them: there's nothing to have another go at right now. */
const ILLNESS = words(
	'(?:visit|see) .{1,30} in (?:the )?(?:hospital|hospice)|care home|get well',
	"(?:mum|dad|nan|gran|grandad|grandma|grandpa|brother|sister|son|daughter|husband|wife|friend|[\\p{L}]+)(?:['’]s) (?:operation|illness|cancer|chemo\\w*|diagnosis|biops\\w+)",
	'biops\\w+ results|cancer|chemo\\w*|diagnosis',
)

export function toneOfWords(all: string): Tone {
	const said = all.replace(EVERYDAY, '')
	if (LOSS.test(said) || ILLNESS.test(said)) return 'gentle'
	if (URGENT.test(said)) return 'urgent'
	if (isHard(said)) return 'gentle'
	const to = reaching(said)
	// A name Nudge doesn't know could be a helpline.
	return to?.how === 'call' && !isEverydayCall(to.name) ? 'urgent' : 'usual'
}

/** Goes by all there is: its name, what they said about it, and the bigger thing it's a step of. */
export function toneOf(goal: Goal, state: NudgeState): Tone {
	const parent = parentOf(goal, state)
	const all = [
		goal.title,
		goal.smart.specific,
		goal.smart.relevant,
		...(parent ? [parent.title, parent.smart.relevant] : []),
	].map((said) => toneOfWords(said ?? ''))
	return all.find((tone) => tone === 'gentle') ?? all.find((tone) => tone === 'urgent') ?? 'usual'
}
