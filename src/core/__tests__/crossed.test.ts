import { describe, expect, it } from 'vitest'
import { calibrate } from '../calibration'
import {
	addAgain,
	goesWithAdding,
	hasMore,
	type LeftOut,
	makesASecond,
	mendCrossing,
	notOnList,
	restOfIt,
	withWhatTheyGave,
	wordsIn,
} from '../crossed'
import { type Command, decide } from '../decide'
import { apply, listGoals, openSteps, replay } from '../journal'
import { quietProgress } from '../progress'
import type { Goal, GoalKind, NudgeEvent, NudgeState } from '../types'
import { untangle } from '../untangle'
import { apply as applyBefore75, replay as replayBefore75 } from './before75/journal'
import { NOW, session } from './helpers'

const DAY = 86_400_000
const at = (days: number) => new Date(NOW.getTime() + days * DAY)

let ids = 0
const contextFor = (state: NudgeState, now: Date, device = 'x') => ({
	now,
	newId: () => `${device}${++ids}`,
	calibration: calibrate(state),
})

/** One device's own changes to a list they all had. */
function away(both: NudgeEvent[], device: string, now: Date, commands: Command[]) {
	const list = [...both]
	for (const command of commands) {
		const state = replay(list)
		const decision = decide(state, command, contextFor(state, now, device))
		if (!decision.ok) throw new Error(decision.message)
		list.push(...decision.events)
	}
	return list.slice(both.length)
}

/** What a device does when another has saved first: its own changes go on top, then it mends. */
function catchUp(both: NudgeEvent[], saved: NudgeEvent[], waiting: NudgeEvent[], now = NOW) {
	const list = [...both, ...saved]
	const theirs = replay(list)
	let after = theirs
	for (const event of waiting) {
		const result = apply(after, event)
		if (!result.ok) continue
		after = result.state
		list.push(event)
	}
	const sides = { before: replay(both), mine: replay([...both, ...waiting]), theirs, after }
	const { events, leftOut } = mendCrossing(sides, contextFor(after, now))
	list.push(...events)
	// A tab still open on the version before ADR 10 has to be able to show it too.
	replayBefore75(list)
	return { list, state: replay(list), leftOut }
}

const open = (state: NudgeState) =>
	listGoals(state, ({ status, parentId }) => !parentId && ['ready', 'split'].includes(status))

const WHY = 'The kitchen ceiling is dripping'
const plumber = () => {
	const s = session()
	s.dump('call the plumber')
	return { both: s.events, id: s.goal('Call the plumber').id }
}
const garage = () => {
	const s = session()
	s.dump('sort the garage')
	return {
		both: s.events,
		id: s.goal('Sort the garage').id,
		stepId: s.stepOf('Sort the garage').id,
	}
}
const typeWhy = (goalId: string, relevant = WHY): Command => ({
	type: 'edit',
	goalId,
	patch: { relevant },
})
const makeIt = (goalId: string, kind: GoalKind, relevant?: string): Command => ({
	type: 'edit',
	goalId,
	kind,
	patch: relevant ? { relevant } : {},
})

it('keeps newer words with a result that’s put back', () => {
	const s = session()
	s.dump('sort the garage')
	const { id } = s.goal('Sort the garage')
	const phone = away(s.events, 'phone', NOW, [
		{ type: 'edit', goalId: id, patch: { relevant: WHY } },
		{ type: 'remove', goalId: id },
	])
	const computer = away(s.events, 'computer', NOW, [{ type: 'complete', goalId: id }])
	const { state } = catchUp(s.events, phone, computer)
	expect(state.goals[id]).toMatchObject({ status: 'succeeded', smart: { relevant: WHY } })
})

describe('an undo that couldn’t go in, as another device got there first', () => {
	/** Taken off and undone on the phone, offline, while the computer does a step of it. */
	const refused = (say: (s: ReturnType<typeof session>, jobId: string) => void) => {
		const s = session()
		s.dump('sort the garage')
		const { id } = s.goal('Sort the garage')
		say(s, id)
		const both = s.events
		const computer = away(both, 'computer', NOW, [
			{ type: 'finish', goalId: s.stepOf('Sort the garage').id, outcome: 'succeeded' },
		])
		const removed = away(both, 'phone', NOW, [{ type: 'remove', goalId: id }])
		const undone = away([...both, ...removed], 'undo', NOW, [
			{ type: 'undo', before: replay(both), did: removed },
		])
		return { id, ...catchUp(both, computer, [...removed, ...undone]) }
	}

	it('offers it again with what they’d said, and never counts the finished step twice', () => {
		const { id, list, state, leftOut } = refused((s, id) =>
			s.run({ type: 'edit', goalId: id, patch: { relevant: WHY } }),
		)
		expect(state.goals[id]?.status).toBe('removed')
		expect(leftOut).toEqual([
			{
				goalId: null,
				title: 'Sort the garage',
				change: { kind: 'job', patch: { relevant: WHY } },
				instead: { patch: {} },
				nowhere: 'undo',
				was: id,
			},
		])
		const again = addAgain(leftOut[0] as LeftOut, state, NOW) as Command
		const after = replay([...list, ...away(list, 'again', NOW, [again])])
		expect(open(after)).toMatchObject([{ title: 'Sort the garage', smart: { relevant: WHY } }])
		expect(open(after)[0]?.stepsDone).toEqual([])
		const done = listGoals(after, ({ finishedAt }) => finishedAt !== null)
		expect(done).toHaveLength(1)
		expect(quietProgress(list, state, NOW).allTime.done).toBe(1)
	})

	it('never begins again with a step that was done on the other device, nor comes to it later', () => {
		const { list, state, leftOut } = refused(() => {})
		const done = listGoals(state, ({ finishedAt }) => finishedAt !== null)[0] as Goal
		const added = [
			...list,
			...away(list, 'again', NOW, [addAgain(leftOut[0] as LeftOut, state, NOW) as Command]),
		]
		const again = open(replay(added))[0] as Goal
		const steps: string[] = []
		for (let i = 0; i < 6; i++) {
			const step = openSteps(replay(added).goals, again.id)[0]
			if (!step) break
			steps.push(step.title)
			added.push(
				...away(added, `do${i}`, NOW, [{ type: 'finish', goalId: step.id, outcome: 'succeeded' }]),
			)
		}
		expect(steps.length).toBeGreaterThan(1)
		expect(steps).not.toContain(done.title)
	})

	it('has a step they named in it, unless that’s the one that’s done', () => {
		const named = (s: ReturnType<typeof session>) =>
			s.run({
				type: 'edit',
				goalId: s.stepOf('Sort the garage').id,
				patch: { relevant: WHY },
				title: 'Move the boxes',
			})
		expect(refused(named).leftOut).toMatchObject([{ title: 'Sort the garage', nowhere: 'undo' }])
		expect(refused(named).leftOut[0]).not.toHaveProperty('step')

		// This time the computer changes the whole thing instead, so the step is still to do.
		const s = session()
		s.dump('sort the garage')
		named(s)
		const { id } = s.goal('Sort the garage')
		const removed = away(s.events, 'phone', NOW, [{ type: 'remove', goalId: id }])
		const undone = away([...s.events, ...removed], 'undo', NOW, [
			{ type: 'undo', before: replay(s.events), did: removed },
		])
		const later = new Date(NOW.getTime() + 60_000)
		const computer = away(s.events, 'computer', later, [{ type: 'remove', goalId: id }])
		const { leftOut } = catchUp(s.events, computer, [...removed, ...undone])
		expect(leftOut).toMatchObject([
			{ title: 'Sort the garage', step: { title: 'Move the boxes', patch: { relevant: WHY } } },
		])
	})

	it('has nothing worrying in it, whoever typed it', () => {
		const said = refused((s, id) =>
			s.run({
				type: 'edit',
				goalId: id,
				patch: { relevant: 'I want to kill myself', measurable: 'The bikes fit' },
			}),
		)
		expect(said.leftOut[0]?.change).toEqual({ kind: 'job', patch: { measurable: 'The bikes fit' } })
		expect(JSON.stringify(said.leftOut)).not.toContain('kill')
	})
})

describe('words typed on one device while the other made it another kind of thing', () => {
	it.each(['words', 'kind'])('go along to the new one, when the %s saved first', (first) => {
		const { both, id } = plumber()
		const words = away(both, 'computer', NOW, [typeWhy(id)])
		const kind = away(both, 'phone', NOW, [makeIt(id, 'job')])
		const { state, leftOut } =
			first === 'words' ? catchUp(both, words, kind) : catchUp(both, kind, words)
		expect(open(state).map((g) => [g.kind, g.smart.relevant])).toEqual([['job', WHY]])
		expect(leftOut).toEqual([])
	})

	it('are shown when both typed something in the same place', () => {
		const { both, id } = plumber()
		const phone = away(both, 'phone', NOW, [makeIt(id, 'job', 'Mum asked me to')])
		const computer = away(both, 'computer', NOW, [makeIt(id, 'goal', WHY)])
		const { state, leftOut } = catchUp(both, phone, computer)
		const [goal] = open(state)
		expect(goal?.smart.relevant).toBe('Mum asked me to')
		expect(leftOut).toEqual([
			{
				goalId: goal?.id,
				title: 'Call the plumber',
				change: { kind: 'goal', patch: { relevant: WHY } },
				instead: { kind: 'job', patch: { relevant: 'Mum asked me to' } },
				nowhere: null,
			},
		])
	})

	it('are shown when it was the other device’s that gave way', () => {
		const { both, id } = plumber()
		const phone = away(both, 'phone', NOW, [typeWhy(id)])
		const computer = away(both, 'computer', NOW, [typeWhy(id, 'Mum asked me to')])
		const { leftOut } = catchUp(both, phone, computer)
		expect(leftOut.map(({ change, instead }) => [change.patch, instead.patch])).toEqual([
			[{ relevant: WHY }, { relevant: 'Mum asked me to' }],
		])
	})

	it('are shown with everything else they said, when it was taken off', () => {
		const { both, id } = plumber()
		const phone = away(both, 'phone', NOW, [{ type: 'remove', goalId: id }])
		const dueAt = at(5).toISOString()
		const computer = away(both, 'computer', NOW, [
			{ type: 'edit', goalId: id, patch: { dueAt } },
			typeWhy(id),
		])
		const { leftOut } = catchUp(both, phone, computer)
		expect(leftOut).toMatchObject([
			{
				goalId: null,
				nowhere: 'removed',
				change: { title: 'Call the plumber', patch: { relevant: WHY, dueAt } },
			},
		])
	})

	it('say nothing when nothing was typed', () => {
		const { both, id } = plumber()
		const phone = away(both, 'phone', NOW, [{ type: 'remove', goalId: id }])
		const computer = away(both, 'computer', NOW, [makeIt(id, 'job')])
		expect(catchUp(both, phone, computer).leftOut).toEqual([])
	})

	it('aren’t put on show when they aren’t for a list', () => {
		const { both, id } = plumber()
		const phone = away(both, 'phone', NOW, [{ type: 'remove', goalId: id }])
		// Only an older version would have saved this.
		const computer: NudgeEvent[] = [
			{
				id: 'older',
				at: NOW.toISOString(),
				type: 'edited',
				goalId: id,
				patch: { relevant: 'I want to die' },
			},
		]
		expect(catchUp(both, phone, computer).leftOut).toEqual([])
	})
})

describe('adding words again', () => {
	const shown = (both: NudgeEvent[], id: string, other: Command) => {
		const phone = away(both, 'phone', NOW, [other])
		const computer = away(both, 'computer', NOW, [makeIt(id, 'goal', WHY)])
		const { state, leftOut, list } = catchUp(both, phone, computer)
		return { state, left: leftOut[0] as LeftOut, list }
	}
	const add = (list: NudgeEvent[], left: LeftOut) => {
		const command = addAgain(left, replay(list), NOW)
		if (!command) throw new Error('nothing to add')
		return replay([...list, ...away(list, 'again', NOW, [command])])
	}

	it('puts them in, even if it has become another kind of thing since', () => {
		const { both, id } = plumber()
		const { state, left, list } = shown(both, id, makeIt(id, 'job', 'Mum asked me to'))
		const jobId = open(state)[0]?.id ?? ''
		list.push(...away(list, 'later', NOW, [makeIt(jobId, 'task')]))
		const [goal] = open(add(list, left))
		expect([goal?.kind, goal?.smart.relevant]).toEqual(['goal', WHY])
	})

	it('makes a new one when it’s gone, without a day that has passed', () => {
		const { both, id } = plumber()
		const { left, list } = shown(both, id, { type: 'remove', goalId: id })
		left.change.patch.dueAt = at(-1).toISOString()
		const [goal] = open(add(list, left))
		expect([goal?.title, goal?.kind, goal?.smart.relevant]).toEqual([
			'Call the plumber',
			'goal',
			WHY,
		])
		expect(Date.parse(goal?.smart.dueAt ?? '')).toBeGreaterThan(NOW.getTime())
	})

	it('gives back the words alone when there’s no room for them', () => {
		const { both, id } = plumber()
		const phone = away(both, 'phone', NOW, [makeIt(id, 'job')])
		const specific = 'Look up their number'
		const computer = away(both, 'computer', NOW, [
			{ type: 'edit', goalId: id, patch: { specific } },
		])
		const { leftOut } = catchUp(both, phone, computer)
		expect(leftOut.map(({ nowhere }) => nowhere)).toEqual(['noRoom'])
		expect(addAgain(leftOut[0] as LeftOut, replay(both), NOW)).toBeNull()
		expect(wordsIn(leftOut[0] as LeftOut)).toBe(specific)
	})

	it('has the first step they typed as the first step of something bigger', () => {
		const left: LeftOut = {
			goalId: null,
			title: 'Learn some spanish',
			change: { kind: 'goal', patch: { specific: 'Find my old phrasebook', minutes: 10 } },
			instead: { patch: {} },
			nowhere: 'removed',
		}
		const state = add([], left)
		const [goal] = open(state)
		const [step] = openSteps(state.goals, goal?.id ?? '')
		expect([step?.title, step?.smart.minutes]).toEqual(['Find my old phrasebook', 10])
	})
})

describe('a result recorded on one device', () => {
	const DONE: Command['type'] = 'finish'
	it.each(['succeeded', 'failed'] as const)(
		'is kept as %s when the other had made it another kind of thing',
		(outcome) => {
			const { both, id } = plumber()
			const phone = away(both, 'phone', NOW, [makeIt(id, 'job')])
			const computer = away(both, 'computer', NOW, [{ type: DONE, goalId: id, outcome } as Command])
			const { list, state } = catchUp(both, phone, computer)
			expect(state.goals[id]).toMatchObject({ status: outcome, isClosed: true })
			expect(open(state)).toHaveLength(1)
			const { done, lessons } = quietProgress(list, state, NOW).allTime
			expect([done, lessons]).toEqual(outcome === 'succeeded' ? [1, 0] : [0, 1])
		},
	)

	it('is kept for a step, when its job became a quick task', () => {
		const { both, id, stepId } = garage()
		const phone = away(both, 'phone', NOW, [makeIt(id, 'task')])
		const computer = away(both, 'computer', NOW, [
			{ type: 'finish', goalId: stepId, outcome: 'succeeded' },
		])
		for (const [first, second] of [
			[phone, computer],
			[computer, phone],
		] as const)
			expect(catchUp(both, first, second).state.goals[stepId]?.status).toBe('succeeded')
	})

	it('still says all done, when the other had only finished its step', () => {
		const { both, id, stepId } = garage()
		const phone = away(both, 'phone', NOW, [{ type: 'complete', goalId: id }])
		const computer = away(both, 'computer', NOW, [
			{ type: 'finish', goalId: stepId, outcome: 'succeeded' },
		])
		const { state } = catchUp(both, computer, phone)
		expect(state.goals[id]?.status).toBe('succeeded')
		expect(openSteps(state.goals, id)).toEqual([])
	})

	it('is done, not missed, when its day passed on the other', () => {
		const { both, id } = plumber()
		const computer = away(both, 'computer', at(3), [{ type: 'expire' }])
		const phone = away(both, 'phone', NOW, [{ type: 'finish', goalId: id, outcome: 'succeeded' }])
		expect(catchUp(both, computer, phone, at(3)).state.goals[id]?.status).toBe('succeeded')
	})

	it('comes with what was said about it, even for something the other never had', () => {
		const { both, id } = plumber()
		const phone = away(both, 'phone', NOW, [makeIt(id, 'goal')])
		const list = [...both, ...away(both, 'computer', NOW, [makeIt(id, 'job')])]
		const jobId = open(replay(list))[0]?.id ?? ''
		const stepId = openSteps(replay(list).goals, jobId)[0]?.id ?? ''
		list.push(
			...away(list, 'computer', NOW, [
				{ type: 'finish', goalId: stepId, outcome: 'succeeded' },
				{ type: 'reflect', goalId: stepId, reflection: { note: 'Do it early' } },
			]),
		)
		const { state } = catchUp(both, phone, list.slice(both.length))
		expect(state.goals[stepId]).toMatchObject({
			status: 'succeeded',
			reflection: { note: 'Do it early' },
			parentId: open(state)[0]?.id,
		})
	})

	it('keeps both notes when each device made one', () => {
		const { both, id } = plumber()
		const done = [
			...both,
			...away(both, 'b', NOW, [{ type: 'finish', goalId: id, outcome: 'succeeded' }]),
		]
		const note = (words: string): Command => ({
			type: 'reflect',
			goalId: id,
			reflection: { note: words },
		})
		const { state } = catchUp(
			done,
			away(done, 'phone', NOW, [note('Ring early')]),
			away(done, 'computer', NOW, [note('Ask for Sam')]),
		)
		expect(state.goals[id]?.reflection?.note).toBe('Ring early\nAsk for Sam')
	})
})

describe('a change of kind, on one device', () => {
	it('keeps a step as the first thing to do, if they named it', () => {
		const s = session()
		s.dump('sort the garage')
		const title = 'Ring Dave about his van'
		s.run({ type: 'edit', goalId: s.stepOf('Sort the garage').id, title, patch: {} })
		s.run(makeIt(s.goal('Sort the garage').id, 'task'))
		expect(open(s.state())[0]?.smart.specific).toBe(title)
	})

	it('keeps what they said about a step, when its job becomes a quick task', () => {
		const s = session()
		s.dump('sort the garage')
		s.run(typeWhy(s.stepOf('Sort the garage').id))
		s.run(makeIt(s.goal('Sort the garage').id, 'task'))
		expect(open(s.state())[0]?.smart.relevant).toBe(WHY)
	})

	it('leaves a step alone once they’ve said something about it', () => {
		const s = session()
		s.dump('call the plumber')
		s.run(makeIt(s.goal('Call the plumber').id, 'job'))
		const { id } = openSteps(s.state().goals, open(s.state())[0]?.id ?? '')[0] as Goal
		s.run(typeWhy(id))
		s.run(makeIt(open(s.state())[0]?.id ?? '', 'goal'))
		expect(s.state().goals[id]).toMatchObject({ status: 'ready', smart: { relevant: WHY } })
	})
})

describe('finished steps, on one device', () => {
	it('stay done, and on Progress, when their job becomes a quick task', () => {
		const s = session()
		s.dump('sort the garage')
		const done = [0, 1].map(() => {
			const { id } = s.stepOf('Sort the garage')
			s.run({ type: 'finish', goalId: id, outcome: 'succeeded' })
			return id
		})
		s.run(makeIt(s.goal('Sort the garage').id, 'task'))
		for (const id of done) expect(s.state().goals[id]?.status).toBe('succeeded')
		expect(calibrate(s.state()).results).toBe(2)
		// Nothing more can happen to them: an older tab, which has them as removed, couldn't follow it.
		const about = { goalId: done[0] ?? '', reflection: {} }
		expect(() => s.run({ type: 'reflect', ...about })).toThrow(/only its result/)
	})
})

describe('three devices used at random, one of them on the live version', () => {
	/** The same "random" numbers every time, so that a failure can be looked into. */
	const numbers = (seed: number) => () => {
		seed = (seed * 1664525 + 1013904223) >>> 0
		return seed / 2 ** 32
	}
	const THINGS = ['call the plumber', 'get fit', 'sort the garage', 'buy milk', 'learn Spanish']
	const isOn = ({ status }: Goal) => ['ready', 'agreed', 'split'].includes(status)
	const typedIn = (goals: Goal[]) =>
		new Set(
			JSON.stringify(
				goals.map(({ smart, title, pace, reflection }) => [smart, title, pace, reflection]),
			).match(/(?<!Part of “)typed-\w+/g),
		)
	const onShow = (state: NudgeState) => listGoals(state, ({ status }) => status !== 'removed')

	it('never lose typed words or results without a word', () => {
		const lost: string[] = []
		for (let run = 1; run <= 400; run++) {
			const random = numbers(run * 104_729)
			const oneOf = <T>(all: T[]) => all[Math.floor(random() * all.length)] as T
			let typed = 0
			let now = NOW

			const changesOn = (both: NudgeEvent[], device: string, times: number) => {
				const list = [...both]
				for (let i = 0; i < times; i++) {
					now = new Date(now.getTime() + random() * DAY)
					const state = replay(list)
					const goal = oneOf(listGoals(state, isOn))
					const words = `typed-${device}${++typed}`
					const text = oneOf(THINGS)
					const dump = { type: 'dump', text, drafts: untangle(text, { now }) } satisfies Command
					const commands: Command[] = [dump, { type: 'expire' }]
					if (goal) {
						const goalId = goal.id
						commands.push(
							{ type: 'remove', goalId },
							{ type: 'edit', goalId, patch: { [oneOf(['relevant', 'measurable'])]: words } },
							{ type: 'edit', goalId, patch: {}, title: words },
							goal.status === 'split'
								? { type: 'complete', goalId }
								: { type: 'finish', goalId, outcome: oneOf(['succeeded', 'failed']) },
						)
						if (!goal.parentId)
							for (const kind of ['task', 'job', 'goal'] as const)
								commands.push(makeIt(goalId, kind, oneOf([words, undefined])))
					}
					const finished = listGoals(
						state,
						(g) => !isOn(g) && g.status !== 'removed' && !g.isClosed,
					)
					if (finished.length)
						commands.push({
							type: 'reflect',
							goalId: oneOf(finished).id,
							reflection: { note: words },
						})
					list.push(...away(list, `${device}-`, now, [oneOf(commands)]))
				}
				return list.slice(both.length)
			}

			/** What the live version does, which knows nothing of kinds and has no mending. */
			const changesOnLive = (both: NudgeEvent[], times: number) => {
				const own: NudgeEvent[] = []
				for (let i = 0; i < times; i++) {
					now = new Date(now.getTime() + random() * DAY)
					const state = replayBefore75([...both, ...own]) as NudgeState
					const goal = oneOf(listGoals(state, ({ status }) => status === 'ready'))
					if (!goal) continue
					const base = { id: `live${run}-${i}`, at: now.toISOString(), goalId: goal.id }
					own.push(
						oneOf<NudgeEvent>([
							{ ...base, type: 'removed' },
							{ ...base, type: 'edited', patch: { relevant: `typed-live${++typed}` } },
							{ ...base, type: 'finished', outcome: 'succeeded', auto: false, cause: null },
							{
								...base,
								type: 'finished',
								outcome: 'failed',
								auto: false,
								cause: goal.startedAt ? 'ran-out-of-time' : 'never-started',
							},
						]),
					)
				}
				return own
			}

			const both = changesOn([], 'both', 4)
			const phone = changesOn(both, 'phone', 3)
			const computer = changesOn(both, 'computer', 3)
			const live = changesOnLive(both, 3)
			const order = [phone, computer, live].sort(() => random() - 0.5)

			let saved: NudgeEvent[] = []
			const leftOut: LeftOut[] = []
			/** What each device had of its own when it was done. */
			const sides: NudgeState[] = []
			/** What the live version took off or wrote over, which looks just like meaning to. */
			const byLive = new Set<string>()
			const onRecord = (state: NudgeState) => [
				...typedIn(onShow(state)),
				...listGoals(state, ({ finishedAt }) => finishedAt !== null)
					.filter(({ status }) => status !== 'removed')
					.map(({ id }) => id),
			]
			for (const own of order) {
				if (own === live) {
					const before = onRecord(replay([...both, ...saved]))
					let state = replayBefore75([...both, ...saved])
					for (const event of own) {
						// It drops its own change if that doesn't fit, which only its own code could stop.
						const result = applyBefore75(state, event)
						if (!result.ok) continue
						state = result.state
						saved.push(event)
					}
					const side = replay([...both, ...saved])
					const now = new Set(onRecord(side))
					for (const each of before) if (!now.has(each)) byLive.add(each)
					sides.push(side)
				} else {
					sides.push(replay([...both, ...own]))
					const result = catchUp(both, saved, own, now)
					saved = result.list.slice(both.length)
					leftOut.push(...result.leftOut)
				}
			}

			const end = replay([...both, ...saved])
			const found = new Set([
				...typedIn(onShow(end)),
				...(JSON.stringify(leftOut).match(/typed-\w+/g) ?? []),
			])
			const wasBefore = new Set(onRecord(replay(both)))
			/** Something from before they parted can go because one of them meant it to. */
			const isOnAll = (each: string) => sides.every((side) => onRecord(side).includes(each))
			for (const [at, side] of sides.entries()) {
				for (const words of typedIn(onShow(side))) {
					if (byLive.has(words)) continue
					if (wasBefore.has(words) && !isOnAll(words)) continue
					if (!found.has(words)) lost.push(`run ${run}: ${words} from ${['1st', '2nd', '3rd'][at]}`)
				}
				for (const { id, status, auto } of onShow(side)) {
					if (wasBefore.has(id) && !isOnAll(id)) continue
					if (byLive.has(id) || auto || (status !== 'succeeded' && status !== 'failed')) continue
					const kept = end.goals[id]?.status
					if (kept !== status && kept !== 'succeeded')
						lost.push(`run ${run}: ${id}, ${status} and now ${kept}`)
				}
			}
		}
		expect(lost).toEqual([])
	}, 30_000)
})

describe('adding something that’s gone again', () => {
	const dueAt = at(40).toISOString()
	const given = { relevant: WHY, minutes: 45, dueAt, specific: 'Find the number' }
	const gone = () => {
		const s = session()
		s.dump('call the plumber')
		const { id } = s.goal('Call the plumber')
		s.run({ type: 'edit', goalId: id, patch: given })
		s.run({ type: 'remove', goalId: id })
		return s.state().goals[id] as Goal
	}

	it('starts from everything they gave it, with what they typed on top', () => {
		const typed = { title: 'Call Jo', patch: { measurable: 'The tap is dry', minutes: 20 } }
		const left = withWhatTheyGave(gone(), typed)
		expect(left.change).toEqual({
			title: 'Call Jo',
			kind: 'task',
			patch: { ...given, measurable: 'The tap is dry', minutes: 20 },
		})
		expect(left.nowhere).toBe('removed')
	})

	it('leaves out guesses, and what the new kind has no place for', () => {
		const left = withWhatTheyGave(gone(), { kind: 'goal', pace: 'twice a week', patch: {} })
		expect(left.change).toEqual({
			kind: 'goal',
			pace: 'twice a week',
			patch: { relevant: WHY, dueAt },
		})
	})
})

describe('something finished on another device while it’s being put right here', () => {
	const MORE = 'Before the weekend'
	const finished = () => {
		const { both, id } = plumber()
		const before = [...both, ...away(both, 'both', NOW, [typeWhy(id)])]
		const computer = away(before, 'computer', NOW, [{ type: 'remove', goalId: id }])
		const phone = away(before, 'phone', NOW, [
			{ type: 'edit', goalId: id, patch: { measurable: MORE } },
		])
		return catchUp(before, computer, phone)
	}

	it('only what was really typed is listed, and the rest still goes back with it', () => {
		const { list, state, leftOut } = finished()
		const [left] = leftOut as [LeftOut]
		expect(notOnList(left, state)).toEqual(['measurable'])
		expect(hasMore(left, notOnList(left, state))).toBe(true)
		const again = addAgain(left, state, NOW) as Command
		const after = replay([...list, ...away(list, 'again', NOW, [again])])
		expect(open(after)).toMatchObject([{ smart: { relevant: WHY, measurable: MORE } }])
	})

	/** They type it in again themselves, with `patch` in it. */
	const byHand = (list: NudgeEvent[], patch: Record<string, string>) => {
		const s = session(NOW, list)
		s.dump('call the plumber')
		const [there] = open(s.state()) as [Goal]
		s.run({ type: 'edit', goalId: there.id, patch })
		return { s, there }
	}

	it('still has what they’d said before, if they add it by hand with only what was listed', () => {
		const { list, leftOut } = finished()
		const [left] = leftOut as [LeftOut]
		const { s, there } = byHand(list, { measurable: MORE })
		expect(notOnList(left, s.state())).toEqual(['relevant'])
		const asTheyPutIt = s.state().goals[there.id]
		// All of it comes back, as a second one, and the one they added stays as it is.
		expect(hasMore(left, ['relevant'])).toBe(true)
		expect(makesASecond(left, s.state())).toBe(true)
		s.run(addAgain(left, s.state(), NOW) as Command)
		expect(open(s.state())).toHaveLength(2)
		expect(s.state().goals[there.id]).toEqual(asTheyPutIt)
		expect(notOnList(left, s.state())).toEqual([])
	})

	it('still lists what they’ve since said another way, as that may be about something else', () => {
		const { list, leftOut } = finished()
		const { s } = byHand(list, { measurable: MORE, relevant: 'Mum’s coming to stay' })
		expect(notOnList(leftOut[0] as LeftOut, s.state())).toEqual(['relevant'])
	})

	it('goes by the one that has most of it when two have its name, and never by a step', () => {
		const { list, leftOut } = finished()
		const [left] = leftOut as [LeftOut]
		const { s, there } = byHand(list, { measurable: MORE, relevant: WHY })
		s.dump('call the plumber')
		expect(notOnList(left, s.state())).toEqual([])
		const asStep = { ...s.state(), goals: { ...s.state().goals } }
		asStep.goals[there.id] = { ...(asStep.goals[there.id] as Goal), parentId: 'something' }
		expect(notOnList(left, asStep)).toEqual(['measurable', 'relevant'])
	})

	it('a pace goes back with a long-term goal, whatever the name sounds like', () => {
		const { list, state, leftOut } = finished()
		const left: LeftOut = {
			...(leftOut[0] as LeftOut),
			change: { pace: 'a tap a week', patch: {} },
		}
		const command = addAgain(left, state, NOW) as Command
		const added = away(list, 'again', NOW, [command])
		const [goal] = open(replay([...list, ...added])).filter(({ parentId }) => !parentId)
		expect(goal).toMatchObject({ kind: 'goal' })
		expect(restOfIt(left, added, NOW)).toMatchObject([{ pace: 'a tap a week' }])
	})

	it('a pace stays as typed when something becomes a long-term goal along with it', () => {
		const s = session(NOW)
		s.dump('call the plumber')
		const goalId = s.goal('Call the plumber').id
		s.run({ type: 'edit', goalId, kind: 'goal', pace: 'a tap a week', patch: {} })
		const [goal] = open(s.state()).filter(({ parentId }) => !parentId)
		expect(goal).toMatchObject({ kind: 'goal', pace: 'a tap a week' })
		expect(goal?.guesses).not.toHaveProperty('pace')
	})

	it('is added once when two tabs add it at the same moment', () => {
		const { list, state, leftOut } = finished()
		const again = addAgain(leftOut[0] as LeftOut, state, NOW) as Command
		const one = away(list, 'one', NOW, [again])
		const two = away(list, 'two', NOW, [again])
		expect(two.map(({ id }) => id)).toEqual(one.map(({ id }) => id))
		// The second finds it there already.
		expect(away([...list, ...one], 'two', NOW, [again])).toEqual([])
		expect(open(replay([...list, ...one]))).toHaveLength(1)
	})

	it('can be added again later, if it goes again', () => {
		const { list, state, leftOut } = finished()
		const left = leftOut[0] as LeftOut
		const first = [...list, ...away(list, 'one', NOW, [addAgain(left, state, NOW) as Command])]
		const [goal] = open(replay(first)) as [Goal]
		first.push(...away(first, 'two', NOW, [{ type: 'remove', goalId: goal.id }]))
		const second = addAgain(left, replay(first), NOW) as Command
		first.push(...away(first, 'three', NOW, [second]))
		expect(open(replay(first))).toHaveLength(1)
	})
})

describe('what they said about a step goes with it only if they’re told', () => {
	const garage = () => {
		const s = session()
		s.dump('sort the garage')
		const { id } = s.goal('Sort the garage')
		return { both: s.events, id }
	}
	/** Makes it a quick task and a bigger job again, and says why both it and its first step matter. */
	const asJobAgain = (both: NudgeEvent[], id: string) => {
		const events = away(both, 'phone', NOW, [
			{ type: 'edit', goalId: id, patch: {}, title: 'Ring the skip firm' },
		])
		const now = open(replay([...both, ...events]))[0]?.id ?? ''
		events.push(
			...away([...both, ...events], 'phone2', NOW, [
				{ type: 'edit', goalId: now, patch: { relevant: 'We need the space' }, kind: 'job' },
			]),
		)
		const state = replay([...both, ...events])
		const job = open(state)[0]?.id ?? ''
		const step = openSteps(state.goals, job)[0]?.id ?? ''
		const said = away([...both, ...events], 'phone3', NOW, [
			{ type: 'edit', goalId: step, patch: { relevant: WHY } },
		])
		return { events: [...events, ...said], job }
	}

	it('when the two together make it a quick task', () => {
		const { both, id } = garage()
		const { events } = asJobAgain(both, id)
		const asTask = away(both, 'laptop', NOW, [
			{ type: 'edit', goalId: id, patch: {}, kind: 'task' },
		])
		const { state, leftOut } = catchUp(both, events, asTask)
		expect(open(state)).toMatchObject([{ title: 'Ring the skip firm', kind: 'task' }])
		const told = leftOut.filter(({ change }) => change.patch.relevant === WHY)
		expect(told).toMatchObject([{ nowhere: 'removed', goalId: null }])
	})

	it('when using words instead would make it a quick task', () => {
		const { both, id } = garage()
		const { events, job } = asJobAgain(both, id)
		const state = replay([...both, ...events])
		const left: LeftOut = {
			...{ goalId: job, title: 'Ring the skip firm', nowhere: null },
			...{ change: { kind: 'task', patch: {} }, instead: { patch: {} } },
		}
		expect(goesWithAdding(left, state, NOW)).toMatchObject({
			kind: 'task',
			steps: [{ patch: { relevant: WHY } }],
		})
		// Nothing goes with only another name, as they've said what kind of thing it is.
		const named = { ...left, change: { title: 'Ring the council', patch: {} } }
		expect(goesWithAdding(named, state, NOW)).toBeNull()
	})

	it('and the first thing to do is the one in those words, not the step that goes', () => {
		const { both, id } = garage()
		const step = openSteps(replay(both).goals, id)[0]?.id ?? ''
		const named = away(both, 'phone', NOW, [
			{ type: 'edit', goalId: step, patch: {}, title: 'Find the tape measure' },
		])
		const state = replay([...both, ...named])
		const left: LeftOut = {
			...{ goalId: id, title: 'Sort the garage', nowhere: null, instead: { patch: {} } },
			change: { kind: 'task', patch: { specific: 'Open the door' } },
		}
		expect(goesWithAdding(left, state, NOW)?.steps).toMatchObject([
			{ title: 'Find the tape measure' },
		])
		const command = addAgain(left, state, NOW)
		const list = [
			...both,
			...named,
			...away([...both, ...named], 'x', NOW, command ? [command] : []),
		]
		expect(open(replay(list))).toMatchObject([{ smart: { specific: 'Open the door' } }])
		expect(notOnList(left, replay(list))).toEqual([])
	})
})

it('a pace from another device is told when an undo here can’t go in, and it’s a bigger job by then', () => {
	const s = session()
	s.dump('get fit')
	const { id: goalId } = s.goal('Get fit')
	const both = s.events
	const paced = away(both, 'phone', new Date(NOW.getTime() + 60_000), [
		{ type: 'edit', goalId, pace: 'every Tuesday', patch: {} },
		// With its step gone, it isn't as it was, so the undo has to be refused.
		{ type: 'remove', goalId: s.goal('Go once round the block').id },
	])
	const named = away(both, 'laptop', NOW, [
		{ type: 'edit', goalId, title: 'Ring the gym', patch: {} },
	])
	const undone = away([...both, ...named], 'undo', NOW, [
		{ type: 'undo', before: replay(both), did: named },
	])
	const waiting = [...named, ...undone]
	const back = open(replay([...both, ...waiting]))[0]?.id ?? ''
	waiting.push(
		...away([...both, ...waiting], 'again', NOW, [
			{ type: 'edit', goalId: back, title: 'Decorate the hall', kind: 'job', patch: {} },
		]),
	)
	const { state, leftOut } = catchUp(both, paced, waiting)
	expect(JSON.stringify([open(state), leftOut])).toContain('every Tuesday')
	expect(JSON.stringify([open(state), leftOut])).toContain('Decorate the hall')
})

it('a pace typed here after an undo is told when it can’t go in, and it was a bigger job elsewhere, then taken off', () => {
	const s = session()
	s.dump('get fit')
	const { id: goalId } = s.goal('Get fit')
	const both = s.events
	const there = away(both, 'phone', NOW, [
		{ type: 'edit', goalId, title: 'Sort out the garden', patch: {} },
		{ type: 'remove', goalId },
	])
	const named = away(both, 'laptop', NOW, [
		{ type: 'edit', goalId, title: 'Ring the gym', patch: {} },
	])
	const undone = away([...both, ...named], 'undo', NOW, [
		{ type: 'undo', before: replay(both), did: named },
	])
	const waiting = [...named, ...undone]
	const back = open(replay([...both, ...waiting]))[0]?.id ?? ''
	waiting.push(
		...away([...both, ...waiting], 'again', NOW, [
			{ type: 'edit', goalId: back, pace: 'every Tuesday', patch: {} },
		]),
	)
	const { state, leftOut } = catchUp(both, there, waiting)
	expect(JSON.stringify([open(state), leftOut])).toContain('every Tuesday')
})

it('what was said about a step before an undo is told with its name from after it', () => {
	const both = session().events
	const made = away(both, 'laptop', NOW, [
		{ type: 'dump', text: '', drafts: untangle('sort the garage', { now: NOW }) },
	])
	const [job] = open(replay(made))
	const step = openSteps(replay(made).goals, job?.id ?? '')[0]?.id ?? ''
	// The phone has heard of it, and took it off, before any of what follows arrived.
	const gone = away(made, 'phone', NOW, [{ type: 'remove', goalId: job?.id ?? '' }])
	const said = away(made, 'said', NOW, [
		{ type: 'edit', goalId: step, patch: { specific: 'Open the big door' } },
	])
	const all = [...made, ...said]
	const asTask = away(all, 'task', NOW, [
		{ type: 'edit', goalId: job?.id ?? '', kind: 'task', patch: {} },
	])
	const undone = away([...all, ...asTask], 'undo', NOW, [
		{ type: 'undo', before: replay(all), did: asTask },
	])
	const then = replay([...all, ...asTask, ...undone])
	const stepNow = openSteps(then.goals, open(then)[0]?.id ?? '')[0]?.id ?? ''
	const named = away([...all, ...asTask, ...undone], 'named', NOW, [
		{ type: 'edit', goalId: stepNow, title: 'Find the torch', patch: {} },
	])
	const mine = [...all, ...asTask, ...undone, ...named]
	const { leftOut } = catchUp(both, [...made, ...gone], mine)
	expect(JSON.stringify(leftOut)).toContain('Find the torch')
	expect(JSON.stringify(leftOut)).toContain('Open the big door')
})

it.each(['saved first', 'saved last'])(
	'a result stays when its new name was undone elsewhere, and then it was taken off: %s',
	(when) => {
		const s = session()
		s.dump('get fit')
		const { id: goalId } = s.goal('Get fit')
		const named = away(s.events, 'named', NOW, [
			{ type: 'edit', goalId, title: 'Ring the gym', patch: {} },
		])
		const both = [...s.events, ...named]
		const id = open(replay(both))[0]?.id ?? ''
		const undone = away(both, 'undo', NOW, [{ type: 'undo', before: replay(s.events), did: named }])
		const back = open(replay([...both, ...undone]))[0]?.id ?? ''
		const gone = away([...both, ...undone], 'gone', NOW, [{ type: 'remove', goalId: back }])
		const done = away(both, 'done', NOW, [
			{ type: 'edit', goalId: id, title: 'Ring the pool', patch: {} },
			{ type: 'finish', goalId: id, outcome: 'succeeded' },
		])
		const offList = [...undone, ...gone]
		const { state } =
			when === 'saved last' ? catchUp(both, offList, done) : catchUp(both, done, offList)
		const results = listGoals(state, ({ status }) => status === 'succeeded')
		expect(results.map(({ title }) => title)).toEqual(['Ring the pool'])
		expect(open(state)).toEqual([])
	},
)
