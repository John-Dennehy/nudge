import { describe, expect, it } from 'vitest'
import { failedToLookAt } from '../afterFailing'
import { describeWhen } from '../guess'
import { isStillWantedAsked, toAskIfWanted } from '../guessedDays'
import { apply, replay } from '../journal'
import type { NudgeEvent } from '../types'
import { NOW, session } from './helpers'

const at = (days: number) => new Date(NOW.getTime() + days * 86_400_000)

const openOn = (s: ReturnType<typeof session>, day: number) => {
	s.setNow(at(day))
	return s.run({ type: 'expire' })
}

describe('a day that was only Nudge’s guess', () => {
	it('moves on quietly when it goes by, and never fails', () => {
		const s = session()
		s.dump('move the blue folder')
		openOn(s, 2)
		const goal = s.goal('Move the blue folder')
		expect(goal).toMatchObject({ status: 'ready', guesses: { dueAt: 'unsure' } })
		expect(Date.parse(goal.smart.dueAt ?? '')).toBeGreaterThan(at(2).getTime())
		expect(failedToLookAt(s.state())).toEqual([])
	})

	it('only moves once for a long time away', () => {
		const s = session()
		s.dump('move the blue folder')
		expect(openOn(s, 60)).toHaveLength(1)
		expect(s.goal('Move the blue folder').guessedDaysGone).toBe(1)
	})

	it('is asked about after a few, and then left alone until there’s an answer', () => {
		const s = session()
		s.dump('move the blue folder')
		for (const day of [5, 15, 30]) {
			openOn(s, day)
			expect(toAskIfWanted(s.state(), at(day))).toBeUndefined()
		}
		expect(openOn(s, 45)).toEqual([])
		const goal = s.goal('Move the blue folder')
		expect(toAskIfWanted(s.state(), at(45))?.id).toBe(goal.id)
		expect(describeWhen(goal, at(45))).toBeNull()
		expect(openOn(s, 90)).toEqual([])

		s.run({ type: 'keepWanting', goalId: goal.id })
		expect(isStillWantedAsked(s.goal('Move the blue folder'), at(90))).toBe(false)
		expect(openOn(s, 100)).toEqual([])
	})

	it('starts counting again once they do something with it', () => {
		const s = session()
		s.dump('move the blue folder')
		for (const day of [5, 15]) openOn(s, day)
		const { id } = s.goal('Move the blue folder')
		s.run({ type: 'agree', goalId: id })
		expect(s.goal('Move the blue folder').guessedDaysGone).toBe(0)
	})

	it('never moves a day they picked on another device, even one that has gone by since', () => {
		const s = session()
		s.dump('move the blue folder')
		const both = [...s.events]
		const { id } = s.goal('Move the blue folder')
		const dueAt = at(2).toISOString()
		const phone = s.run({ type: 'edit', goalId: id, patch: { dueAt } })
		// The laptop has been offline since before that, and only knows its own guess.
		const [moved] = session(at(4), both).run({ type: 'expire' })
		const state = replay([...both, ...phone])
		expect(apply(state, { ...moved, id: 'laptop' } as NudgeEvent).ok).toBe(false)
		// The other way round, theirs still wins.
		const other = replay([...both, { ...moved, id: 'laptop' } as NudgeEvent, ...phone])
		expect(other.goals[id]?.smart.dueAt).toBe(dueAt)
		expect(other.goals[id]?.guesses?.dueAt).toBeUndefined()
	})

	it('moves once, however many devices notice', () => {
		const s = session()
		s.dump('move the blue folder')
		const both = [...s.events]
		const phone = openOn(s, 2)
		const laptop = session(at(2), both)
		const again = laptop.run({ type: 'expire' })
		const state = replay([...both, ...phone])
		expect(apply(state, { ...again[0], id: 'other' } as NudgeEvent).ok).toBe(false)
		expect(state.goals[s.goal('Move the blue folder').id]?.guessedDaysGone).toBe(1)
	})
})

describe('a day the person gave', () => {
	it.each(['move the blue folder today', 'move the blue folder by tomorrow'])(
		'still fails: %s',
		(text) => {
			const s = session()
			s.dump(text)
			openOn(s, 3)
			expect(s.goal('Move the blue folder')).toMatchObject({ status: 'failed', auto: true })
		},
	)

	it('still fails when they picked it, even the very day Nudge guessed', () => {
		const s = session()
		s.dump('move the blue folder')
		const { id, smart } = s.goal('Move the blue folder')
		s.run({ type: 'edit', goalId: id, patch: { dueAt: smart.dueAt as string } })
		openOn(s, 3)
		expect(s.goal('Move the blue folder').status).toBe('failed')
	})

	it('still fails on a list from before anyone noted which days were guesses', () => {
		const s = session()
		s.dump('move the blue folder')
		const older = s.events.map((event) =>
			event.type === 'dumped'
				? { ...event, goals: event.goals.map(({ guesses: _, kind: __, ...goal }) => goal) }
				: event,
		) as NudgeEvent[]
		const opened = session(at(3), older)
		opened.run({ type: 'expire' })
		expect(opened.goal('Move the blue folder').status).toBe('failed')
	})
})
