import { expect } from 'vitest'
import { calibrate } from '../calibration'
import { type LeftOut, mendCrossing, refusedAtOnce } from '../crossed'
import { type Command, type DecideContext, decide } from '../decide'
import { apply, isOpen, openSteps, replay } from '../journal'
import type { Goal, NudgeEvent, NudgeState } from '../types'
import { replay as replayBefore75 } from './before75/journal'

/** Two devices with one list, saving in any order. It all works as in lib/useJournal.ts. */

export const MINUTE = 60_000

/** The same "random" numbers every time, so that a failure can be looked into. */
export const numbers = (seed: number) => () => {
	seed = (seed * 1664525 + 1013904223) >>> 0
	return seed / 2 ** 32
}

function fitting(saved: NudgeEvent[], waiting: NudgeEvent[]) {
	let state = replay(saved)
	const events = waiting.filter((event) => {
		const result = apply(state, event)
		if (result.ok) state = result.state
		return result.ok
	})
	return { state, events }
}

interface Slip {
	goalId: string
	did: NudgeEvent[]
	before: NudgeState
}

export function device(name: string, server: NudgeEvent[], clock: { now: Date }) {
	let n = 0
	let saved = [...server]
	let waiting: NudgeEvent[] = []
	let slip: Slip | null = null
	/** What it has been told that it can add again. */
	const told: LeftOut[] = []
	const state = () => replay([...saved, ...waiting])
	const ctx = (state: NudgeState): DecideContext => ({
		now: clock.now,
		newId: () => `${name}${++n}`,
		calibration: calibrate(state),
	})
	const run = (command: Command) => {
		const decision = decide(state(), command, ctx(state()))
		if (!decision.ok) return null
		waiting.push(...decision.events)
		return decision.events
	}
	return {
		state,
		isSaved: () => !waiting.length && saved.length === server.length,
		act(command: Command, goalId?: string) {
			const before = state()
			const did = run(command)
			// What's said about something that failed is part of that slip, as in lib/useUndo.ts.
			const isAnswer = command.type === 'reflect' && slip?.goalId === goalId
			if (did?.length && isAnswer && slip) slip = { ...slip, did: [...slip.did, ...did] }
			else if (did?.length) slip = goalId ? { goalId, did, before } : null
			return did
		},
		slip: () => slip,
		told,
		/** Null if it's refused there and then. */
		undo() {
			if (!slip) return null
			const { did, goalId, before: then } = slip
			slip = null
			const all = [...saved, ...waiting]
			const ids = new Set(did.map(({ id }) => id))
			const refuse = () => {
				const steps = openSteps(then.goals, goalId).map(({ id }) => id)
				told.push(...refusedAtOnce(goalId, steps, state(), then.goals))
				return null
			}
			if (all.filter(({ id }) => ids.has(id)).length < ids.size) return refuse()
			const before = replay(
				all.slice(
					0,
					all.findIndex(({ id }) => ids.has(id)),
				),
			)
			return run({ type: 'undo', before, did }) ?? refuse()
		},
		/** Catches up, then saves the next few. */
		save(most: number) {
			if (saved.length < server.length) {
				const before = replay(saved)
				const mine = state()
				saved = [...server]
				const ids = new Set(server.map(({ id }) => id))
				const { state: after, events } = fitting(
					saved,
					waiting.filter(({ id }) => !ids.has(id)),
				)
				const mended = mendCrossing({ before, mine, theirs: replay(saved), after }, ctx(after))
				waiting = [...events, ...mended.events]
				told.push(...mended.leftOut)
			}
			server.push(...waiting.splice(0, most))
			saved = [...server]
			check(server)
		},
	}
}

/** What has to be true of a list at any time, even with a save that stopped halfway. */
export function check(server: NudgeEvent[]) {
	const now = replay(server)
	const old = replayBefore75(server)
	const all = Object.values(now.goals)
	for (const event of server) {
		if (event.type !== 'dumped' || !event.undoes) continue
		for (const { was, now: copy } of event.undoes.back) {
			expect(now.goals[was]).toMatchObject({ isUndone: true, status: 'removed', replacedBy: copy })
			expect(now.goals[copy]).toBeDefined()
		}
	}
	for (const goal of all.filter(isOpen)) {
		const bigger = goal.parentId ? now.goals[goal.parentId] : null
		expect(bigger?.status ?? 'split', `what ${goal.title} is for`).toBe('split')
		expect(
			all.filter((was) => was.replacedBy === goal.id && isOpen(was)),
			'both the old one and its copy',
		).toEqual([])
		expect(
			old.goals[goal.id] && isOpen(old.goals[goal.id] as Goal),
			`${goal.title} in an older tab`,
		).toBe(true)
	}
	return { now, old }
}
