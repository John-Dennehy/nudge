import { describe, expect, it } from 'vitest'
import { afterFailing, failedToLookAt, type GoOn, kindWords } from '../afterFailing'
import { calibrate } from '../calibration'
import { eventSchema } from '../events'
import { replay } from '../journal'
import { otherWays } from '../otherWays'
import { quietProgress } from '../progress'
import { nextStep } from '../steps'
import type { Goal, NudgeEvent, Reflection } from '../types'
import { howItFailed } from '../undo'
import { OTHER_WAY } from './failPhrases'
import { NOW, session } from './helpers'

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
const failed = (text: string) => {
	const s = session()
	s.dump(text)
	const goal = open(s)[0] as Goal
	return { s, goal: fail(s, goal) }
}

describe('another way to do it', () => {
	it.each(OTHER_WAY)('“%s”: %s', (typed, other) => {
		expect(otherWays(typed)[0]?.words ?? null).toBe(other)
	})

	it('is never one that failed before', () => {
		const { s, goal } = failed('tidy the kitchen')
		expect(afterFailing(goal, s.state()).otherWay).toMatch(/few minutes/)
		const { retry } = goOn(s, goal, 'other-way')
		const second = fail(s, retry as Goal)
		expect(afterFailing(second, s.state()).otherWay).toBeNull()
	})

	it('has a name that says what it is, and still says how to begin', () => {
		const { s, goal } = failed('book the MOT')
		const { retry, goal: after } = goOn(s, goal, 'other-way')
		expect(retry).toMatchObject({ title: 'Book the MOT online', status: 'ready' })
		expect(after.reflection).toEqual({ next: 'online' })
	})
})

describe('which go it was', () => {
	it('counts every try at the same thing, and nothing else', () => {
		const { s, goal } = failed('move the blue folder')
		expect(afterFailing(goal, s.state()).line).toBe('First go. Good. You tried.')
		const second = fail(s, goOn(s, goal, 'again').retry as Goal)
		expect(afterFailing(second, s.state()).line).toBe('Second go. You keep trying.')
		const third = fail(s, goOn(s, second, 'again').retry as Goal)
		expect(afterFailing(third, s.state()).line).toBe('Third go. You keep trying.')
	})

	it('doesn’t say they tried something they never started', () => {
		const s = session()
		s.dump('move the blue folder today')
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
	it('goes by how long they said it takes', () => {
		const { s, goal } = failed('sort the post, 1 hour')
		expect(afterFailing(goal, s.state()).guess).toMatch(/is a lot in one go\.$/)
	})
	it.each(['ring the funeral director', 'write the eulogy', 'visit Nan in hospital'])(
		'is never made about “%s”, and nothing jokey is said',
		(text) => {
			const { s, goal } = failed(text)
			expect(afterFailing(goal, s.state())).toMatchObject({
				isGentle: true,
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

	it('offers the step that’s next as the other way', () => {
		const { s, goal } = aStep()
		const { otherWay } = afterFailing(goal, s.state())
		expect(otherWay?.toLowerCase()).toBe(s.stepOf('Sort the garage').title.toLowerCase())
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
