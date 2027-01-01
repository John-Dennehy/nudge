import { describe, expect, it } from 'vitest'
import { calibrate } from '../calibration'
import { isTimeToLookAgain, whereItStands } from '../guess'
import { apply, listGoals, openSteps, replay } from '../journal'
import { kindOf } from '../kinds'
import { missesToShow } from '../misses'
import { curateNudges, moreDueSoon, readyGoals } from '../nudges'
import { quietProgress } from '../progress'
import type { Goal } from '../types'
import { NOW, session } from './helpers'

type Session = ReturnType<typeof session>

const at = (days: number) => new Date(NOW.getTime() + days * 86_400_000)
const day = (goal: Goal) => new Date(goal.smart.dueAt ?? '').getDate()

const finish = (s: Session, goal: Goal, outcome: 'succeeded' | 'failed') =>
	s.run({ type: 'finish', goalId: goal.id, outcome })

const change = (s: Session, title: string, what: object) =>
	s.run({ type: 'edit', goalId: s.goal(title).id, patch: {}, ...what })

const missesOf = (s: Session, title: string) =>
	listGoals(s.state(), (g) => g.parentId === s.goal(title).id && g.status === 'failed')

describe('what goes on a note', () => {
	it('is only ever a quick task or a step', () => {
		const s = session()
		s.dump('get fit\nsort the garage\ncall mum\nlearn Spanish by summer\nbe happier')
		const offered = readyGoals(s.state())
		expect(offered.map(kindOf)).toEqual(Array(5).fill('task'))
		const shown = curateNudges(s.state(), calibrate(s.state()), NOW).map(({ goalId }) => goalId)
		for (const title of ['Get fit', 'Sort the garage', 'Learn Spanish by summer', 'Be happier'])
			expect(shown).not.toContain(s.goal(title).id)
	})

	it('never says the same as another one', () => {
		const s = session()
		s.dump('get fit\nget in shape\nlose weight\nwork\nmum\nget healthy')
		const notes = curateNudges(s.state(), calibrate(s.state()), NOW, { count: 6 })
		const headings = notes.map(({ heading }) => heading)
		expect(headings).toHaveLength(6)
		expect(new Set(headings).size).toBe(6)
	})
})

describe('a day Nudge guessed', () => {
	it('is never urgent, and never counts as more due today', () => {
		const s = session()
		s.dump('call mum\ntext Jo\nring the bank\nemail Sam')
		for (const goal of listGoals(s.state())) expect(day(goal)).toBe(5)
		const notes = curateNudges(s.state(), calibrate(s.state()), NOW, { count: 2 })
		expect(notes.map(({ kind }) => kind)).not.toContain('urgent')
		for (const { smallPrint } of notes) expect(smallPrint).not.toMatch(/due/i)
		expect(moreDueSoon(s.state(), [], NOW)).toBeNull()
	})

	it('counts once the person gives the day themselves', () => {
		const s = session()
		s.dump('call mum')
		const saved = s.goal('Call mum').smart.dueAt ?? ''
		change(s, 'Call mum', { patch: { dueAt: new Date(2025, 10, 6, 23, 59).toISOString() } })
		expect(s.goal('Call mum').guesses).not.toHaveProperty('dueAt')
		change(s, 'Call mum', { patch: { dueAt: saved } })
		expect(moreDueSoon(s.state(), [], NOW)).toBe('1 more due today')
	})
})

describe('the next step', () => {
	it.each(['get fit', 'sort the garage', 'learn Spanish', 'be happier', 'mum'])(
		'comes by itself for “%s”, different from the last, however it went',
		(text) => {
			const s = session()
			s.dump(text)
			const [bigger] = listGoals(s.state())
			if (!bigger) throw new Error('Nothing heard')
			for (const outcome of ['failed', 'succeeded', 'failed', 'failed', 'succeeded'] as const) {
				const step = s.stepOf(bigger.title)
				s.run({ type: 'agree', goalId: step.id })
				finish(s, step, outcome)
				expect(s.goal(bigger.title)).toMatchObject({ status: 'split', card: null })
				expect(s.stepOf(bigger.title).title).not.toBe(step.title)
			}
		},
	)

	it('comes after one is removed too', () => {
		const s = session()
		s.dump('get fit')
		const step = s.stepOf('Get fit')
		s.run({ type: 'remove', goalId: step.id })
		expect(s.stepOf('Get fit').title).not.toBe(step.title)
	})

	it('has more room after each miss, and is never rushed by a guessed day', () => {
		const s = session()
		s.dump('get fit')
		expect(day(s.stepOf('Get fit'))).toBe(8)
		finish(s, s.stepOf('Get fit'), 'failed')
		expect(day(s.stepOf('Get fit'))).toBe(9)
		expect(s.stepOf('Get fit').guesses?.dueAt).toBe('unsure')
	})

	it('isn’t hurried by the day Nudge guessed for looking at its goal again', () => {
		const s = session()
		s.dump('get fit')
		s.setNow(at(27))
		finish(s, s.stepOf('Get fit'), 'succeeded')
		const { dueAt } = s.stepOf('Get fit').smart
		expect(Date.parse(dueAt ?? '')).toBeGreaterThan(at(29).getTime())
	})

	it('is held to a day the person gave', () => {
		const s = session()
		s.dump('plan the party by tomorrow')
		expect(s.stepOf('Plan the party').smart.dueAt).toBe(s.goal('Plan the party').smart.dueAt)
		expect(s.stepOf('Plan the party').guesses).not.toHaveProperty('dueAt')
	})

	it('asks whether that was all of a job when the last step could have finished it', () => {
		const s = session()
		s.dump('dentist')
		for (let i = 0; i < 3; i++) finish(s, s.stepOf('Dentist'), 'succeeded')
		expect(s.goal('Dentist')).toMatchObject({
			status: 'split',
			card: { question: 'Is that all of “Dentist”?' },
		})
		s.choose('Dentist', 'There’s more to do')
		expect(s.stepOf('Dentist').title).toBe('Write down what’s left to do')
		finish(s, s.stepOf('Dentist'), 'succeeded')
		s.choose('Dentist', "That's all of it")
		expect(s.goal('Dentist').status).toBe('succeeded')
	})

	it('comes once, when two devices finish the same step', () => {
		const s = session()
		s.dump('get fit')
		const before = s.state()
		const first = finish(s, s.stepOf('Get fit'), 'succeeded')
		let state = before
		for (const event of first) {
			const result = apply(state, event)
			if (!result.ok) throw new Error(result.reason)
			state = result.state
		}
		const again = first.map((event) => ({ ...event, id: `other-${event.id}` }))
		expect(again.map((event) => apply(state, event).ok)).toEqual(again.map(() => false))
	})

	it('counts as nothing more untangled, as the person wasn’t asked', () => {
		const s = session()
		s.dump('get fit')
		const untangled = () => quietProgress(s.events, s.state(), new Date(0)).allTime.untangled
		const before = untangled()
		finish(s, s.stepOf('Get fit'), 'succeeded')
		expect(untangled()).toBe(before)
	})
})

describe('a word about the house', () => {
	it.each([
		['the kitchen tap is dripping', 'Take a photo of the problem'],
		['look for a new flat', 'Write down three things it must have'],
		['the kitchen is a tip', 'Put on a song and clear one surface'],
	])('only means tidying when it’s about tidying: %s', (text, first) => {
		const s = session()
		s.dump(text)
		expect(readyGoals(s.state()).map(({ title }) => title)).toEqual([first])
	})
})

describe('something left alone', () => {
	/** Opens Nudge on each of these days. */
	const openOn = (s: Session, days: number[]) => {
		for (const day of days) {
			s.setNow(at(day))
			s.run({ type: 'expire' })
		}
	}

	it('brings up no more steps once two in a row were never started', () => {
		const s = session()
		s.dump('get fit')
		openOn(s, [5, 12, 15, 20, 27])
		expect(missesOf(s, 'Get fit')).toHaveLength(2)
		expect(readyGoals(s.state())).toEqual([])
	})

	it('carries on when a step was at least started', () => {
		const s = session()
		s.dump('get fit')
		for (const day of [5, 12, 20]) {
			const { id } = s.stepOf('Get fit')
			s.run({ type: 'agree', goalId: id })
			s.run({ type: 'putBack', goalId: id })
			openOn(s, [day])
		}
		expect(s.stepOf('Get fit').status).toBe('ready')
	})

	it('gets a step again when it’s still wanted', () => {
		const s = session()
		s.dump('get fit')
		openOn(s, [5, 12, 29])
		expect(isTimeToLookAgain(s.goal('Get fit'), at(29))).toBe(true)
		s.run({ type: 'keepWanting', goalId: s.goal('Get fit').id })
		expect(s.stepOf('Get fit').status).toBe('ready')
		expect(isTimeToLookAgain(s.goal('Get fit'), at(29))).toBe(false)
	})

	it('doesn’t come back through “try again” either', () => {
		const s = session()
		s.dump('get fit')
		openOn(s, [5, 12])
		const missed = missesOf(s, 'Get fit').at(-1)
		s.run({ type: 'reflect', goalId: missed?.id ?? '', reflection: {}, retry: true })
		expect(readyGoals(s.state())).toEqual([])
	})

	it('never comes to more than one miss to look at, with the rest to put back or leave', () => {
		const s = session()
		s.dump('call mum\ntext Jo\nring the bank\nemail Sam\nget fit\nsort the garage')
		openOn(s, [30])
		const { toLookAt, wentBy } = missesToShow(s.state())
		expect(toLookAt).toHaveLength(1)
		expect(wentBy.map(({ title }) => title)).toEqual(
			expect.arrayContaining(['Call mum', 'Text Jo']),
		)
		for (const { id } of toLookAt)
			s.run({ type: 'reflect', goalId: id, reflection: {}, retry: false })
		expect(missesToShow(s.state()).toLookAt).toEqual([])
	})

	it('offers everything that went by until it’s put back or let go, however many visits later', () => {
		const s = session()
		s.dump('call the plumber\nbuy milk\npay the gas bill in 3 days\nget fit\nsort the garage')
		const names = () =>
			missesToShow(s.state())
				.wentBy.map(({ title }) => title)
				.sort()
		openOn(s, [2])
		const first = names()
		openOn(s, [4, 6])
		expect(first.length).toBeGreaterThan(0)
		expect(names()).toEqual(['Buy milk', 'Call the plumber', 'Pay the gas bill'])

		// Looking back on the latest one doesn't take the offer away.
		for (const { id } of missesToShow(s.state()).toLookAt)
			s.run({ type: 'reflect', goalId: id, reflection: {}, retry: false })
		expect(names()).toHaveLength(3)

		const [one, ...others] = missesToShow(s.state()).wentBy
		s.run({ type: 'reflect', goalId: one?.id ?? '', reflection: {}, retry: true })
		for (const { id } of others)
			s.run({ type: 'reflect', goalId: id, reflection: {}, retry: false })
		expect(names()).toEqual([])
		expect(readyGoals(s.state()).map(({ retryOf }) => retryOf)).toContain(one?.id)
	})

	it('keeps the day someone gave when they ask for a small step', () => {
		const s = session()
		s.dump('sort out my passport in 20 days')
		openOn(s, [5, 12])
		const { id, smart } = s.goal('Sort out my passport')
		s.run({ type: 'keepWanting', goalId: id })
		expect(s.goal('Sort out my passport').smart.dueAt).toBe(smart.dueAt)
		expect(s.goal('Sort out my passport').guesses).not.toHaveProperty('dueAt')
		expect(s.stepOf('Sort out my passport').status).toBe('ready')
	})

	it('starts again in the last few days before a day they gave, and not for a guessed one', () => {
		const s = session()
		s.dump('sort out my passport in 20 days\nsort the garage')
		openOn(s, [5, 12, 16])
		expect(openSteps(s.state().goals, s.goal('Sort out my passport').id)).toEqual([])
		openOn(s, [18])
		const step = s.stepOf('Sort out my passport')
		// It can be missed again without going quiet, as the day is nearly here.
		s.run({ type: 'finish', goalId: step.id, outcome: 'failed' })
		expect(s.stepOf('Sort out my passport').status).toBe('ready')
		expect(openSteps(s.state().goals, s.goal('Sort the garage').id)).toEqual([])
	})
})

describe('a long-term goal', () => {
	it('never fails, and never ends by itself, however long it’s left', () => {
		const s = session()
		s.dump('get fit\nlearn Spanish by Christmas')
		for (let days = 1; days < 120; days++) {
			s.setNow(at(days))
			s.run({ type: 'expire' })
		}
		for (const title of ['Get fit', 'Learn Spanish by Christmas'])
			expect(s.goal(title).status).toBe('split')
		expect(missesOf(s, 'Get fit')).toHaveLength(2)
		// One more came up just before Christmas, as that's a day they gave.
		expect(missesOf(s, 'Learn Spanish by Christmas')).toHaveLength(3)
	})

	it('is done when the person says so, and its open step goes with it', () => {
		const s = session()
		s.dump('get fit')
		const step = s.stepOf('Get fit')
		s.run({ type: 'agree', goalId: step.id })
		s.run({ type: 'complete', goalId: s.goal('Get fit').id })
		expect(s.goal('Get fit')).toMatchObject({ status: 'succeeded', card: null })
		expect(s.state().goals[step.id]?.status).toBe('removed')
		expect(s.state().agreedId).toBeNull()
		expect(readyGoals(s.state())).toEqual([])
	})

	it('is asked about after four weeks, and keeping it puts that off', () => {
		const s = session()
		s.dump('get fit')
		expect(isTimeToLookAgain(s.goal('Get fit'), at(27))).toBe(false)
		expect(isTimeToLookAgain(s.goal('Get fit'), at(29))).toBe(true)
		s.setNow(at(29))
		s.run({ type: 'keepWanting', goalId: s.goal('Get fit').id })
		expect(isTimeToLookAgain(s.goal('Get fit'), at(29))).toBe(false)
		expect(whereItStands(s.goal('Get fit'), at(29))).toMatch(/still want it on/)
	})
})

describe('changing what Nudge guessed', () => {
	it('makes that part the person’s own, and leaves the rest as guesses', () => {
		const s = session()
		s.dump('get fit')
		change(s, 'Get fit', {
			patch: { measurable: 'I can run for the bus' },
			pace: 'Ten minutes on Sundays',
		})
		const goal = s.goal('Get fit')
		expect(goal.smart.measurable).toBe('I can run for the bus')
		expect(goal.pace).toBe('Ten minutes on Sundays')
		expect(Object.keys(goal.guesses ?? {}).sort()).toEqual(['dueAt', 'kind', 'relevant'])
	})

	it('can give something bigger another name', () => {
		const s = session()
		s.dump('sort out my taxes')
		change(s, 'Sort out my taxes', { title: 'Do my tax return' })
		expect(s.goal('Do my tax return').status).toBe('split')
	})

	it('moves between a job and a long-term goal, and keeps a step that still makes sense', () => {
		const s = session()
		s.dump('sort the garage')
		const step = s.stepOf('Sort the garage')
		change(s, 'Sort the garage', { kind: 'goal' })
		expect(s.stepOf('Sort the garage').id).toBe(step.id)
	})

	it('swaps a step that makes no sense for the new kind, unless it was started', () => {
		const s = session()
		s.dump('mum\nwork')
		s.run({ type: 'agree', goalId: s.stepOf('Work').id })
		for (const title of ['Mum', 'Work']) change(s, title, { kind: 'goal' })
		expect(s.stepOf('Mum').title).toBe('Write one line on what would be different')
		expect(s.stepOf('Work').title).toBe('Jot down what needs doing')
	})

	it('guesses the parts that only fit the new kind', () => {
		const s = session()
		s.dump('mum')
		change(s, 'Mum', { kind: 'goal' })
		expect(s.goal('Mum')).toMatchObject({ kind: 'goal', pace: expect.any(String) })
		expect(s.goal('Mum').guesses).not.toHaveProperty('kind')
		expect(s.goal('Mum').smart.minutes).toBeNull()
		change(s, 'Mum', { kind: 'job' })
		expect(s.goal('Mum').smart.minutes).toBeGreaterThan(0)
	})

	it('turns a quick task into a goal, in the same place, keeping what the person said', () => {
		const s = session()
		s.dump('call mum\nread the big book by Friday because I promised Jo\ntext Sam')
		const was = s.goal('Read the big book because I promised Jo')
		change(s, was.title, { kind: 'goal' })
		const open = listGoals(s.state(), ({ status }) => status !== 'removed')
		expect(open.map(({ title, parentId }) => (parentId ? 'step' : title))).toEqual([
			'Call mum',
			'Read the big book because I promised Jo',
			'step',
			'Text Sam',
		])
		expect(open[1]).toMatchObject({
			kind: 'goal',
			createdAt: was.createdAt,
			smart: { dueAt: was.smart.dueAt, relevant: 'I promised Jo' },
		})
		for (const part of ['kind', 'dueAt', 'relevant'])
			expect(open[1]?.guesses).not.toHaveProperty(part)
	})

	it('turns a goal into one quick task, and its steps go', () => {
		const s = session()
		s.dump('get fit')
		change(s, 'Get fit', { kind: 'task' })
		const open = listGoals(s.state(), ({ status }) => status !== 'removed')
		expect(open).toHaveLength(1)
		expect(open[0]).toMatchObject({ title: 'Get fit', kind: 'task', status: 'ready' })
	})

	it('isn’t taken as another thing untangled', () => {
		const s = session()
		s.dump('get fit')
		const untangled = () => quietProgress(s.events, s.state(), new Date(0)).allTime.untangled
		const before = untangled()
		change(s, 'Get fit', { kind: 'task' })
		expect(untangled()).toBe(before)
	})

	it('can’t be undone by half: a swap for a goal that has ended is refused', () => {
		const s = session()
		s.dump('read the big book')
		const [swap] = change(s, 'Read the big book', { kind: 'goal' })
		if (!swap) throw new Error('No change')
		const copy = structuredClone(swap)
		if (copy.type !== 'dumped') throw new Error('Not a swap')
		copy.goals = copy.goals.map((goal) => ({
			...goal,
			id: `b${goal.id}`,
			parentId: goal.parentId && `b${goal.parentId}`,
		}))
		expect(apply(replay(s.events), copy)).toMatchObject({ ok: false })
	})
})
