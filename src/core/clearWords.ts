import { anyPhrase } from './phrases'
import { inSmallLetters } from './writeOut'

/**
 * Words that say by themselves that something is sad or can't wait (ADR 14). Only clear ones, as a
 * serious screen for an everyday thing is wrong too. A word missing here costs little: whatever
 * Nudge doesn't know gets a plain screen that's right for anything.
 */

const anyOf = (...all: string[]) => anyPhrase(all, ['(?<![\\p{L}\\d-])', '(?![\\p{L}\\d])'], 'u')

const FAMILY =
	'mum|mam|mom|dad|nan|nana|gran|granny|grandma|grandad|grandpa|brother|sister|son|daughter|husband|wife|partner'
const PET =
	'dogs?|cats?|pupp(?:y|ies)|kittens?|hamsters?|rabbits?|guinea pigs?|gerbils?|fish|goldfish|budgies?|parrot|tortoise|horses?|pon(?:y|ies)|pets?'
const THEIRS = '(?:(?:the|my|our|his|her|their) )?'

/** Loss, illness and hard news. It can wait. */
const SAD = anyOf(
	'funerals?|undertakers?|crematorium|cremat(?:e|ed|ion)|cemetery|graveyard|graveside|gravestone|headstones?|tombstone|eulogy|obituary|order of service|burial|bereave\\w*|grie(?:f|ve|ving)|mourning|condolences?|sympathy card',
	`died|passed away|stillb\\w+|miscarr\\w+|probate|hospice|(?:the|a|his|her|their|[\\p{L}]+['’]s) death|death certificate|(?:${FAMILY}|friend|he|she)(?: is|['’]s) dying(?! to)|terminally ill|memorial service`,
	`(?:${FAMILY}|${PET}|[\\p{L}]+['’]s|his|her) grave|[\\p{L}]+['’]s ashes|scatter .{0,30}ashes|late (?:${FAMILY})(?![’'])`,
	`(?:bury|burying) ${THEIRS}(?:${PET}|${FAMILY})`,
	`(?:${FAMILY})(?:['’]s)? funeral|for (?:${FAMILY})['’]s service|(?:clear|empty)(?: out)? ${THEIRS}(?:${FAMILY})['’]s (?:old )?(?:clothes|things|stuff|house|flat|wardrobe|belongings|room)`,
	// Said of an animal
	`(?:be|being|been) put (?:down|to sleep)|(?:have|get|having|getting) .{1,30} put (?:down|to sleep)|vets?\\b.{0,40}\\bput(?:ting)? .{1,30} (?:down|to sleep)|put(?:ting)? ${THEIRS}(?:${PET}) (?:down|to sleep)|vets? .{0,20}(?:for|one) (?:the )?last time`,
	`cancer(?! research)|chemo(?:therapy)?|biops(?:y|ies)|diagnosis|(?:${FAMILY}|[\\p{L}]+)['’]s operation|(?:visit|see) .{1,30} in (?:the )?hospital`,
	"(?:we|we are|we[’']re) (?:splitting|breaking) up|divorc(?:e|ing)",
)

/** Danger, health and money trouble. What helps is having another go now. */
const PRESSING = anyOf(
	'(?:a|the|gas|water|ceiling|roof|pipe|boiler) leak(?:s|ing)?|smell(?:s|ing)? (?:of )?gas|on fire|fire brigade|flood(?:ed|ing)|burst pipe|carbon monoxide|electric shock|locked out|no (?:heating|hot water|electricity|power)|emergency (?:plumber|electrician|locksmith|vet|dentist|doctor|appointment|services|housing|number)|an emergency|urgent(?:ly)?',
	'threatened|threatening|attacked|assaulted|burgl(?:ed|ary)|broken into|stolen|robbed|missing (?:person|child)|safeguarding',
	'(?:ring|call|phone|dial|text) (?:999|112|101|111|105|116 ?123|(?:the )?police)|ambulance|paramedics?|coastguard|samaritans|childline|helplines?|crisis (?:team|line|number)|a&e',
	"(?:chest|stomach|back|tooth|ear|belly|bad|my) ?pains?|toothache|(?:can[’']?t|cannot|trouble) breath(?:e|ing)|bleeding|seizures?|heart attack|(?:had|having) a stroke|overdose|antibiotics|insulin|inhaler|epipen|about (?:a|the|my|his|her) lump",
	'(?:take|have|get|collect|pick up|order|had|taken) (?:my|the|his|her|their) (?:(?:morning|evening|daily|night|heart|blood pressure|repeat) )?(?:meds|medication|medicines?|tablets|pills?)(?! (?:out|off|away))',
	'arrears|bailiffs?|evict(?:ed|ion)|repossess\\w*|final (?:notice|demand|warning)|(?:my|our|the|in) debts?|overdrawn|overdraft|payday loan|loan shark|homeless|food ?bank|fraud|scammed|hacked',
)

/** Sad beats pressing, whatever else is said. Null when nothing is clear. */
export function clearTone(...words: string[]): 'gentle' | 'urgent' | null {
	const plain = [...new Set(words.map(inSmallLetters))]
	return SAD.isIn(...plain) ? 'gentle' : PRESSING.isIn(...plain) ? 'urgent' : null
}
