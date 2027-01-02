import { expect, it } from 'vitest'
import { toCheck } from '../checking'
import type { Change } from '../decide'
import { apply, isOpen, openSteps, replay } from '../journal'
import { kindOf } from '../kinds'
import type { NudgeEvent } from '../types'
import { NOW, session } from './helpers'

/** A new name gets a fresh guess at everything the person hasn't said themselves (ADR 10). */

const rename = (from: string, title: string, rest: Partial<Change> = {}, first?: Change) => {
	const s = session()
	s.dump(from)
	const [was] = Object.values(s.state().goals).filter(({ parentId }) => !parentId)
	if (!was) throw new Error(from)
	if (first) s.run({ type: 'edit', goalId: was.id, ...first })
	s.run({ type: 'edit', goalId: was.id, title, patch: {}, ...rest })
	const goal = s.goal(title)
	return {
		s,
		goal,
		step: openSteps(s.state().goals, goal.id)[0],
		card: toCheck(goal, s.state(), NOW),
	}
}

it('makes a quick task of “Kitchen” once it’s “Ring the electrician”', () => {
	const { s, goal, step } = rename('Kitchen', 'Ring the electrician')
	expect(kindOf(goal)).toBe('task')
	expect(goal.smart).toMatchObject({ minutes: 5, measurable: 'The call is made' })
	expect(step).toBeUndefined()
	// Still a guess, so it's still asked about.
	expect(goal.guesses).toMatchObject({ kind: 'fair', minutes: 'fair', measurable: 'fair' })
	expect(Object.values(s.state().goals).filter(isOpen)).toHaveLength(1)
})

it('makes something bigger of a quick task, with a first step that suits it', () => {
	const job = rename('Buy milk', 'Decorate the bedroom')
	expect(kindOf(job.goal)).toBe('job')
	expect(job.step?.title).toBe('Measure it and write the numbers down')
	const goal = rename('Buy milk', 'Learn Spanish')
	expect(kindOf(goal.goal)).toBe('goal')
	expect(goal.step?.title).toBe('Do one 5-minute Spanish lesson')
	expect(goal.goal.smart.measurable).toBe('I can have a short chat in Spanish')
})

it('moves between a bigger job and a long-term goal', () => {
	const { goal, step } = rename('Decorate the bedroom', 'Get fit')
	expect(kindOf(goal)).toBe('goal')
	expect(goal.smart.measurable).toBe('I can climb the stairs without getting out of breath')
	expect(step?.title).toBe('Go once round the block')
})

it('guesses the minutes and “Done when” again for the same kind of thing', () => {
	const { goal } = rename('Buy milk', 'Cook dinner')
	expect(goal.smart).toMatchObject({ minutes: 40, measurable: 'It’s on the table' })
	expect(goal.guesses).toMatchObject({ minutes: 'fair', measurable: 'fair' })
	const job = rename('Decorate the bedroom', 'Write my essay').goal
	expect(job.smart.measurable).toBe('It’s finished, from start to end')
})

it('hears the minutes in a new name', () => {
	const { goal } = rename('Buy milk', 'Read for 25 minutes')
	expect(goal.smart.minutes).toBe(25)
	expect(goal.guesses?.minutes).toBeUndefined()
	expect(rename('Kitchen', 'Read for 25 minutes').goal.smart.minutes).toBe(25)
})

it('keeps whatever they said, before or at the same time', () => {
	const sign = { patch: { measurable: 'Sam is happy', minutes: 7 } }
	for (const { goal } of [
		rename('Buy milk', 'Cook dinner', sign),
		rename('Buy milk', 'Cook dinner', {}, sign),
	]) {
		expect(goal.smart).toMatchObject({ minutes: 7, measurable: 'Sam is happy' })
		expect(goal.guesses?.minutes ?? goal.guesses?.measurable).toBeUndefined()
	}
	const job = rename(
		'Kitchen',
		'Ring the electrician',
		{},
		{ patch: { measurable: 'Lights work' } },
	)
	expect(kindOf(job.goal)).toBe('task')
	expect(job.goal.smart.measurable).toBe('Lights work')
})

it('stays the kind they picked, or that what they said means it is', () => {
	expect(kindOf(rename('Kitchen', 'Ring the electrician', { kind: 'goal' }).goal)).toBe('goal')
	expect(kindOf(rename('Buy milk', 'Learn Spanish', {}, { patch: { minutes: 7 } }).goal)).toBe(
		'task',
	)
	expect(kindOf(rename('Get fit', 'Buy milk', {}, { patch: {}, pace: 'Daily' }).goal)).toBe('goal')
	const s = session()
	s.dump('Kitchen')
	const { id } = s.goal('Kitchen')
	s.run({ type: 'confirm', each: [{ goalId: id, seen: { kind: 'job' } }] })
	s.run({ type: 'edit', goalId: id, title: 'Ring the electrician', patch: {} })
	expect(kindOf(s.goal('Ring the electrician'))).toBe('job')
})

it('changes nothing else once it’s under way', () => {
	const s = session()
	s.dump('Buy milk')
	const { id } = s.goal('Buy milk')
	s.run({ type: 'agree', goalId: id })
	s.run({ type: 'edit', goalId: id, title: 'Cook dinner', patch: {} })
	expect(s.goal('Cook dinner').smart).toMatchObject({ minutes: 15, measurable: 'It’s bought' })
	const job = session()
	job.dump('Kitchen')
	const step = job.stepOf('Kitchen')
	job.run({ type: 'agree', goalId: step.id })
	job.run({ type: 'finish', goalId: step.id, outcome: 'succeeded' })
	job.run({
		type: 'edit',
		goalId: job.goal('Kitchen').id,
		title: 'Ring the electrician',
		patch: {},
	})
	expect(job.goal('Ring the electrician').stepsDone).toHaveLength(1)
})

it('guesses again when a step gets a name of their own', () => {
	const s = session()
	s.dump('Decorate the bedroom')
	const step = s.stepOf('Decorate the bedroom')
	s.run({ type: 'edit', goalId: step.id, title: 'Ring the plumber', patch: {} })
	expect(s.goal('Ring the plumber').smart).toMatchObject({
		minutes: 5,
		measurable: 'The call is made',
	})
})

it('leaves what was said on another device meanwhile', () => {
	for (const [from, to] of [
		['Buy milk', 'Cook dinner'],
		['Decorate the bedroom', 'Write my essay'],
	] as const) {
		const here = session()
		here.dump(from)
		const { id } = here.goal(from)
		const there = session(NOW, here.events)
		const renamed = here.run({ type: 'edit', goalId: id, title: to, patch: {} })
		there.run({ type: 'edit', goalId: id, patch: { measurable: 'Sam is happy' } })
		let state = replay(there.events)
		for (const event of renamed as NudgeEvent[]) {
			const result = apply(state, event)
			if (result.ok) state = result.state
		}
		expect(state.goals[id]).toMatchObject({ title: to, smart: { measurable: 'Sam is happy' } })
		expect(state.goals[id]?.guesses?.measurable).toBeUndefined()
	}
})
