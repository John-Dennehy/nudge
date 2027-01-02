import { describe, expect, it } from 'vitest'
import { calibrate } from '../calibration'
import { type Command, decide } from '../decide'
import { apply, listGoals, replay } from '../journal'
import type { Goal, GoalKind, NudgeEvent } from '../types'
import { untangle } from '../untangle'
import { replay as replayBefore75 } from './before75/journal'
import { NOW, session } from './helpers'

const DAY = 86_400_000
const at = (days: number) => new Date(NOW.getTime() + days * DAY)

/** What's left once one device's unsaved changes go on top of what another saved first. */
function catchUp(saved: NudgeEvent[], waiting: NudgeEvent[]) {
	const list = [...saved]
	let state = replay(list)
	for (const event of waiting) {
		const result = apply(state, event)
		if (!result.ok) continue
		state = result.state
		list.push(event)
	}
	// A tab still open on the version before this has to be able to show it too.
	replayBefore75(list)
	return { state, list }
}

/** One device's own changes to a list both had. */
function away(both: NudgeEvent[], id: string, now: Date, commands: Command[]) {
	let n = 0
	const list = [...both]
	for (const command of commands) {
		const state = replay(list)
		const newId = () => `${id}${++n}`
		const decision = decide(state, command, { now, newId, calibration: calibrate(state) })
		if (!decision.ok) throw new Error(decision.message)
		list.push(...decision.events)
	}
	return list.slice(both.length)
}

describe('a change of kind on one device', () => {
	const phoneMakesItAJob = (goalId: string): Command => ({
		type: 'edit',
		goalId,
		patch: {},
		kind: 'job',
	})
	const both = () => {
		const s = session()
		s.dump('call the plumber today')
		return { events: s.events, id: s.goal('Call the plumber').id }
	}

	it.each<[string, (id: string) => Command, Goal['status']]>([
		['missed', () => ({ type: 'expire' }), 'failed'],
		['done', (goalId) => ({ type: 'finish', goalId, outcome: 'succeeded' }), 'succeeded'],
	])('keeps the result when the other had it as %s, and the new one too', (_, other, status) => {
		const { events, id } = both()
		const phone = away(events, 'phone', NOW, [phoneMakesItAJob(id)])
		const computer = away(events, 'computer', at(2), [other(id)])
		const { state } = catchUp([...events, ...computer], phone)
		expect(state.goals[id]?.status).toBe(status)
		const open = listGoals(state, (goal) => goal.status === 'split')
		expect(open.map(({ title, kind }) => [title, kind])).toEqual([['Call the plumber', 'job']])
	})

	it('stays removed when the other device removed it', () => {
		const { events, id } = both()
		const phone = away(events, 'phone', NOW, [phoneMakesItAJob(id)])
		const computer = away(events, 'computer', NOW, [{ type: 'remove', goalId: id }])
		const { state } = catchUp([...events, ...computer], phone)
		expect(listGoals(state, (goal) => goal.status !== 'removed')).toEqual([])
	})

	it('leaves one, not two, when both devices changed it', () => {
		const { events, id } = both()
		const phone = away(events, 'phone', NOW, [phoneMakesItAJob(id)])
		const computer = away(events, 'computer', NOW, [phoneMakesItAJob(id)])
		const { state } = catchUp([...events, ...computer], phone)
		expect(listGoals(state, (goal) => goal.status === 'split')).toHaveLength(1)
	})

	it('never removes the old one without the new one', () => {
		const { events, id } = both()
		const removal = away(events, 'phone', NOW, [phoneMakesItAJob(id)]).filter(
			(event) => event.type === 'removed',
		)
		expect(removal).toHaveLength(1)
		expect(catchUp(events, removal).state.goals[id]?.status).toBe('ready')
	})
})

it('keeps a step finished on one device when the other tidied it away', () => {
	const s = session()
	s.dump('get fit')
	const step = s.stepOf('Get fit')
	const goalId = s.goal('Get fit').id
	const phone = away(s.events, 'phone', NOW, [{ type: 'complete', goalId }])
	const computer = away(s.events, 'computer', NOW, [
		{ type: 'finish', goalId: step.id, outcome: 'succeeded' },
	])
	expect(catchUp([...s.events, ...computer], phone).state.goals[step.id]?.status).toBe('succeeded')
})

describe('two devices used at random', () => {
	/** The same "random" numbers every time, so that a failure can be looked into. */
	const numbers = (seed: number) => () => {
		seed = (seed * 1664525 + 1013904223) >>> 0
		return seed / 2 ** 32
	}
	const KINDS: GoalKind[] = ['task', 'job', 'goal']
	const THINGS = ['call the plumber', 'get fit', 'sort the garage', 'buy milk', 'learn Spanish']

	it('never lose a goal that nobody removed', () => {
		for (let run = 1; run <= 400; run++) {
			const random = numbers(run * 104_729)
			const oneOf = <T>(all: T[]) => all[Math.floor(random() * all.length)] as T
			/** Goals this run's people took off the list themselves, along with their steps. */
			const takenOff = new Set<string>()
			let now = NOW
			const use = (both: NudgeEvent[], device: string, times: number) => {
				const own: NudgeEvent[] = []
				for (let i = 0; i < times; i++) {
					now = new Date(now.getTime() + random() * DAY)
					const open = listGoals(replay([...both, ...own]), (goal) =>
						['ready', 'agreed', 'split'].includes(goal.status),
					)
					const goal = open.length ? oneOf(open) : null
					const text = oneOf(THINGS)
					const goalId = goal?.id ?? ''
					const isSplit = goal?.status === 'split'
					const commands: Command[] = [{ type: 'expire' }]
					if (goal) {
						if (!goal.parentId)
							commands.push(
								{ type: 'edit', goalId, patch: {}, kind: oneOf(KINDS) },
								{ type: 'edit', goalId, patch: {}, kind: oneOf(KINDS) },
							)
						commands.push(
							{ type: 'remove', goalId },
							isSplit
								? { type: 'complete', goalId }
								: { type: 'finish', goalId, outcome: oneOf(['succeeded', 'failed']) },
						)
					}
					const command =
						goal && random() < 0.8
							? oneOf(commands)
							: ({ type: 'dump', text, drafts: draftsOf(text) } satisfies Command)
					if (command.type === 'remove') takenOff.add(goalId)
					own.push(...away([...both, ...own], `${device}${i}-`, now, [command]))
				}
				return own
			}
			const both = use([], 'both', 4)
			const phone = use(both, 'phone', 3)
			const computer = use(both, 'computer', 3)
			const { state, list } = catchUp([...both, ...computer], phone)

			const replacement = new Map(
				list.flatMap((e) =>
					e.type === 'removed' && e.replacedBy ? [[e.goalId, e.replacedBy]] : [],
				),
			)
			for (const goal of listGoals(state, (g) => g.status === 'removed' && !g.parentId)) {
				const next = replacement.get(goal.id)
				expect(takenOff.has(goal.id) || (next && state.goals[next]), `run ${run}`).toBeTruthy()
			}
		}
		// A lot of lists, so a busy computer gets as long as it needs.
	}, 60_000)
})

const draftsOf = (text: string) => untangle(text, { now: NOW })
