import { describe, expect, it } from 'vitest'
import { acceptBatch } from '@/server/accept'
import { calibrate } from '../calibration'
import { asItIsNow } from '../checking'
import { type Command, decide } from '../decide'
import { eventSchema } from '../events'
import { apply, isOpen, listGoals, openSteps, replay } from '../journal'
import { quietProgress } from '../progress'
import { nextStep } from '../steps'
import type { Goal, NudgeEvent, NudgeState } from '../types'
import { whyNotUndone } from '../undo'
import { replay as replayBefore75 } from './before75/journal'
import { NOW, olderBigger, session } from './helpers'

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE
const later = (ms: number) => new Date(NOW.getTime() + ms)

type Session = ReturnType<typeof session>

/** Everything about a list that someone could ever notice, whatever its goals' ids are. */
function asItLooks({ events, state }: Session) {
	const now = state()
	const nameOf = (id: string | null) => (id ? now.goals[id]?.title : null)
	return {
		doing: nameOf(now.agreedId),
		counts: quietProgress(events, now, new Date(0)).allTime,
		learned: calibrate(now),
		list: listGoals(now, isOpen).map((goal) => {
			const { id, updatedAt, replacedBy, parentId, retryOf, card, ...rest } = goal
			return {
				...rest,
				isStepOf: nameOf(parentId),
				isRetry: retryOf !== null,
				asks: card?.question ?? null,
				wouldBringUp: goal.status === 'split' && nextStep(goal, now, true)?.title,
			}
		}),
	}
}

/** What's on the list by this name now, whatever it was before. */
const open = (s: Session, name: string) => {
	const goal = Object.values(s.state().goals).find((each) => each.title === name && isOpen(each))
	if (!goal) throw new Error(`Nothing open called ${name}`)
	return goal
}
const stepOf = (s: Session, name: string) => {
	const [step] = openSteps(s.state().goals, open(s, name).id)
	if (!step) throw new Error(`No step for ${name}`)
	return step
}

const LISTS: [string, () => Session][] = [
	['something quick', () => start('call mum', 'Call mum')],
	['something being done', () => doing(start('call mum\nbuy milk', 'Call mum'), 'Call mum')],
	['a step', () => start('sort the garage\ncall mum', 'Sort the garage', true)],
	[
		'a step being done',
		() => {
			const s = start('sort the garage\ncall mum', 'Sort the garage', true)
			s.run({ type: 'agree', goalId: stepOf(s, 'Sort the garage').id })
			return s
		},
	],
	[
		'something put back twice, with another being done',
		() => {
			const s = start('call mum\nbuy milk', 'Call mum')
			for (const _ of [1, 2])
				s.run({ type: 'putBack', goalId: open(doing(s, 'Call mum'), 'Call mum').id })
			return doing(s, 'Buy milk')
		},
	],
	[
		'something bigger with a history',
		() => {
			const s = start('sort the garage\nget fit', 'Sort the garage')
			for (const outcome of ['succeeded', 'failed', 'succeeded'] as const)
				s.run({ type: 'finish', goalId: stepOf(s, 'Sort the garage').id, outcome })
			return s
		},
	],
	[
		'something bigger that is waiting on “Is that all of it?”',
		() => {
			const s = start('book the car MOT', 'Book the car MOT', false, 'job')
			for (let i = 0; i < 9 && !open(s, 'Book the car MOT').card; i++)
				s.run({ type: 'finish', goalId: stepOf(s, 'Book the car MOT').id, outcome: 'succeeded' })
			return s
		},
	],
	[
		'something bigger that is having a rest',
		() => {
			const s = start('get fit', 'Get fit')
			for (const _ of [1, 2])
				s.run({ type: 'finish', goalId: stepOf(s, 'Get fit').id, outcome: 'failed' })
			return s
		},
	],
	[
		'something bigger from before ADR 10',
		() => {
			const s = session(NOW, [olderBigger('Sort the loft', 'Open the hatch')])
			main.set(s, () => open(s, 'Sort the loft').id)
			return s
		},
	],
]

/** The thing each list is about. */
const main = new WeakMap<Session, () => string>()

function start(text: string, name: string, isStep = false, kind?: 'job') {
	const s = session()
	s.dump(text)
	if (kind) s.run({ type: 'edit', goalId: open(s, name).id, patch: {}, kind })
	main.set(s, () => (isStep ? stepOf(s, name).id : open(s, name).id))
	return s
}

function doing(s: Session, name: string) {
	s.run({ type: 'agree', goalId: open(s, name).id })
	return s
}

const SLIPS: [string, (goalId: string) => Command][] = [
	['Done', (goalId) => ({ type: 'finish', goalId, outcome: 'succeeded' })],
	['Failed', (goalId) => ({ type: 'finish', goalId, outcome: 'failed' })],
	['All done', (goalId) => ({ type: 'complete', goalId })],
	['Remove', (goalId) => ({ type: 'remove', goalId })],
	['A quick task', (goalId) => ({ type: 'edit', goalId, patch: {}, kind: 'task' })],
]

const CASES = LISTS.flatMap(([list, make]) =>
	SLIPS.flatMap(([slip, command]) => {
		const s = make()
		const isBigger = s.state().goals[main.get(s)?.() ?? '']?.status === 'split'
		const isForBigger = slip === 'All done' || slip === 'A quick task'
		const isForEither = slip === 'Remove'
		return isForEither || isBigger === isForBigger ? [[slip, list, make, command] as const] : []
	}),
)

const run = (make: () => Session, command: (goalId: string) => Command) => {
	const s = make()
	s.setNow(later(MINUTE))
	const before = asItLooks(s)
	const goalId = main.get(s)?.() ?? ''
	const did = s.run(command(goalId))
	expect(asItLooks(s)).not.toEqual(before)
	return { s, before, goalId, did }
}

describe('undoing a slip', () => {
	it.each(CASES)('“%s” on %s gives back exactly what was there', (_slip, _list, make, command) => {
		const { s, before, did } = run(make, command)
		s.setNow(later(2 * MINUTE))
		const saved = s.events.length
		for (const event of s.undo(did)) expect(eventSchema.parse(event)).toEqual(event)
		expect(asItLooks(s)).toEqual(before)
		expect(acceptBatch(s.events.slice(0, saved), s.events.slice(saved), later(DAY)).ok).toBe(true)
	})

	it.each(CASES)(
		'after undoing “%s” on %s, everything else still works, in older tabs too',
		(...[, , make, command]) => {
			// Every change is replayed on the version before ADR 10 as well (helpers.ts).
			const { s, before, did } = run(make, command)
			s.undo(did)
			// The same slip, and undone, again.
			s.undo(s.run(command(main.get(s)?.() ?? '')))
			expect(asItLooks(s)).toEqual(before)
			for (const outcome of ['failed', 'succeeded'] as const)
				for (const { id } of listGoals(s.state(), ({ status }) => status === 'ready')) {
					s.run({ type: 'agree', goalId: id })
					s.run({ type: 'finish', goalId: id, outcome })
					s.run({ type: 'reflect', goalId: id, reflection: { note: 'Fine' }, retry: true })
				}
			for (let days = 1; days < 40; days++) {
				s.setNow(later(days * DAY))
				s.run({ type: 'expire' })
			}
			for (const { id } of listGoals(s.state(), ({ status }) => status === 'split'))
				s.run({ type: 'complete', goalId: id })
		},
	)

	it('can’t be done twice', () => {
		const s = start('call mum', 'Call mum')
		const did = s.run({ type: 'remove', goalId: open(s, 'Call mum').id })
		s.undo(did)
		expect(() => s.undo(did)).toThrow('“Call mum” has changed on another device or tab since')
		expect(listGoals(s.state(), isOpen)).toHaveLength(1)
	})

	it('after midnight, gives a fresh day to what would otherwise fail at once', () => {
		const s = start('call mum today', 'Call mum')
		s.setNow(later(13.9 * 60 * MINUTE))
		const did = s.run({ type: 'remove', goalId: main.get(s)?.() ?? '' })
		s.setNow(later(14.2 * 60 * MINUTE))
		s.undo(did)
		expect(s.run({ type: 'expire' })).toEqual([])
		expect(listGoals(s.state(), isOpen)).toMatchObject([{ guesses: { dueAt: 'unsure' } }])
	})

	it('leads from the old one to the copy, so a half-typed form stays with it', () => {
		const s = start('sort the garage', 'Sort the garage')
		const id = main.get(s)?.() ?? ''
		s.undo(s.run({ type: 'edit', goalId: id, patch: {}, kind: 'task' }))
		expect(asItIsNow(id, s.state())).toMatchObject({ title: 'Sort the garage', status: 'split' })
	})
})

describe('undoing when the list has moved on', () => {
	const done = () => {
		const s = start('sort the garage\nbuy milk', 'Sort the garage', true)
		const goalId = main.get(s)?.() ?? ''
		s.run({ type: 'agree', goalId })
		const did = s.run({ type: 'finish', goalId, outcome: 'succeeded' })
		return { s, goalId, did, next: stepOf(s, 'Sort the garage') }
	}

	it('leaves something alone that was looked back on since, and says so', () => {
		const { s, goalId, did } = done()
		s.run({ type: 'reflect', goalId, reflection: { note: 'Found the key' }, retry: false })
		const before = s.state()
		expect(() => s.undo(did)).toThrow('has changed on another device or tab since')
		expect(s.state()).toEqual(before)
	})

	it.each<[string, (id: string) => Command]>([
		['started', (goalId) => ({ type: 'agree', goalId })],
		['finished', (goalId) => ({ type: 'finish', goalId, outcome: 'succeeded' })],
		['changed', (goalId) => ({ type: 'edit', goalId, patch: { minutes: 7 } })],
	])('keeps the next step if that was %s since', (_, change) => {
		const { s, goalId, did, next } = done()
		s.run(change(next.id))
		const changed = s.state().goals[next.id]
		const { agreedId } = s.state()
		s.undo(did)
		expect(s.state().goals[next.id]).toEqual(changed)
		expect(s.state().agreedId ?? agreedId).toBe(agreedId ?? s.state().goals[goalId]?.replacedBy)
		const back = s.state().goals[goalId]?.replacedBy ?? ''
		expect(isOpen(s.state().goals[back] ?? { status: 'removed' })).toBe(true)
	})

	it('never pushes aside what’s being done now', () => {
		const { s, goalId, did } = done()
		const milk = open(s, 'Buy milk').id
		s.run({ type: 'agree', goalId: milk })
		s.undo(did)
		expect(s.state().agreedId).toBe(milk)
		const back = s.state().goals[s.state().goals[goalId]?.replacedBy ?? '']
		expect(back).toMatchObject({ status: 'ready', timesPutBack: 0 })
		expect(back?.startedAt).not.toBeNull()
	})

	it('leaves a step alone once all of it is done', () => {
		const { s, did } = done()
		s.run({ type: 'complete', goalId: open(s, 'Sort the garage').id })
		expect(() => s.undo(did)).toThrow(
			/^“Sort the garage” was marked done on another device or tab. So Nudge left “.+” as it is.$/,
		)
	})

	/** One device's unsaved changes, on top of what another saved first. */
	const catchUp = (saved: NudgeEvent[], waiting: NudgeEvent[]) => {
		const list = [...saved]
		let state: NudgeState = replay(list)
		for (const event of waiting) {
			const result = apply(state, event)
			if (!result.ok) continue
			state = result.state
			list.push(event)
		}
		replayBefore75(list)
		return state
	}
	/** An undo made without knowing what another device did. */
	const undoUnaware = (s: Session, did: NudgeEvent[]) => {
		const first = s.events.findIndex(({ id }) => id === did[0]?.id)
		let n = 0
		const ctx = {
			now: later(MINUTE),
			newId: () => `phone${++n}`,
			calibration: calibrate(s.state()),
		}
		const before = replay(s.events.slice(0, first))
		const decision = decide(s.state(), { type: 'undo', before, did }, ctx)
		if (!decision.ok) throw new Error(decision.message)
		return decision.events
	}

	it('goes in whole or not at all when the other device had looked back on it', () => {
		const { s, goalId, did } = done()
		const waiting = undoUnaware(s, did)
		s.setNow(later(MINUTE / 2))
		s.run({ type: 'reflect', goalId, reflection: { note: 'Found the key' }, retry: false })
		expect(catchUp(s.events, waiting)).toEqual(s.state())
	})

	it('goes in whole or not at all when the other device had finished the quick task', () => {
		const s = start('sort the garage', 'Sort the garage')
		const goalId = main.get(s)?.() ?? ''
		const did = s.run({ type: 'edit', goalId, patch: {}, kind: 'task' })
		const waiting = undoUnaware(s, did)
		s.setNow(later(MINUTE / 2))
		s.run({
			type: 'finish',
			goalId: s.state().goals[goalId]?.replacedBy ?? '',
			outcome: 'succeeded',
		})
		expect(catchUp(s.events, waiting)).toEqual(s.state())
	})

	it('never reopens a step of something the other device had finished', () => {
		const { s, goalId, did } = done()
		const waiting = undoUnaware(s, did)
		s.setNow(later(MINUTE / 2))
		s.run({ type: 'complete', goalId: open(s, 'Sort the garage').id })
		const state = catchUp(s.events, waiting)
		expect(state).toEqual(s.state())
		expect(state.agreedId).toBeNull()
		const step = state.goals[goalId]
		expect(step && whyNotUndone(step, state)).toMatch(
			/^“Sort the garage” was marked done on another device or tab. So Nudge left “.+” as it is.$/,
		)
	})

	it('stays when only half of the other device’s “All done” got there first', () => {
		const { s, goalId, did } = done()
		const waiting = undoUnaware(s, did)
		s.setNow(later(MINUTE / 2))
		s.run({ type: 'complete', goalId: open(s, 'Sort the garage').id })
		const [answered] = s.events.splice(-1)
		const state = catchUp(s.events, [...waiting, answered as NudgeEvent])
		expect(isOpen(state.goals[state.goals[goalId]?.replacedBy ?? ''] as Goal)).toBe(true)
		expect(listGoals(state, isOpen).map(({ title }) => title)).toContain('Sort the garage')
	})

	it('never hides that it was done elsewhere at the very moment it was marked as failed here', () => {
		const s = start('call mum', 'Call mum')
		const goalId = main.get(s)?.() ?? ''
		const goal = s.state().goals[goalId] as Goal
		const did = s.run({ type: 'finish', goalId, outcome: 'failed' })
		const waiting = undoUnaware(s, did)
		const at = s.state().goals[goalId]?.updatedAt ?? ''
		const { title, smart } = goal
		const result = {
			outcome: 'succeeded',
			auto: false,
			cause: null,
			finishedAt: later(-MINUTE).toISOString(),
		} as const
		s.events.push({
			...{ id: 'laptop', at, type: 'kept', goalId, reflection: null, ...result },
			goal: { id: goalId, title, smart, parentId: null, card: null },
		})
		expect(s.state().goals[goalId]?.status).toBe('succeeded')
		expect(catchUp(s.events, waiting)).toEqual(s.state())
	})

	it('keeps a next step that the other device had started', () => {
		const { s, goalId, did, next } = done()
		const waiting = undoUnaware(s, did)
		s.setNow(later(MINUTE / 2))
		s.run({ type: 'edit', goalId: next.id, patch: { minutes: 7 } })
		const state = catchUp(s.events, waiting)
		expect(state.goals[next.id]).toMatchObject({ status: 'ready', smart: { minutes: 7 } })
		expect(state.goals[goalId]?.replacedBy).toBeTruthy()
	})
})

describe('the day passing while something is being done', () => {
	const overnight = () => {
		const s = doing(start('call mum today\nbuy milk next week', 'Call mum'), 'Call mum')
		s.setNow(later(3 * DAY))
		return s
	}

	it('doesn’t fail it', () => {
		const s = overnight()
		s.run({ type: 'expire' })
		expect(s.state().agreedId).toBe(open(s, 'Call mum').id)
	})

	it.each<[string, (s: Session) => Command]>([
		['putting it back', (s) => ({ type: 'putBack', goalId: open(s, 'Call mum').id })],
		['starting something else', (s) => ({ type: 'agree', goalId: open(s, 'Buy milk').id })],
	])('doesn’t make %s fail it either', (_, command) => {
		const s = overnight()
		s.run(command(s))
		s.run({ type: 'expire' })
		expect(open(s, 'Call mum')).toMatchObject({ status: 'ready', guesses: { dueAt: 'unsure' } })
	})

	it('keeps a new day given on another device meanwhile', () => {
		const s = overnight()
		const goalId = open(s, 'Call mum').id
		const { length } = s.events
		const day = s.run({ type: 'putBack', goalId }).at(-1) as NudgeEvent
		s.events.length = length
		const dueAt = later(9 * DAY).toISOString()
		s.run({ type: 'edit', goalId, patch: { dueAt } })
		expect(apply(s.state(), day)).toMatchObject({ ok: false })
		expect(open(s, 'Call mum').smart.dueAt).toBe(dueAt)
	})
})
