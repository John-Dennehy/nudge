import type { Calibration } from './calibration'
import { type Contact, contactsIn } from './contacts'
import { describeMinutes, endOfDay } from './dates'
import type { DecideContext } from './decide'
import { callIt, isNotForAList } from './distress'
import { listGoals, openSteps } from './journal'
import { minutesOf, parentOf } from './kinds'
import { wordsFor } from './noteWords'
import { JUST_START } from './olderSteps'
import {
	beginWith,
	canBeInPart,
	inASentence,
	type OtherWay,
	otherWays,
	withoutStart,
} from './otherWays'
import { reaching } from './reaching'
import { knownTask } from './smallTasks'
import { type Tone, toneOf } from './tone'
import type { CameNext, Goal, GotInTheWay, NewGoal, NudgeState, Reflection } from './types'

/**
 * What Nudge says once something has failed, and what can come next (ADR 14). A guess at why only
 * ever goes by something Nudge knows, and with nothing to go by it says so. Another way to do it has
 * to suit the whole name, and can't be one that failed before.
 */

/** This go and every one before it, the latest first. What was undone never was. */
export function goesAt(goal: Goal, { goals }: NudgeState): Goal[] {
	const goes: Goal[] = []
	const seen = new Set<string>()
	let each: Goal | undefined = goal
	while (each && !seen.has(each.id)) {
		seen.add(each.id)
		if (each.cause !== null && !each.isUndone) goes.push(each)
		each = each.retryOf ? goals[each.retryOf] : undefined
	}
	return goes
}

const ORDINALS = [
	'First',
	'Second',
	'Third',
	'Fourth',
	'Fifth',
	'Sixth',
	'Seventh',
	'Eighth',
	'Ninth',
	'Tenth',
]

/** Which go it was. Only says they tried if they did start it. */
function goLine(goal: Goal, goes: number): string {
	const which = `${ORDINALS[goes - 1] ?? `Number ${goes}`} go.`
	if (!goal.startedAt)
		return goes > 1
			? `${which} Its day went by. That’s allowed.`
			: 'Its day went by. That’s allowed.'
	return goes > 1 ? `${which} You keep trying.` : `${which} Good. You tried.`
}

/** At least this many done before Nudge can tell what someone usually manages. */
const ENOUGH_DONE = 3
/** This much more than the biggest of those is a lot. */
const MUCH_BIGGER = 1.5
const A_LOT_OF_MINUTES = 45
const PUT_BACK_OFTEN = 2

/** Said before about the same thing. Nothing comes after "Don't want to". */
const AGAIN: Partial<Record<GotInTheWay, string>> = {
	'too-big': 'Still too big.',
	'too-tired': 'Too tired again.',
	distracted: 'Something else got in first again.',
}

/** What may have got in the way, or null without anything to go by. */
function guessWhy(goal: Goal, earlier: Goal[], state: NudgeState): string | null {
	const said = earlier.find(({ reflection }) => reflection?.why)?.reflection?.why
	if (said) return AGAIN[said] ?? null
	if (!goal.startedAt) return 'It never got its moment.'
	if (reaching(withoutStart(goal.title))?.how === 'call') return 'Ringing is the hard bit.'
	if (goal.timesPutBack >= PUT_BACK_OFTEN) return 'It’s never quite the right time for it.'

	const minutes = minutesOf(goal)
	const known = knownTask(goal.title)
	// How long an outing takes says nothing about how hard it is, and nor does a size that's a stab
	// in the dark.
	if (known?.isOneGo || goal.guesses?.minutes === 'unsure' || !goal.smart.minutes) return null
	const done = listGoals(state, ({ status, smart }) => status === 'succeeded' && !!smart.minutes)
	const biggest = Math.max(...done.map(minutesOf))
	if (done.length >= ENOUGH_DONE && minutes > biggest * MUCH_BIGGER)
		return 'It’s bigger than anything you’ve finished here.'
	if (minutes >= A_LOT_OF_MINUTES) return `${capital(describeMinutes(minutes))} is a lot in one go.`
	return null
}

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/** The next step of the bigger thing, which is there already by the time a step has failed. */
const nextStepFor = ({ parentId }: Goal, state: NudgeState): Goal | undefined =>
	parentId
		? openSteps(state.goals, parentId).find((step) => !isNotForAList(step, state))
		: undefined

/**
 * What they called it, before Nudge suggested any other way: "Call Mum" for "Message Mum". If
 * they've given it a new name of their own since, it's that.
 */
function firstCalled(goal: Goal, state: NudgeState): string {
	const now = withoutStart(goal.title)
	const isThat = (title: string) =>
		title === now || otherWays(title).some((way) => withoutStart(way.title) === now)
	const names = goesAt(goal, state).map(({ title }) => withoutStart(title))
	return names.reverse().find(isThat) ?? now
}

/** One different way to do it, leaving out any that failed before. */
function otherWayFor(goal: Goal, state: NudgeState): OtherWay | null {
	if (toneOf(goal, state) !== 'usual') return null
	const tried = new Set(goesAt(goal, state).map(({ title }) => title.toLowerCase()))
	const ways = otherWays(firstCalled(goal, state))
	return ways.find(({ title }) => !tried.has(title.toLowerCase())) ?? null
}

/** Whether some of it can be done and the rest left. Null if Nudge can't tell. */
function isInParts(goal: Goal, state: NudgeState): boolean | null {
	return toneOf(goal, state) === 'usual' ? canBeInPart(firstCalled(goal, state)) : false
}

const SMALLEST = 2
/** Whether there's anything left to take off it. */
const isStillBig = (goal: Goal) => minutesOf(goal) > SMALLEST

export interface AfterFailing {
	tone: Tone
	/** What failed, named as it was on its note. */
	name: string
	/** The step, if the name is the bigger thing's. */
	wayIn: string | null
	/** The bigger thing, if the name is the step's. */
	towards: string | null
	heading: string
	line: string
	/** Null when Nudge has nothing to go by, or it's not for guessing at. */
	guess: string | null
	/** "Book the MOT online", to go after "Next time". Null without a good idea. */
	otherWay: string | null
	/** Only for what Nudge knows can be done in part. */
	canBeSmaller: boolean
	/** A number they typed themselves, to ring right now. Only when it's nothing everyday. */
	contacts: Contact[]
}

export function afterFailing(goal: Goal, state: NudgeState): AfterFailing {
	const tone = toneOf(goal, state)
	const parent = parentOf(goal, state)
	const { heading: name, wayIn } = wordsFor(goal, state)
	const named = { tone, name, wayIn, towards: parent && !wayIn ? parent.title : null }
	if (tone !== 'usual')
		return {
			...named,
			heading: 'That one didn’t happen.',
			line:
				tone === 'gentle' ? 'That’s all right. Some things are hard.' : 'Want to have another go?',
			guess: null,
			otherWay: null,
			canBeSmaller: false,
			contacts: contactsIn(
				goal.title,
				goal.smart.specific,
				goal.smart.relevant,
				parent?.title ?? null,
			),
		}
	const goes = goesAt(goal, state)
	const [, ...earlier] = goes
	const nextStep = nextStepFor(goal, state)
	// The same step again is no other way.
	const isSame = nextStep?.title === goal.title
	const words = isSame
		? null
		: nextStep
			? inASentence(nextStep.title)
			: otherWayFor(goal, state)?.words
	return {
		...named,
		heading: 'That one failed.',
		line: goLine(goal, goes.length),
		guess: guessWhy(goal, earlier, state),
		otherWay: words ?? null,
		canBeSmaller: isInParts(goal, state) === true && isStillBig(goal),
		contacts: [],
	}
}

/** How they'd like to go on. Nothing at all for "Let it go" and "Don't want to". */
export type GoOn = 'other-way' | 'again' | 'now' | 'smaller' | 'let-go'

interface FreshTry {
	next: CameNext
	retry: NewGoal | null
	/** A step Nudge had brought up that this takes the place of. */
	insteadOf?: string
}

/** What comes of that, for the journal. */
export function freshTry(
	goal: Goal,
	goOn: GoOn,
	state: NudgeState,
	ctx: Pick<DecideContext, 'now' | 'newId' | 'calibration'>,
): FreshTry {
	if (goOn === 'let-go') return { next: 'let-go', retry: null }
	const parent = goal.parentId ? state.goals[goal.parentId] : undefined
	// What it was for is finished or gone, so there's nothing to try again for.
	if (goal.parentId && parent?.status !== 'split') return { next: 'let-go', retry: null }
	const nextStep = goal.parentId ? openSteps(state.goals, goal.parentId)[0] : undefined
	const isTheirs = nextStep && (nextStep.startedAt !== null || nextStep.source !== 'step')
	// "Try again now" means this one, so a step that Nudge brought up makes way for it.
	if (goOn === 'now') {
		const insteadOf = nextStep && !isTheirs ? { insteadOf: nextStep.id } : {}
		return { next: 'again', retry: again(goal, ctx), ...insteadOf }
	}
	const canBeSmaller = isInParts(goal, state) !== false && isStillBig(goal)
	if (nextStep) {
		const isSmaller = minutesOf(nextStep) < minutesOf(goal)
		if (goOn !== 'smaller' || isSmaller || isTheirs || !canBeSmaller)
			return { next: 'next-step', retry: null }
		return { next: 'smaller', retry: smaller(goal, ctx), insteadOf: nextStep.id }
	}
	if (goOn === 'smaller' && canBeSmaller) return { next: 'smaller', retry: smaller(goal, ctx) }
	// What's too big and can't be made smaller may still go better another way.
	const isAllOrNothing = goOn === 'smaller' && isStillBig(goal)
	const way = goOn === 'other-way' || isAllOrNothing ? otherWayFor(goal, state) : null
	if (!way) return { next: 'again', retry: again(goal, ctx) }
	const isLess = way.how === 'few-minutes'
	return {
		next: way.how,
		retry: isLess ? { ...smaller(goal, ctx), title: way.title } : anotherWay(again(goal, ctx), way),
	}
}

/** Long enough that it isn't straight back in their face. */
const daysFor = ({ dueShiftDays }: Calibration) => Math.max(1, 1 + dueShiftDays)

/** The same thing on another day. Everything the person said about it stays. */
function again(goal: Goal, { now, newId, calibration }: Parameters<typeof freshTry>[3]): NewGoal {
	return {
		id: newId(),
		title: goal.title,
		parentId: goal.parentId,
		smart: {
			specific: goal.smart.specific ?? goal.title,
			measurable: goal.smart.measurable ?? 'There’s nothing left to do on it',
			minutes: minutesOf(goal),
			relevant: goal.smart.relevant ?? 'Trying again',
			dueAt: endOfDay(now, daysFor(calibration)).toISOString(),
		},
		card: null,
		kind: 'task',
		guesses: { ...goal.guesses, dueAt: 'unsure' },
		...(goal.isOrdinary ? { isOrdinary: true } : {}),
	}
}

/** Another way to do the same thing starts and ends in its own way. */
function anotherWay(same: NewGoal, { title, isPart, starts }: OtherWay): NewGoal {
	const known = starts ?? knownTask(title)
	const minutes = same.smart.minutes ?? LITTLE
	const isLittle = starts || isPart
	return {
		...same,
		title,
		smart: {
			...same.smart,
			specific: known?.startWith ?? title,
			...(known?.doneWhen ? { measurable: known.doneWhen } : {}),
			...(isLittle ? { minutes: Math.min(LITTLE, minutes) } : {}),
		},
		guesses: {
			...same.guesses,
			specific: 'fair',
			...(known?.doneWhen ? { measurable: 'fair' } : {}),
			...(isLittle ? { minutes: 'fair' } : {}),
		},
	}
}

/** Half of it, down to two minutes, and only as a start. */
function smaller(goal: Goal, ctx: Parameters<typeof freshTry>[3]): NewGoal {
	const minutes = Math.max(SMALLEST, Math.min(LITTLE, Math.round(minutesOf(goal) / 2)))
	const title = goal.title.startsWith(JUST_START)
		? goal.title
		: `${JUST_START}${inASentence(goal.title)}`
	const same = again(goal, ctx)
	return {
		...same,
		title,
		smart: {
			...same.smart,
			specific: beginWith(goal.title) ?? title,
			measurable: `I’ve spent ${describeMinutes(minutes)} on it`,
			minutes,
		},
		guesses: { ...same.guesses, specific: 'fair', measurable: 'fair', minutes: 'fair' },
	}
}
/** Few enough minutes that starting barely feels like starting. */
const LITTLE = 10

const isHavingAnotherGo = ({ id }: Goal, { agreedId, goals }: NudgeState) =>
	agreedId !== null && goals[agreedId]?.retryOf === id

/** One short, kind line for each way on. It only says what really happened. */
export function kindWords(goal: Goal, reflection: Reflection, state: NudgeState): string {
	const { why, next } = reflection
	const parent = parentOf(goal, state)
	const isGoing = parent?.status === 'split'
	const stillGoing = isGoing ? ` ${callIt(parent, state)} is still on your list.` : ''
	if (toneOf(goal, state) !== 'usual')
		return next === 'let-go'
			? `That’s fine. It’s off your list.${stillGoing}`
			: isHavingAnotherGo(goal, state)
				? 'You’re having another go.'
				: 'It’s back with the rest.'
	if (why === 'not-wanted') return `That’s allowed. It’s gone.${stillGoing}`
	if (next === 'let-go') return `Gone. No hard feelings.${stillGoing}`
	if (why === 'too-big') {
		if (next === 'smaller') return 'It was too big. It’s smaller now.'
		const step = nextStepFor(goal, state)
		if (next === 'next-step' && step)
			return minutesOf(step) < minutesOf(goal)
				? 'It was too big. There’s a smaller step there now.'
				: 'It was too big. There’s another step there now.'
		if (next !== 'again') return 'It was too big. There’s another way to do it now.'
		return isStillBig(goal)
			? 'That one doesn’t come any smaller. It’ll keep.'
			: 'It’s as small as Nudge can make it. It’s there if you fancy it.'
	}
	if (why === 'too-tired') return 'Fair. It’ll wait.'
	if (why === 'distracted') return 'Happens. It’ll keep.'
	if (reflection.note && (next === 'again' || next === 'next-step')) return 'Got it. It’ll keep.'
	if (next === 'again') return 'It’s back with the rest. No rush.'
	if (next === 'smaller') return 'It’s smaller now. It’s there if you fancy it.'
	return 'Swapped. It’s there if you fancy it.'
}

/** For several at once. */
export const ALL_GONE = 'They’re off your list.'
export const ALL_BACK = 'They’re back with the rest.'

/** Everything that has failed and is still waiting for an answer, the latest first. */
export function failedToLookAt(state: NudgeState): Goal[] {
	const parents = new Set(Object.values(state.goals).map(({ parentId }) => parentId))
	return listGoals(
		state,
		(goal) =>
			canLookAt(goal, state) &&
			!parents.has(goal.id) &&
			// Something bigger that has another step has moved on already.
			(!goal.parentId ||
				(state.goals[goal.parentId]?.status === 'split' &&
					!openSteps(state.goals, goal.parentId).length)),
	).sort((a, b) => (b.finishedAt ?? '').localeCompare(a.finishedAt ?? ''))
}

/** Whether there's a screen for it: it has failed, and nobody has said what next. */
export const canLookAt = (goal: Goal, state: NudgeState) =>
	goal.status === 'failed' && !goal.reflection && !goal.isClosed && !isNotForAList(goal, state)
