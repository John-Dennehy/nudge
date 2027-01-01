import { describe, expect, it } from 'vitest'
import { acceptBatch } from '@/server/accept'
import { calibrate } from '../calibration'
import { eventSchema } from '../events'
import { goalLine } from '../guess'
import { listGoals } from '../journal'
import { kindOf } from '../kinds'
import { curateNudges, moreDueSoon } from '../nudges'
import type { Goal, NudgeEvent } from '../types'
import { replay as replayBefore75 } from './before75/journal'
import saved from './before75/saved.json'
import { session } from './helpers'

/** A list saved by Nudge as it was before ADR 10: wins, misses, steps and waiting questions. */
const SAVED = saved as NudgeEvent[]
/** Just after the last change in it. */
const LATER = new Date(Date.UTC(2025, 10, 7, 12))

const open = () => session(LATER, SAVED)
type Session = ReturnType<typeof open>

/**
 * What both versions have to agree on, or an older tab would show a different list. Only the order
 * can differ: something that's now another kind of thing keeps its place here, and goes last there.
 * And what's off the list with only its result kept is simply removed there.
 */
const outline = ({ goals, order }: ReturnType<Session['state']>) =>
	order
		.map((id) => {
			const status = goals[id]?.isClosed ? 'removed' : goals[id]?.status
			return `${id} ${status} ${goals[id]?.parentId}`
		})
		.sort()

const bigger = (s: Session) => listGoals(s.state(), ({ status }) => status === 'split')
const steps = (s: Session) => listGoals(s.state(), (g) => g.status === 'ready' && !!g.parentId)

describe('a list saved before ADR 10', () => {
	it('opens as it was, and the server still takes every change in it', () => {
		const s = open()
		expect(outline(s.state())).toEqual(outline(replayBefore75(SAVED) as never))
		for (const event of SAVED) expect(eventSchema.parse(event)).toEqual(event)
		expect(acceptBatch([], SAVED, LATER).ok).toBe(true)
	})

	it('knows what kind each thing is from how it’s kept', () => {
		const s = open()
		expect(Object.fromEntries(bigger(s).map((goal) => [goal.title, kindOf(goal)]))).toEqual({
			'Learn Spanish by summer': 'goal',
			'Sort out the garage': 'job',
			'Book the car MOT': 'job',
			'Sort out my taxes': 'job',
		})
		// What it was saved as stays until the person says otherwise.
		expect(kindOf(s.goal('Get fit'))).toBe('task')
	})

	it('takes its days as the person’s own, as nobody knows which were guessed', () => {
		const s = session(new Date(Date.UTC(2025, 10, 5, 12)), SAVED.slice(0, 1))
		expect(moreDueSoon(s.state(), [], new Date(Date.UTC(2025, 10, 5, 12)))).toMatch(/more due/)
		for (const goal of listGoals(s.state())) {
			expect(goal.guesses).toBeNull()
			expect(goalLine(goal, LATER)).not.toMatch(/maybe/)
		}
	})

	it('shows notes with every one of them', () => {
		const s = open()
		const notes = curateNudges(s.state(), calibrate(s.state()), LATER, { count: 5 })
		expect(notes.length).toBeGreaterThan(0)
		for (const { heading } of notes) expect(heading).toBeTruthy()
	})
})

describe('everything the person can do to a list saved before ADR 10', () => {
	// session() also loads the result the way a tab still on the older version would.
	const check = (s: Session) => {
		const added = s.events.slice(SAVED.length)
		expect(added.length).toBeGreaterThan(0)
		for (const event of added) expect(eventSchema.parse(event)).toEqual(event)
		expect(acceptBatch(SAVED, added, LATER).ok).toBe(true)
		expect(outline(s.state())).toEqual(outline(replayBefore75(s.events) as never))
	}

	const ACTIONS: [string, (s: Session) => void][] = [
		['finish every step', (s) => each(s, steps, (g) => finish(s, g, 'succeeded'))],
		['miss every step', (s) => each(s, steps, (g) => finish(s, g, 'failed'))],
		['remove every step', (s) => each(s, steps, (g) => s.run({ type: 'remove', goalId: g.id }))],
		['finish everything bigger', (s) => each(s, bigger, (g) => complete(s, g))],
		['keep everything bigger', (s) => each(s, bigger, (g) => keep(s, g))],
		['make everything bigger a task', (s) => each(s, bigger, (g) => call(s, g, 'task'))],
		['swap jobs and long-term goals', (s) => each(s, bigger, swap(s))],
		['make a task a long-term goal', (s) => call(s, s.goal('Write the report'), 'goal')],
		['leave it for a month', leave],
		['add more', (s) => s.dump('get fit\nbook the MOT\nsort the loft\nlearn to juggle')],
	]
	const each = (s: Session, which: (s: Session) => Goal[], act: (goal: Goal) => void) => {
		const goals = which(s)
		expect(goals.length).toBeGreaterThan(0)
		goals.forEach(act)
	}
	const finish = (s: Session, { id }: Goal, outcome: 'succeeded' | 'failed') =>
		s.run({ type: 'finish', goalId: id, outcome })
	const complete = (s: Session, { id }: Goal) => s.run({ type: 'complete', goalId: id })
	const keep = (s: Session, { id }: Goal) => s.run({ type: 'keepWanting', goalId: id })
	const call = (s: Session, { id }: Goal, kind: 'task' | 'job' | 'goal') =>
		s.run({ type: 'edit', goalId: id, patch: {}, kind })
	const swap = (s: Session) => (goal: Goal) =>
		call(s, goal, kindOf(goal) === 'goal' ? 'job' : 'goal')
	function leave(s: Session) {
		for (let days = 0; days < 30; days++) {
			s.setNow(new Date(Date.UTC(2025, 10, 8 + days, 12)))
			s.run({ type: 'expire' })
		}
	}

	it.each(ACTIONS)('works on both versions: %s', (what, act) => {
		const s = open()
		act(s)
		if (what === 'leave it for a month') {
			// Saved day by day as it happened, so only the older version's view is left to check.
			expect(outline(s.state())).toEqual(outline(replayBefore75(s.events) as never))
		} else check(s)
	})
})
