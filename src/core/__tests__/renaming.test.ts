import { describe, expect, it } from 'vitest'
import { slipWords } from '@/components/slipWords'
import { isUnchecked, toCheck } from '../checking'
import type { Change, Command } from '../decide'
import { callIt } from '../distress'
import { changeIn, newForm, viewForm } from '../goalForm'
import { apply, isOpen, openSteps, replay } from '../journal'
import { kindOf } from '../kinds'
import { goneWith } from '../slip'
import type { GoalKind, NudgeEvent } from '../types'
import { device } from './devices'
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

describe('undoing a change of name or kind', () => {
	const NAMES = [
		'Buy milk',
		'Kitchen',
		'Learn Spanish',
		'Decorate the bedroom',
		'Ring the electrician',
	]
	const KINDS: (GoalKind | undefined)[] = [undefined, 'task', 'job', 'goal']
	const ALL = NAMES.flatMap((from) =>
		NAMES.flatMap((to) => KINDS.map((kind) => [from, to, kind] as const)),
	)

	// Every session here is replayed on the older rules as well, and throws if one change doesn't fit.
	it.each(ALL)('“%s” to “%s”, picking %s, comes back on older versions too', (from, to, kind) => {
		const s = session()
		s.dump(`${from}\nfeed the cat`)
		const was = s.goal(from)
		const step = openSteps(s.state().goals, was.id)[0]?.title
		const change = { ...(to === from ? {} : { title: to }), ...(kind ? { kind } : {}), patch: {} }
		const did = s.run({ type: 'edit', goalId: was.id, ...change })
		// Anything else changed where it is, and can be changed straight back.
		if (!goneWith(was.id, s.state()) && !s.state().goals[was.id]?.replacedBy) return
		s.undo(did)
		const open = Object.values(s.state().goals).filter(isOpen)
		expect(
			open
				.filter(({ parentId }) => !parentId)
				.map(({ title }) => title)
				.sort(),
		).toEqual([from, 'Feed the cat'].sort())
		expect(openSteps(s.state().goals, s.goalNow(from).id)[0]?.title).toBe(step)
		// And there's nothing wrong with doing the same again.
		s.run({ type: 'edit', goalId: s.goalNow(from).id, ...change })
	})
})

describe('what’s said beside its undo', () => {
	const words = (title: string | undefined, kind?: GoalKind) => {
		const s = session()
		s.dump('Kitchen')
		const { id } = s.goal('Kitchen')
		const before = s.goal('Kitchen')
		s.run({
			type: 'edit',
			goalId: id,
			...(title ? { title } : {}),
			...(kind ? { kind } : {}),
			patch: {},
		})
		const name = callIt(before, s.state())
		return slipWords({ goalId: id, name, what: 'becameATask', isSeveral: false }, s.state())
	}

	it('goes by the new name, and not by a kind they never picked', () =>
		expect(words('Ring the electrician')).toBe(
			'“Ring the electrician” is one quick thing, so the old steps have gone.',
		))
	it('says it’s a quick task when that’s what they picked', () =>
		expect(words(undefined, 'task')).toBe('“Kitchen” is a quick task now, so its steps have gone.'))
})

describe('the form, with a new name typed in', () => {
	const formFor = (
		from: string,
		title: string,
		rest: { minutes?: string } = {},
		picked: GoalKind | null = null,
	) => {
		const s = session()
		s.dump(from)
		const goal = s.goal(from)
		const step = openSteps(s.state().goals, goal.id)[0]
		const form = { ...newForm(goal), typed: { title, ...rest }, picked }
		const view = viewForm(goal, form, NOW, step && { step, stepForm: newForm(step) })
		return { view, change: changeIn(goal, form).change }
	}

	it('shows nothing as picked that Nudge is about to guess again', () => {
		const { view, change } = formFor('Buy milk', 'Cook dinner')
		expect(view.kind?.value).toBeNull()
		expect(view.minutes?.value).toBe('')
		expect(view.rest.find(({ name }) => name === 'measurable')?.value).toBe('')
		expect(view.title.trust).toBe('Nudge will guess the rest again')
		// Leaving them empty isn't an answer.
		expect(change).toEqual({ title: 'Cook dinner', pace: undefined, patch: {} })
	})
	it('does the same for a first step', () => {
		const { view } = formFor('Kitchen', 'Ring the electrician')
		expect([view.kind?.value, view.minutes?.value]).toEqual([null, ''])
		expect(view.rest.find(({ isStep }) => isStep)?.value).toBe('')
	})
	it('keeps what they’ve picked, and everything while the name is the same', () => {
		expect(formFor('Buy milk', 'Cook dinner', { minutes: '30' }).view.minutes?.value).toBe('30')
		expect(formFor('Buy milk', 'Cook dinner', {}, 'task').view.kind?.value).toBe('task')
		const same = formFor('Buy milk', 'Buy milk').view
		expect([same.kind?.value, same.minutes?.value]).toEqual(['task', '15'])
		expect(same.title.trust).toBeUndefined()
	})
})

describe('a yes to what kind of thing it is, as another device renames it', () => {
	const both = (from: string) => {
		const s = session()
		s.dump(from)
		const server = [...s.events]
		const clock = { now: NOW }
		const goal = s.goal(from)
		const yes: Command = {
			type: 'confirm',
			each: [{ goalId: goal.id, seen: { kind: kindOf(goal) } }],
		}
		return {
			server,
			yes,
			id: goal.id,
			kind: kindOf(goal),
			here: device('here', server, clock),
			there: device('there', server, clock),
		}
	}
	const top = (server: NudgeEvent[]) =>
		Object.values(replay(server).goals).filter((goal) => isOpen(goal) && !goal.parentId)

	it.each([
		['Kitchen', 'Ring the electrician'],
		['Decorate the bedroom', 'Get fit'],
		['Buy milk', 'Decorate the bedroom'],
	])('“%s” stays what they said, as “%s”', (from, title) => {
		const { server, yes, id, kind, here, there } = both(from)
		there.act({ type: 'edit', goalId: id, title, patch: {} })
		here.act(yes)
		here.save(99)
		there.save(99)
		here.save(99)
		expect(top(server).map((goal) => [goal.title, kindOf(goal)])).toEqual([[title, kind]])
		expect(top(server).some(isUnchecked)).toBe(false)
	})

	it.each([
		['Kitchen', 'Ring the electrician'],
		['Decorate the bedroom', 'Get fit'],
		['Buy milk', 'Decorate the bedroom'],
	])('“%s” does so as well when it was “%s” already', (from, title) => {
		const { server, yes, id, kind, here, there } = both(from)
		there.act({ type: 'edit', goalId: id, title, patch: {} })
		here.act(yes)
		there.save(99)
		here.save(99)
		there.save(99)
		expect(top(server).map((goal) => [goal.title, kindOf(goal)])).toEqual([[title, kind]])
		expect(top(server).some(isUnchecked)).toBe(false)
	})
})
