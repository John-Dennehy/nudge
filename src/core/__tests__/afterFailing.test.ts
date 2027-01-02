import { describe, expect, it } from 'vitest'
import { afterFailing, failedToLookAt, type GoOn, kindWords } from '../afterFailing'
import { calibrate } from '../calibration'
import { eventSchema } from '../events'
import { failedLine, halfSaidLine } from '../failedLine'
import { replay } from '../journal'
import { canBeInPart, otherWays } from '../otherWays'
import { quietProgress } from '../progress'
import { nextStep } from '../steps'
import type { Goal, NudgeEvent, Reflection } from '../types'
import { howItFailed } from '../undo'
import { EVERYDAY, NO_OTHER_WAY } from './everydayTasks'
import { OTHER_WAY } from './failPhrases'
import { failed, NOW, session } from './helpers'

type Session = ReturnType<typeof session>

const open = (s: Session) =>
	Object.values(s.state().goals).filter(({ status }) => status === 'ready' || status === 'agreed')

/** Starts it, then says it failed. */
const fail = (s: Session, { id }: Goal) => {
	s.run({ type: 'agree', goalId: id })
	s.run({ type: 'finish', goalId: id, outcome: 'failed' })
	return s.state().goals[id] as Goal
}
const goOn = (s: Session, { id }: Goal, how: GoOn, reflection: Reflection = {}) => {
	const did = s.run({ type: 'reflect', goalId: id, reflection, goOn: how })
	return {
		did,
		goal: s.state().goals[id] as Goal,
		retry: Object.values(s.state().goals).find(({ retryOf }) => retryOf === id),
	}
}

describe('another way to do it', () => {
	it.each(OTHER_WAY)('“%s”: %s', (typed, other) => {
		expect(otherWays(typed)[0]?.words ?? null).toBe(other)
	})

	/** As it would go for someone: typed in, started, and failed. */
	const offered = (typed: string) => {
		const { s, goal } = failed(typed)
		return afterFailing(goal, s.state()).otherWay
	}

	it('is there for nearly everything ordinary', () => {
		const without = EVERYDAY.filter((typed) => !offered(typed))
		expect(EVERYDAY.length).toBeGreaterThanOrEqual(100)
		expect(1 - without.length / EVERYDAY.length, without.join('\n')).toBeGreaterThan(0.9)
	})

	it('is a real change, and never the same thing over again', () => {
		const same = EVERYDAY.flatMap((typed) =>
			otherWays(typed).filter(({ title }) => title.toLowerCase() === typed.toLowerCase()),
		)
		expect(same).toEqual([])
	})

	it.each(NO_OTHER_WAY)('“%s”: none', (typed) => {
		expect(NO_OTHER_WAY.length).toBeGreaterThanOrEqual(60)
		expect(otherWays(typed)).toEqual([])
	})

	it.each(['tidy the kitchen', 'call Mum', 'pay the gas bill', 'have a shower'])(
		'is never one that failed before: %s',
		(typed) => {
			let { s, goal } = failed(typed)
			const tried = [goal.title.toLowerCase()]
			for (let i = 0; i < 6; i++) {
				if (!afterFailing(goal, s.state()).otherWay) break
				goal = fail(s, goOn(s, goal, 'other-way').retry as Goal)
				expect(tried).not.toContain(goal.title.toLowerCase())
				tried.push(goal.title.toLowerCase())
			}
			expect(tried.length).toBeGreaterThan(1)
			expect(afterFailing(goal, s.state()).otherWay).toBeNull()
		},
	)

	it('has a name that says what it is, and still says how to begin', () => {
		const { s, goal } = failed('book the MOT')
		const { retry, goal: after } = goOn(s, goal, 'other-way')
		expect(retry).toMatchObject({ title: 'Book the MOT online', status: 'ready' })
		expect(after.reflection).toEqual({ next: 'online' })
	})
})

describe('which go it was', () => {
	it('counts every try at the same thing, and nothing else', () => {
		const { s, goal } = failed('wash the dog')
		expect(afterFailing(goal, s.state()).line).toBe('First go. Good. You tried.')
		const second = fail(s, goOn(s, goal, 'again').retry as Goal)
		expect(afterFailing(second, s.state()).line).toBe('Second go. You keep trying.')
		const third = fail(s, goOn(s, second, 'again').retry as Goal)
		expect(afterFailing(third, s.state()).line).toBe('Third go. You keep trying.')
	})

	it('leaves out a go that was undone', () => {
		const { s, goal } = failed('wash the dog')
		const second = goOn(s, goal, 'again').retry as Goal
		s.run({ type: 'agree', goalId: second.id })
		const did = s.run({ type: 'finish', goalId: second.id, outcome: 'failed' })
		s.undo(did)
		const [{ id }] = open(s) as [Goal]
		s.run({ type: 'finish', goalId: id, outcome: 'failed' })
		const again = s.state().goals[id] as Goal
		expect(afterFailing(again, s.state()).line).toBe('Second go. You keep trying.')
		// Even one that's still what this was a new try at.
		const state = s.state()
		const first = { ...(state.goals[goal.id] as Goal), isUndone: true }
		const without = { ...state, goals: { ...state.goals, [goal.id]: first } }
		expect(afterFailing(again, without).line).toBe('First go. Good. You tried.')
	})

	it('is only true of anything, for what Nudge doesn’t know', () => {
		const { s, goal } = failed('take my sertraline')
		expect(afterFailing(goal, s.state())).toMatchObject({
			heading: 'That one failed.',
			line: 'First go. It happens.',
			guess: null,
			otherWay: null,
			canBeSmaller: false,
			canBeNow: true,
		})
		const second = goOn(s, goal, 'again')
		expect(kindWords(second.goal, { next: 'again' }, s.state())).toBe('It’s back with the rest.')
		expect(kindWords(second.goal, { next: 'let-go' }, s.state())).toBe(
			'That’s fine. It’s off your list.',
		)
		expect(afterFailing(fail(s, second.retry as Goal), s.state()).line).toBe(
			'Second go. It happens.',
		)
	})

	it('doesn’t say they tried something they never started', () => {
		const s = session()
		s.dump('wash the dog today')
		s.setNow(new Date(NOW.getTime() + 2 * 86_400_000))
		s.run({ type: 'expire' })
		const [goal] = failedToLookAt(s.state())
		expect(afterFailing(goal as Goal, s.state()).line).toBe('Its day went by. That’s allowed.')
	})
})

describe('a guess at why', () => {
	it('is left out when there’s nothing to go by', () => {
		const { s, goal } = failed('move the blue folder')
		expect(afterFailing(goal, s.state())).toMatchObject({ guess: null, otherWay: null })
	})
	it('goes by what they said the last time', () => {
		const { s, goal } = failed('move the blue folder')
		const { retry } = goOn(s, goal, 'again', { why: 'too-tired' })
		expect(afterFailing(fail(s, retry as Goal), s.state()).guess).toBe('Too tired again.')
	})
	it('goes by it being a call', () => {
		const { s, goal } = failed('ring the dentist')
		expect(afterFailing(goal, s.state()).guess).toBe('Ringing is the hard bit.')
	})
	it('goes by it never having been started', () => {
		const s = session()
		s.dump('wash the dog today\ntake my sertraline today')
		s.setNow(new Date(NOW.getTime() + 2 * 86_400_000))
		s.run({ type: 'expire' })
		const saidOf = (title: string) => afterFailing(s.goal(title), s.state())
		expect(saidOf('Wash the dog').guess).toBe('It never got its moment.')
		// That could sound like a joke about something Nudge doesn't know.
		expect(saidOf('Take my sertraline')).toMatchObject({
			guess: null,
			line: 'Its day went by. It happens.',
		})
	})
	it('goes by how long they said it takes', () => {
		const { s, goal } = failed('tidy the kitchen for 1 hour')
		expect(afterFailing(goal, s.state()).guess).toMatch(/is a lot in one go\.$/)
	})
	it('goes by how often they’ve put it off', () => {
		const s = session()
		s.dump('wash the dog')
		const { id } = open(s)[0] as Goal
		for (let i = 0; i < 2; i++) {
			s.run({ type: 'agree', goalId: id })
			s.run({ type: 'putBack', goalId: id })
		}
		const goal = fail(s, s.state().goals[id] as Goal)
		expect(afterFailing(goal, s.state()).guess).toBe('It’s never quite the right time for it.')
	})
	it.each(['ring the funeral director', 'write the eulogy', 'visit Nan in hospital'])(
		'is never made about “%s”, and nothing jokey is said',
		(text) => {
			const { s, goal } = failed(text)
			expect(afterFailing(goal, s.state())).toMatchObject({
				tone: 'gentle',
				guess: null,
				otherWay: null,
				line: 'That’s all right. Some things are hard.',
			})
		},
	)
})

describe('what got in the way', () => {
	it('too big: it’s really smaller, and says what it’s a start on', () => {
		const { s, goal } = failed('move the blue folder')
		const { retry, goal: after } = goOn(s, goal, 'smaller', { why: 'too-big' })
		expect(retry?.title).toBe('Just start: move the blue folder')
		expect(retry?.smart.minutes).toBeLessThan(goal.smart.minutes ?? 0)
		expect(kindWords(after, after.reflection as Reflection, s.state())).toBe(
			'It was too big. It’s smaller now.',
		)
	})

	it('too big, over and over: it stops at two minutes and says so', () => {
		const { s, goal } = failed('move the blue folder')
		let last = goal
		for (let i = 0; i < 6; i++)
			last = fail(s, goOn(s, last, 'smaller', { why: 'too-big' }).retry as Goal)
		expect(last.smart.minutes).toBe(2)
		expect(last.title).toBe('Just start: move the blue folder')
		const { goal: after } = goOn(s, last, 'smaller', { why: 'too-big' })
		expect(kindWords(after, after.reflection as Reflection, s.state())).toMatch(/as small as/)
	})

	it.each(['too-tired', 'distracted'] as const)('%s: it’s back just as it was', (why) => {
		const { s, goal } = failed('move the blue folder')
		const { retry } = goOn(s, goal, 'again', { why })
		expect(retry).toMatchObject({ title: goal.title, status: 'ready' })
		expect(retry?.smart.minutes).toBe(goal.smart.minutes)
		expect(retry?.guesses?.dueAt).toBe('unsure')
	})

	it('don’t want to: it’s off the list', () => {
		const { s, goal } = failed('move the blue folder')
		goOn(s, goal, 'let-go', { why: 'not-wanted' })
		expect(open(s)).toEqual([])
	})
})

describe('a step of something bigger', () => {
	const aStep = () => {
		const s = session()
		s.dump('sort the garage')
		const goal = fail(s, s.stepOf('Sort the garage'))
		return { s, goal }
	}

	it.each(['let-go', 'other-way', 'again', 'smaller'] as const)(
		'“%s” leaves the bigger thing with just one next step',
		(how) => {
			const { s, goal } = aStep()
			goOn(s, goal, how, how === 'let-go' ? { why: 'not-wanted' } : {})
			expect(s.goal('Sort the garage').status).toBe('split')
			expect(open(s)).toHaveLength(1)
		},
	)

	it('offers another way to do what it’s for, and never the next step on the list', () => {
		let { s, goal } = aStep()
		const { otherWay } = afterFailing(goal, s.state())
		expect(otherWay).toBe('just a few minutes of it, then stop')
		const { retry } = goOn(s, goal, 'other-way')
		expect(retry).toMatchObject({ title: 'Just start: sort the garage', parentId: goal.parentId })
		expect(open(s)).toHaveLength(1)
		goal = fail(s, retry as Goal)
		expect(afterFailing(goal, s.state()).otherWay).not.toBe(otherWay)
	})

	it.each(['get my life going', 'quit the gym', 'make a valentine’s heart', 'block my card'])(
		'has no idea for a step of something Nudge doesn’t know: %s',
		(typed) => {
			const { s, goal } = failed(typed)
			expect(goal.parentId).not.toBeNull()
			expect(afterFailing(goal, s.state())).toMatchObject({ tone: 'unsure', otherWay: null })
			// "Same again" means the same one, and not whatever Nudge had next.
			expect(goOn(s, goal, 'again').retry?.title).toBe(goal.title)
			expect(open(s)).toHaveLength(1)
		},
	)

	it('says what it was for, and goes by that', () => {
		const s = session()
		s.dump('bury the hamster')
		const goal = fail(s, s.stepOf('Bury the hamster'))
		const after = afterFailing(goal, s.state())
		expect(after).toMatchObject({ tone: 'gentle', otherWay: null, guess: null })
		// A step that says what it is has what it's for under it. One that doesn't goes by that name.
		const named = { ...goal, title: 'Find a spade' }
		expect(afterFailing(named, s.state())).toMatchObject({
			name: 'Find a spade',
			wayIn: null,
			towards: 'Bury the hamster',
		})
		const unclear = { ...goal, title: 'Write down the very first step' }
		expect(afterFailing(unclear, s.state())).toMatchObject({
			name: 'Bury the hamster',
			wayIn: 'Write down the very first step',
			towards: null,
		})
		// Whatever the step itself says.
		const plain = { ...goal, title: 'Make a list', smart: { ...goal.smart, relevant: 'It helps' } }
		expect(afterFailing(plain, s.state()).tone).toBe('gentle')
		expect(failedLine([goal], s.state())).toBe(
			'A step of “Bury the hamster” didn’t happen. That’s all right.',
		)
	})

	it('doesn’t bring back one they don’t want while there’s any other', () => {
		const { s, goal } = aStep()
		goOn(s, goal, 'let-go', { why: 'not-wanted' })
		for (let i = 0; i < 12; i++) {
			const step = s.stepOf('Sort the garage')
			expect(step.title).not.toBe(goal.title)
			fail(s, step)
		}
		expect(nextStep(s.goal('Sort the garage'), s.state(), false)?.title).not.toBe(goal.title)
	})
})

describe('making it smaller', () => {
	it.each(['hoover the stairs', 'do the dishes', 'tidy my room', 'write my CV'])('“%s”: yes', (t) =>
		expect(canBeInPart(t)).toBe(true),
	)
	it.each([
		'drop the kids at school',
		'take my tablets',
		'call Mum',
		'make the bed',
		'post the parcel',
		'pay the gas bill',
		'take Mum to the airport',
	])('“%s”: no, and “Too big” gets a sensible answer', (typed) => {
		const { s, goal } = failed(typed)
		expect(afterFailing(goal, s.state()).canBeSmaller).toBe(false)
		const { retry, goal: after } = goOn(s, goal, 'smaller', { why: 'too-big' })
		expect(retry?.title).not.toMatch(/^Just start/)
		const words = kindWords(after, after.reflection as Reflection, s.state())
		expect(words).not.toMatch(/smaller now|as small as/)
	})
	it('isn’t offered when Nudge can’t tell, though “Too big” still does it', () => {
		const { s, goal } = failed('move the blue folder')
		expect(afterFailing(goal, s.state()).canBeSmaller).toBe(false)
		expect(goOn(s, goal, 'smaller').retry?.title).toBe('Just start: move the blue folder')
	})
})

describe('something urgent', () => {
	it('is said plainly, with the number they typed and another go right now', () => {
		const { s, goal } = failed('ring the gas company about the leak on 0800 111 999')
		expect(afterFailing(goal, s.state())).toMatchObject({
			tone: 'urgent',
			heading: 'That one didn’t happen.',
			guess: null,
			otherWay: null,
			canBeSmaller: false,
			contacts: [{ href: 'tel:0800111999' }],
		})
		const { retry, did } = goOn(s, goal, 'now')
		expect(retry).toMatchObject({ title: goal.title, status: 'agreed' })
		expect(kindWords(s.state().goals[goal.id] as Goal, { next: 'again' }, s.state())).toBe(
			'You’re having another go.',
		)
		// One undo takes back the failing and the new go, and it's what they're doing again.
		s.undo([...howItFailed(goal.id, s.events.slice(0, -did.length)), ...did])
		expect(open(s)).toHaveLength(1)
		expect(open(s)[0]).toMatchObject({ title: goal.title, status: 'agreed', retryOf: null })
	})

	it('goes by the bigger thing and its step too', () => {
		const s = session()
		s.dump('sort out my debts')
		const goal = fail(s, s.stepOf('Sort out my debts'))
		expect(afterFailing(goal, s.state())).toMatchObject({ tone: 'urgent', otherWay: null })
		const { retry } = goOn(s, goal, 'now')
		expect(retry?.title).toBe(goal.title)
		expect(open(s)).toHaveLength(1)
	})

	it('has nothing breezy in its line above the notes, alone or with others', () => {
		const s = session()
		s.dump('call 111 about my tooth\nmove the blue folder')
		const goals = open(s).map((goal) => fail(s, goal))
		expect(failedLine(goals, s.state())).toMatch(/didn’t happen\.$/)
		expect(failedLine(goals.slice(0, 1), s.state())).toBe(
			'“Call 111 about my tooth” didn’t happen.',
		)
		expect(halfSaidLine(goals[0] as Goal, s.state())).toBe(
			'You’d started saying why “Call 111 about my tooth” didn’t happen.',
		)
	})
})

describe('a call Nudge can’t be sure about', () => {
	it('has the number they typed and another go right now, and never a message', () => {
		const { s, goal } = failed('ring mermaids on 0800 111 999')
		expect(afterFailing(goal, s.state())).toMatchObject({
			tone: 'unsure',
			otherWay: null,
			canBeNow: true,
			contacts: [{ href: 'tel:0800111999' }],
		})
		expect(goOn(s, goal, 'now').retry).toMatchObject({ title: goal.title, status: 'agreed' })
	})
	it('has no idea for one Nudge does know, if there’s more to it', () => {
		const { s, goal } = failed('ring the garage and I’m worried about the brakes')
		expect(goal.title).toBe('Ring the garage')
		expect(afterFailing(goal, s.state())).toMatchObject({ otherWay: null, canBeNow: true })
	})
})

describe('what’s learned', () => {
	it('makes things smaller after a few were too big', () => {
		const s = session()
		s.dump('move the blue folder\nmove the red folder')
		for (const goal of open(s)) goOn(s, fail(s, goal), 'let-go', { why: 'too-big' })
		expect(calibrate(s.state()).pitch).toBe('smaller')
	})

	it('still reads what older versions saved, and a reason from a later one', () => {
		const { s, goal } = failed('move the blue folder')
		const reflected = (reflection: object) =>
			eventSchema.parse({
				...{ id: 'r', at: NOW.toISOString(), type: 'reflected', goalId: goal.id },
				...{ reflection, retry: null },
			}) as NudgeEvent
		const older = { reasonable: false, overwhelmed: true, note: 'Too much' }
		const state = replay([...s.events, reflected(older)])
		expect(state.goals[goal.id]?.reflection).toEqual(older)
		expect(quietProgress([...s.events, reflected(older)], state, NOW).allTime).toMatchObject({
			lessons: 1,
			reflections: 1,
		})
		expect(() => reflected({ why: 'a new reason', note: 'Kept' })).not.toThrow()
		expect(reflected({ why: 'a new reason', note: 'Kept' })).toMatchObject({
			reflection: { note: 'Kept' },
		})
	})
})

describe('one undo takes back all of it', () => {
	it.each(['let-go', 'again', 'smaller', 'other-way'] as const)('failed, then “%s”', (how) => {
		for (const text of ['tidy the kitchen', 'sort the garage']) {
			const s = session()
			s.dump(text)
			const { id, title, smart } = open(s)[0] as Goal
			s.run({ type: 'agree', goalId: id })
			const did = s.run({ type: 'finish', goalId: id, outcome: 'failed' })
			expect(howItFailed(id, s.events)).toEqual(did)
			const { did: then } = goOn(s, s.state().goals[id] as Goal, how)
			s.undo([...did, ...then])
			expect(open(s)).toHaveLength(1)
			expect(open(s)[0]).toMatchObject({ title, smart, status: 'agreed' })
			expect(quietProgress(s.events, s.state(), NOW).allTime).toMatchObject({
				lessons: 0,
				reflections: 0,
			})
		}
	})
})

it('leaves a step they gave a name, when the one before it is tried again', () => {
	const s = session()
	s.dump('sort the garage')
	const step = s.stepOf('Sort the garage')
	fail(s, step)
	// Nudge brought this one up, but it has their words on it now.
	const next = s.stepOf('Sort the garage')
	s.run({ type: 'edit', goalId: next.id, patch: {}, title: 'Move the boxes' })
	goOn(s, step, 'now')
	expect(open(s).map(({ title }) => title)).toEqual(
		expect.arrayContaining(['Move the boxes', step.title]),
	)
})
