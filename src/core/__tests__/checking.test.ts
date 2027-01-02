import { describe, expect, it } from 'vitest'
import { calibrate } from '../calibration'
import { asItIsNow, isUnchecked, planChecks, toCheck, uncheckedGoals, type View } from '../checking'
import { mendCrossing } from '../crossed'
import { toDateInput } from '../dates'
import { type Command, decide } from '../decide'
import { changeIn, newForm } from '../goalForm'
import { goalLine } from '../guess'
import { apply, isOpen, listGoals, openSteps, replay } from '../journal'
import { isGuess, kindOf } from '../kinds'
import { quietProgress } from '../progress'
import type { Goal, NudgeEvent } from '../types'
import { NOW, olderBigger, olderGoal, session } from './helpers'

const DAY = 86_400_000

/** Says yes to one thing, with what's one tap away in view or not. */
const yes = (s: ReturnType<typeof session>, title: string, view: View = 'card') =>
	s.run({ type: 'confirm', each: toCheck(s.goal(title), s.state(), NOW).seen(view) })

describe('a yes', () => {
	it('makes the guesses they saw their own', () => {
		const s = session()
		s.dump('call mum')
		const before = s.goal('Call mum').smart
		yes(s, 'Call mum')
		const { guesses, smart } = s.goal('Call mum')
		for (const part of ['kind', 'minutes'] as const) expect(guesses?.[part]).toBeUndefined()
		expect(smart).toEqual(before)
		// What was one tap away stays a guess, as they never saw it.
		expect(guesses?.relevant).toBeDefined()
		expect(isUnchecked(s.goal('Call mum'))).toBe(false)
	})

	it('never covers a guessed day, even if asked to', () => {
		const s = session()
		s.dump('call mum')
		const { id, smart } = s.goal('Call mum')
		s.run({
			type: 'confirm',
			each: [{ goalId: id, seen: { title: 'Call mum', kind: 'task', dueAt: smart.dueAt } }],
		})
		expect(s.goal('Call mum').guesses?.kind).toBeUndefined()
		expect(s.goal('Call mum').guesses?.dueAt).toBeDefined()
	})

	it('covers the rest too when that was in view', () => {
		const s = session()
		s.dump('call mum')
		yes(s, 'Call mum', 'all')
		expect(Object.keys(s.goal('Call mum').guesses ?? {})).toEqual(['dueAt'])
	})

	it('covers only the name and the minutes when that was all there was', () => {
		const s = session()
		s.dump('post the letter\nlearn some spanish')
		yes(s, 'Post the letter', 'row')
		expect(s.goal('Post the letter').guesses).toMatchObject({ specific: 'fair', dueAt: 'unsure' })
		expect(s.goal('Post the letter').guesses?.minutes).toBeUndefined()
		yes(s, 'Learn some spanish', 'row')
		expect(s.stepOf('Learn some spanish').guesses).toMatchObject({ specific: 'fair' })
		expect(s.stepOf('Learn some spanish').guesses?.minutes).toBeUndefined()
	})

	it('covers something bigger and the first step for it', () => {
		const s = session()
		s.dump('learn some spanish')
		yes(s, 'Learn some spanish')
		expect(s.goal('Learn some spanish').kind).toBe('goal')
		expect(s.goal('Learn some spanish').guesses?.kind).toBeUndefined()
		expect(s.stepOf('Learn some spanish').guesses?.minutes).toBeUndefined()
	})

	it.each(['row', 'card', 'all'] as const)('leaves a guessed day as a guess (%s)', (view) => {
		const s = session()
		s.dump('call mum\nbuy milk\nlearn some spanish')
		for (const title of ['Call mum', 'Learn some spanish']) yes(s, title, view)
		for (const title of ['Call mum', 'Learn some spanish'])
			expect(isGuess(s.goal(title), 'dueAt')).toBe(true)
		expect(isGuess(s.stepOf('Learn some spanish'), 'dueAt')).toBe(true)
		// So one that's been checked comes up just as it would have without.
		expect(goalLine(s.goal('Call mum'), NOW)).toContain('maybe today')
	})

	it('has nothing to do with a day they pick, which is theirs even if it’s the same one', () => {
		const s = session()
		s.dump('call mum')
		const { id, smart } = s.goal('Call mum')
		s.run({ type: 'edit', goalId: id, patch: { dueAt: smart.dueAt ?? '' } })
		expect(isGuess(s.goal('Call mum'), 'dueAt')).toBe(false)
		const form = {
			...newForm(s.goal('Call mum')),
			typed: { dueAt: toDateInput(smart.dueAt ?? '') },
		}
		expect(changeIn(s.goal('Call mum'), form).change.patch).toEqual({})
	})

	it('doesn’t cover what changed since they looked', () => {
		const s = session()
		s.dump('call mum')
		const { seen } = toCheck(s.goal('Call mum'), s.state(), NOW)
		s.run({ type: 'edit', goalId: s.goal('Call mum').id, patch: { minutes: 45 } })
		expect(() => s.run({ type: 'confirm', each: seen('card') })).toThrow('just changed')
		expect(isUnchecked(s.goal('Call mum'))).toBe(true)
	})

	it('still covers the others on the same screen', () => {
		const s = session()
		s.dump('call mum\nbuy milk')
		const seen = ['Call mum', 'Buy milk'].flatMap((title) =>
			toCheck(s.goal(title), s.state(), NOW).seen('card'),
		)
		s.run({ type: 'edit', goalId: s.goal('Call mum').id, patch: { minutes: 45 } })
		s.run({ type: 'confirm', each: seen })
		expect(isUnchecked(s.goal('Call mum'))).toBe(true)
		expect(isUnchecked(s.goal('Buy milk'))).toBe(false)
	})

	it('never writes over what was typed on another device first', () => {
		const s = session()
		s.dump('call mum')
		const both = [...s.events]
		const goalId = s.goal('Call mum').id
		const on = (command: Command, id: string) => {
			const state = replay(both)
			let n = 0
			const context = { now: NOW, newId: () => `${id}${++n}`, calibration: calibrate(state) }
			const decision = decide(state, command, context)
			if (!decision.ok) throw new Error(decision.message)
			return decision.events
		}
		const dueAt = new Date(NOW.getTime() + 9 * DAY).toISOString()
		const phone = on({ type: 'edit', goalId, patch: { dueAt, minutes: 45 } }, 'phone')
		const each = toCheck(s.goal('Call mum'), s.state(), NOW).seen('all')
		const computer = on({ type: 'confirm', each }, 'computer')
		const after = [...both, ...phone, ...computer].reduce((state, event: NudgeEvent) => {
			const result = apply(state, event)
			return result.ok ? result.state : state
		}, replay([]))
		const { events, leftOut } = mendCrossing(
			{
				before: replay(both),
				mine: replay([...both, ...computer]),
				theirs: replay([...both, ...phone]),
				after,
			},
			{ now: NOW, newId: () => 'mended', calibration: calibrate(after) },
		)
		const end = replay([...both, ...phone, ...computer, ...events])
		expect(end.goals[goalId]?.smart).toMatchObject({ dueAt, minutes: 45 })
		expect(leftOut).toEqual([])
	})
})

describe('what goes on which screen', () => {
	const plan = (text: string) => {
		const s = session()
		s.dump(text)
		return planChecks(uncheckedGoals(s.state()), NOW).map((screen) =>
			screen.map((id) => s.state().goals[id]?.title),
		)
	}

	it('gives a few things a screen each, the least sure first', () => {
		expect(plan('call mum\nbathroom\nbuy milk')).toEqual([['Bathroom'], ['Call mum'], ['Buy milk']])
	})

	it('puts small, clear things together when there are many', () => {
		const screens = plan('call mum\nbathroom\nbuy milk\npost the letter\nwater the plants')
		expect(screens[0]).toEqual(['Bathroom'])
		expect(screens.at(-1)?.length).toBeGreaterThan(1)
		expect(screens.flat()).toHaveLength(5)
	})

	it('never takes more than six screens, however long the list is', () => {
		const rooms = Array.from({ length: 30 }, (_, i) => `learn skill number ${i + 1}`).join('\n')
		const screens = plan(rooms)
		expect(screens).toHaveLength(6)
		expect(screens.flat()).toHaveLength(30)
	})
})

describe('what’s said about a thing', () => {
	const said = (text: string) => {
		const s = session()
		s.dump(text)
		const goal = uncheckedGoals(s.state())[0] as Goal
		if (!goal) throw new Error('No goal')
		const { lines, more, ...rest } = toCheck(goal, s.state(), NOW)
		const asText = (all: typeof lines) => all.map(({ label, words }) => `${label}: ${words}`)
		return { ...rest, lines: asText(lines), more: asText(more) }
	}

	it('is how it starts, how long and the day, and nothing else', () => {
		expect(said('post the letter')).toMatchObject({
			isUnsure: false,
			lines: [
				'Start: put it by the door with its address on',
				'Takes: 15 minutes',
				'By: maybe today',
			],
		})
		// The start goes without saying when it's only the name again.
		expect(said('call mum').lines).toEqual(['Takes: 5 minutes', 'By: maybe today'])
		expect(said('call mum by friday').lines[1]).toBe('By: Friday')
	})

	it('words the doubtful part as a guess', () => {
		const { isUnsure, lines } = said('bathroom')
		expect(isUnsure).toBe(true)
		expect(lines[0]).toMatch(/^Start: maybe .*\?$/)
		expect(lines.filter((line) => line.endsWith('?'))).toHaveLength(1)
	})

	it('never questions a step they gave', () => {
		const s = session()
		s.dump('bathroom')
		const [step] = openSteps(s.state().goals, s.goal('Bathroom').id)
		s.run({ type: 'edit', goalId: step?.id ?? '', title: 'Find the brushes', patch: {} })
		const { isUnsure, lines } = toCheck(s.goal('Bathroom'), s.state(), NOW)
		expect(isUnsure).toBe(true)
		expect(lines[0]?.words).toBe('find the brushes')
	})

	it('has “done when” with the rest, unless that’s what’s in doubt', () => {
		expect(said('call mum').more.join()).toContain('Done when: the call is made')
		const s = session()
		s.dump('something for Sam')
		// What kind of thing it is comes first. Once they've said, this is what's left to doubt.
		const before = toCheck(s.goal('Something for Sam'), s.state(), NOW)
		expect(before.lines.map(({ label }) => label)).toEqual(['Start', 'Takes', 'Look again'])
		const goalId = s.goal('Something for Sam').id
		s.run({ type: 'edit', goalId, kind: 'task', patch: {} })
		const now = toCheck(asItIsNow(goalId, s.state()) as Goal, s.state(), NOW)
		expect(now.isUnsure).toBe(true)
		expect(now.lines.at(-1)).toMatchObject({
			label: 'Done when',
			words: expect.stringMatching(/^maybe .*\?$/),
		})
		expect(now.more.map(({ label }) => label)).not.toContain('Done when')
	})

	it('leaves out the labels of lines that read clearly without them', () => {
		const s = session()
		s.dump('bathroom')
		const { lines } = toCheck(s.goal('Bathroom'), s.state(), NOW)
		expect(lines.map(({ isClear }) => isClear ?? false)).toEqual([false, true, true])
	})

	it('has the day in a list only if they gave it', () => {
		expect(said('call mum').day).toBeNull()
		expect(said('call mum by friday').day).toBe('Friday')
	})

	it('never says by when for something bigger, unless they did', () => {
		expect(said('learn some spanish').lines.join()).toContain('Look again: Maybe ')
		expect(said('sort the garage by 20 december').lines.join()).toContain(
			'By: Saturday 20 December',
		)
	})
})

describe('undoing “Forget this one”', () => {
	it('brings it back as it was, with its step, and counts as no new thought', () => {
		const s = session()
		s.dump('sort the garage')
		const [before, step] = [s.goal('Sort the garage'), s.stepOf('Sort the garage')]
		const did = s.run({ type: 'remove', goalId: before.id })
		s.undo(did)
		const [back] = uncheckedGoals(s.state())
		expect(back).toMatchObject({
			title: before.title,
			smart: before.smart,
			guesses: before.guesses,
			status: 'split',
		})
		expect(openSteps(s.state().goals, back?.id ?? '')).toMatchObject([
			{ title: step.title, smart: step.smart, guesses: step.guesses },
		])
		expect(asItIsNow(before.id, s.state())?.id).toBe(back?.id)
		expect(quietProgress(s.events, s.state(), NOW).allTime.untangled).toBe(1)
		// A second tap on it does nothing.
		expect(() => s.undo(did)).toThrow('has changed')
	})
})

describe('the count of thoughts', () => {
	it('leaves out the steps Nudge made up', () => {
		const s = session()
		s.dump('sort the garage\nlearn some spanish\ncall mum')
		expect(quietProgress(s.events, s.state(), NOW).allTime.untangled).toBe(3)
	})
})

describe('a first step they’ve given', () => {
	const step = 'Find the key under the pot'

	it('is the first step of something bigger, when it turns out to be that', () => {
		const s = session()
		s.dump('call the plumber')
		const goalId = s.goal('Call the plumber').id
		s.run({ type: 'edit', goalId, kind: 'job', patch: { specific: step, minutes: 25 } })
		const [first] = openSteps(s.state().goals, asItIsNow(goalId, s.state())?.id ?? '')
		expect(first).toMatchObject({ title: step, smart: { minutes: 25 } })
		for (const part of ['specific', 'minutes'] as const)
			expect(isGuess(first as Goal, part)).toBe(false)
	})

	it('goes with it from one kind to another and back', () => {
		const s = session()
		s.dump('sort the garage')
		s.run({ type: 'edit', goalId: s.stepOf('Sort the garage').id, title: step, patch: {} })
		const on = (kind: 'task' | 'job' | 'goal') => {
			const goal = listGoals(s.state(), (g) => isOpen(g) && !g.parentId)[0]
			s.run({ type: 'edit', goalId: goal?.id ?? '', kind, patch: {} })
			const now = listGoals(s.state(), (g) => isOpen(g) && !g.parentId)[0]
			return kindOf(now as Goal) === 'task'
				? now?.smart.specific
				: openSteps(s.state().goals, now?.id ?? '')[0]?.title
		}
		expect([on('goal'), on('task'), on('job')]).toEqual([step, step, step])
	})
})

describe('older goals that came with questions', () => {
	it('have what’s missing filled in, and nothing they gave changes', () => {
		const s = session(NOW, [olderGoal()])
		const before = s.goal('Call the dentist').smart
		s.run({ type: 'expire' })
		const goal = s.goal('Call the dentist')
		expect(goal).toMatchObject({ status: 'ready', card: null })
		expect(goal.smart).toMatchObject({
			measurable: before.measurable,
			minutes: before.minutes,
			dueAt: before.dueAt,
		})
		expect(goal.smart.relevant).toBeTruthy()
		// Those are guesses, so they can be checked like any other.
		expect(goal.guesses?.relevant).toBeDefined()
		// Once is enough.
		expect(s.run({ type: 'expire' })).toEqual([])
	})

	it('become something bigger when that’s what they are', () => {
		const vague = olderGoal() as Extract<NudgeEvent, { type: 'dumped' }>
		const [first] = vague.goals
		if (!first) throw new Error('No goal')
		const nothing = { specific: null, measurable: null, minutes: null, relevant: null, dueAt: null }
		const s = session(NOW, [
			{ ...vague, goals: [{ ...first, title: 'Learn some spanish', smart: nothing }] },
		])
		s.run({ type: 'expire' })
		const open = listGoals(s.state(), ({ status }) => status === 'split')
		expect(open.map(({ title, kind }) => [title, kind])).toEqual([['Learn some spanish', 'goal']])
		expect(openSteps(s.state().goals, open[0]?.id ?? '')).toHaveLength(1)
	})

	it.each([
		['Sort the garage', { specific: 'Find the garage key under the pot' }],
		['Learn some spanish', { minutes: 25 }],
	])('keep the first step or the minutes they gave: %s', (title, given) => {
		const old = olderGoal() as Extract<NudgeEvent, { type: 'dumped' }>
		const nothing = { specific: null, measurable: null, minutes: null, relevant: null, dueAt: null }
		const goals = old.goals.map((goal) => ({ ...goal, title, smart: { ...nothing, ...given } }))
		const s = session(NOW, [{ ...old, goals }])
		s.run({ type: 'expire' })
		const [open] = listGoals(s.state(), ({ status }) => status === 'split')
		const [step] = openSteps(s.state().goals, open?.id ?? '')
		expect(step?.smart).toMatchObject(given)
		for (const part of ['specific', 'minutes'] as const)
			if (part in given) expect(isGuess(step as Goal, part)).toBe(false)
	})

	it('are filled in once, when two devices do it at the same time', () => {
		const old = [olderGoal()]
		const on = (id: string) => {
			let n = 0
			const state = replay(old)
			const context = { now: NOW, newId: () => `${id}${++n}`, calibration: calibrate(state) }
			const decision = decide(state, { type: 'expire' }, context)
			if (!decision.ok) throw new Error(decision.message)
			return decision.events
		}
		const typed: NudgeEvent = {
			id: 'typed',
			at: NOW.toISOString(),
			type: 'edited',
			goalId: 'g1',
			patch: { minutes: 45, relevant: 'It hurts' },
		}
		// The second device's guesses arrive after the first's, and after what was typed there.
		const before = replay([...old, ...on('phone'), typed])
		const [late] = on('computer')
		expect(late && apply(before, late)).toMatchObject({ ok: false })
	})

	it('leaves bigger things from before alone', () => {
		const s = session(NOW, [olderBigger('Sort the loft', 'Open the hatch')])
		s.run({ type: 'expire' })
		expect(uncheckedGoals(s.state())).toEqual([])
	})
})

describe('a new name', () => {
	const rename = (s: ReturnType<typeof session>, from: string, title: string, patch = {}) =>
		s.run({ type: 'edit', goalId: s.goal(from).id, title, patch })
	const stepFor = (s: ReturnType<typeof session>, title: string) => {
		const [step] = openSteps(s.state().goals, s.goal(title).id)
		if (!step) throw new Error('No step')
		return step
	}
	const fresh = (text: string) => {
		const s = session()
		s.dump(text)
		return s
	}

	it('has the first step guessed again, as if it had been typed like that', () => {
		const s = fresh('bathroom')
		const before = stepFor(s, 'Bathroom').title
		rename(s, 'Bathroom', 'Redecorate the spare room')
		const { title, guesses } = stepFor(s, 'Redecorate the spare room')
		expect(title).not.toBe(before)
		expect(title).toBe(
			stepFor(fresh('redecorate the spare room'), 'Redecorate the spare room').title,
		)
		expect(guesses?.specific).toBeDefined()
	})

	it('does the same for a quick task, and it’s still a guess', () => {
		const s = fresh('post the letter')
		rename(s, 'Post the letter', 'Book the car’s MOT')
		const { smart, guesses } = s.goal('Book the car’s MOT')
		const asNew = fresh('book the car’s MOT').goal('Book the car’s MOT')
		expect(smart.specific).toBe(asNew.smart.specific)
		expect(guesses?.specific).toBe(asNew.guesses?.specific)
	})

	it('keeps the minutes they gave for a step that’s guessed again', () => {
		const s = fresh('bathroom')
		s.run({ type: 'edit', goalId: stepFor(s, 'Bathroom').id, patch: { minutes: 7 } })
		rename(s, 'Bathroom', 'Redecorate the spare room')
		expect(stepFor(s, 'Redecorate the spare room').smart.minutes).toBe(7)
	})

	it('never touches a step they gave, or one they’ve started', () => {
		const s = fresh('bathroom\npost the letter\nkitchen')
		s.run({ type: 'edit', goalId: stepFor(s, 'Bathroom').id, title: 'Find the mop', patch: {} })
		rename(s, 'Bathroom', 'Redecorate the spare room')
		expect(stepFor(s, 'Redecorate the spare room').title).toBe('Find the mop')

		const specific = 'Find a stamp'
		s.run({ type: 'edit', goalId: s.goal('Post the letter').id, patch: { specific } })
		rename(s, 'Post the letter', 'Book the car’s MOT')
		expect(s.goal('Book the car’s MOT').smart.specific).toBe(specific)

		const started = stepFor(s, 'Kitchen')
		s.run({ type: 'agree', goalId: started.id })
		rename(s, 'Kitchen', 'Plan the party')
		expect(stepFor(s, 'Plan the party').id).toBe(started.id)
	})

	it('doesn’t write over a start they gave on another device meanwhile', () => {
		const s = fresh('post the letter')
		const before = s.state()
		const goalId = s.goal('Post the letter').id
		const on = (command: Command, name: string) => {
			let n = 0
			const ctx = { now: NOW, newId: () => `${name}${++n}`, calibration: calibrate(before) }
			const result = decide(before, command, ctx)
			if (!result.ok) throw new Error(result.message)
			return result.events
		}
		const phone = on({ type: 'edit', goalId, patch: { specific: 'Find a stamp' } }, 'phone')
		const here = on({ type: 'edit', goalId, title: 'Book the car’s MOT', patch: {} }, 'here')
		const end = replay([...s.events, ...phone, ...here]).goals[goalId]
		expect(end).toMatchObject({ title: 'Book the car’s MOT', smart: { specific: 'Find a stamp' } })
		expect(end?.guesses?.specific).toBeUndefined()
	})
})

describe('other people’s things', () => {
	const shown = (typed: string) => {
		const s = session()
		s.dump(typed)
		const goal = uncheckedGoals(s.state())[0] as Goal
		const { lines, more, seen } = toCheck(goal, s.state(), NOW)
		return { words: JSON.stringify([...lines, ...more]), seen: JSON.stringify(seen('all')) }
	}

	it.each(['delete our photos', 'take mums clothes to the charity shop', 'tidy dad’s room'])(
		'“%s” has no “Done when”, and a yes doesn’t cover one',
		(typed) => {
			expect(shown(typed).words).not.toMatch(/Done when|nothing left/)
			expect(shown(typed).seen).not.toMatch(/measurable/)
		},
	)

	it('still has one for anything else Nudge doesn’t know', () =>
		expect(shown('take the blorp to the charity shop').words).toMatch(/Done when/))
})
