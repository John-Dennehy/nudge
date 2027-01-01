import { describe, expect, it } from 'vitest'
import { calibrate } from '../calibration'
import { mendCrossing } from '../crossed'
import { type Command, type DecideContext, decide } from '../decide'
import { apply, isOpen, listGoals, replay } from '../journal'
import type { Goal, NudgeEvent, NudgeState } from '../types'
import { untangle } from '../untangle'
import { replay as replayBefore75 } from './before75/journal'
import { NOW } from './helpers'

/**
 * Two devices with one list, each offline for a while, doing things at random and undoing slips.
 * They save in any order, and a save can stop halfway. It all works as in lib/useJournal.ts.
 */

const MINUTE = 60_000

/** The same "random" numbers every time, so that a failure can be looked into. */
const numbers = (seed: number) => () => {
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
}

function device(name: string, server: NudgeEvent[], clock: { now: Date }) {
	let n = 0
	let saved = [...server]
	let waiting: NudgeEvent[] = []
	let slip: Slip | null = null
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
			const did = run(command)
			if (did?.length) slip = goalId ? { goalId, did } : null
			return did
		},
		slip: () => slip,
		/** Null if it's refused there and then. */
		undo() {
			if (!slip) return null
			const { did } = slip
			slip = null
			const all = [...saved, ...waiting]
			const ids = new Set(did.map(({ id }) => id))
			if (all.filter(({ id }) => ids.has(id)).length < ids.size) return null
			const before = replay(
				all.slice(
					0,
					all.findIndex(({ id }) => ids.has(id)),
				),
			)
			return run({ type: 'undo', before, did })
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
			}
			server.push(...waiting.splice(0, most))
			saved = [...server]
			check(server)
		},
	}
}

/** What has to be true of a list at any time, even with a save that stopped halfway. */
function check(server: NudgeEvent[]) {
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

const SLIPS = ['Done', 'Failed', 'All done', 'Remove', 'A quick task'] as const
type SlipName = (typeof SLIPS)[number]
const commandFor = (slip: SlipName, goalId: string): Command =>
	({
		Done: { type: 'finish', goalId, outcome: 'succeeded' },
		Failed: { type: 'finish', goalId, outcome: 'failed' },
		'All done': { type: 'complete', goalId },
		Remove: { type: 'remove', goalId },
		'A quick task': { type: 'edit', goalId, patch: {}, kind: 'task' },
	})[slip] as Command

describe('a slip undone while another device is in use', () => {
	it.each(SLIPS)('“%s” goes in whole or not at all, and no result is lost', (slip) => {
		let undone = 0
		let refused = 0
		for (let seed = 1; seed <= 200; seed++) {
			const random = numbers(seed * 104_729)
			const oneOf = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)] as T
			const clock = { now: NOW }
			const tick = () => {
				clock.now = new Date(clock.now.getTime() + MINUTE)
			}
			const server: NudgeEvent[] = []
			const first = device('both', server, clock)
			const text = 'sort the garage\nget fit\ncall mum\nbuy milk'
			first.act({ type: 'dump', text, drafts: untangle(text, { now: NOW }) })
			first.save(99)

			const phone = device('phone', server, clock)
			const laptop = device('laptop', server, clock)
			const done: { who: typeof phone; goalId: string }[] = []
			const takenOff = new Set<string>()

			const anything = (who: typeof phone, isSlip: boolean) => {
				tick()
				const state = who.state()
				const isBigger = (goal: Goal) => goal.status === 'split'
				const open = listGoals(state, isOpen).filter((goal) => {
					if (isSlip && (slip === 'All done' || slip === 'A quick task')) return isBigger(goal)
					return !isSlip || slip === 'Remove' || !isBigger(goal)
				})
				if (!open.length) return
				const goal = oneOf(open) as Goal
				const goalId = goal.id
				const name = isSlip ? slip : oneOf(SLIPS)
				if (isSlip || random() < 0.5) {
					if (!who.act(commandFor(name, goalId), goalId)) return
					if (name === 'Remove' || name === 'A quick task' || name === 'All done')
						takenOff.add(goalId)
					if (name === 'Done') done.push({ who, goalId })
					return
				}
				const finished = listGoals(
					state,
					({ status, isClosed }) => status === 'succeeded' && !isClosed,
				)
				who.act(
					oneOf<Command>([
						{ type: 'agree', goalId },
						{ type: 'agree', goalId },
						{ type: 'putBack', goalId },
						{ type: 'edit', goalId, patch: { relevant: `Because ${seed}` } },
						...finished.map(
							({ id }) =>
								({
									type: 'reflect',
									goalId: id,
									reflection: { note: 'Fine' },
									retry: false,
								}) as const,
						),
					]),
				)
			}
			const saves = () => {
				for (const who of random() < 0.5 ? [phone, laptop] : [laptop, phone])
					if (random() < 0.5) who.save(oneOf([1, 2, 3, 99]))
			}

			for (let i = Math.floor(random() * 3); i > 0; i--) anything(oneOf([phone, laptop]), false)
			saves()
			anything(phone, true)
			const wasSlip = phone.slip()
			saves()
			for (let i = Math.floor(random() * 3); i > 0; i--) anything(laptop, false)
			saves()
			tick()
			const undo = phone.undo()
			saves()
			for (let i = 0; i < 20 && !(phone.isSaved() && laptop.isSaved()); i++)
				for (const who of [phone, laptop]) who.save(oneOf([1, 2, 99]))

			expect(phone.isSaved() && laptop.isSaved(), `seed ${seed} settles`).toBe(true)
			expect(phone.state()).toEqual(laptop.state())
			const { now, old } = check(server)
			expect(now.agreedId, `seed ${seed}, in an older tab`).toBe(old.agreedId)
			const copy = undo?.[0]?.type === 'dumped' ? undo[0].goals[0]?.id : undefined
			if (copy && now.goals[copy]) undone++
			else if (undo) refused++

			const isSlipUndone = copy !== undefined && now.goals[copy] !== undefined
			if (isSlipUndone && wasSlip) takenOff.delete(wasSlip.goalId)
			for (const { who, goalId } of done) {
				// That one was taken back. If both devices had marked it done, it was only done once.
				if (undo && wasSlip?.goalId === goalId && (isSlipUndone || who === phone)) continue
				const chain: Goal[] = []
				for (let each = now.goals[goalId]; each; each = now.goals[each.replacedBy ?? ''])
					chain.push(each)
				const isTakenOff = chain.some(
					({ id, parentId }) => takenOff.has(id) || (parentId && takenOff.has(parentId)),
				)
				if (isTakenOff) continue
				expect(
					chain.map((each) => each.status),
					`seed ${seed}: ${now.goals[goalId]?.title}`,
				).toContain('succeeded')
			}
		}
		// Both ways of going are in here, or it would show nothing.
		expect(undone).toBeGreaterThan(20)
		expect(refused).toBeGreaterThan(3)
	})
})
