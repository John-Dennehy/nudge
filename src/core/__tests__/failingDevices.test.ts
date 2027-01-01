import { describe, expect, it } from 'vitest'
import type { GoOn } from '../afterFailing'
import type { Command } from '../decide'
import { isOpen, listGoals } from '../journal'
import type { Goal, NudgeEvent, NudgeState } from '../types'
import { whyNotUndone } from '../undo'
import { untangle } from '../untangle'
import { check, device, MINUTE, numbers } from './devices'
import { NOW } from './helpers'

/** Two devices that each say what came of the same failures, at random, with slips undone. */

const WAYS: readonly GoOn[] = ['other-way', 'again', 'now', 'smaller', 'let-go']
const WHYS = ['too-big', 'too-tired', 'distracted', undefined] as const

const notesIn = (all: unknown) => JSON.stringify(all).match(/typed \d+/g) ?? []
const freshTriesFor = ({ id }: Goal, { goals }: NudgeState) =>
	Object.values(goals).filter((goal) => goal.retryOf === id && goal.status !== 'removed')

describe('saying what came of a failure on two devices', () => {
	it('never loses a note, makes two fresh tries, or counts a result twice', () => {
		let crossed = 0
		let undone = 0
		let refused = 0
		for (let seed = 1; seed <= 200; seed++) {
			const random = numbers(seed * 104_729)
			const oneOf = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)] as T
			const clock = { now: NOW }
			const server: NudgeEvent[] = []
			const first = device('both', server, clock)
			const text = 'ring the garage\ntidy the desk\nsort the garage\nget fit'
			first.act({ type: 'dump', text, drafts: untangle(text, { now: NOW }) })
			first.save(99)
			const phone = device('phone', server, clock)
			const laptop = device('laptop', server, clock)
			const answers: Record<string, Set<string>> = {}
			const typed: string[] = []
			/** Taken back on purpose, along with what was said. */
			const takenBack = new Set<string>()

			for (let i = 0; i < 10; i++) {
				clock.now = new Date(clock.now.getTime() + MINUTE)
				const name = random() < 0.5 ? 'phone' : 'laptop'
				const who = name === 'phone' ? phone : laptop
				const state = who.state()
				const toAnswer = listGoals(state, (goal) => goal.status === 'failed' && !goal.reflection)
				const open = listGoals(state, (goal) => isOpen(goal) && goal.status !== 'split')
				const roll = random()
				if (roll < 0.15) {
					const slip = who.slip()
					const undo = who.undo()
					if (slip && undo) {
						undone++
						for (const each of notesIn(slip.did)) takenBack.add(each)
					} else if (slip) refused++
				} else if (toAnswer.length && roll < 0.65) {
					const goalId = oneOf(toAnswer).id
					const note = `typed ${i}${seed}`
					const hasNote = random() < 0.6
					const why = oneOf(WHYS)
					const did = who.act(
						{
							type: 'reflect',
							goalId,
							reflection: { ...(why ? { why } : {}), ...(hasNote ? { note } : {}) },
							goOn: oneOf(WAYS),
						},
						goalId,
					)
					if (!did?.length) continue
					if (hasNote) typed.push(note)
					answers[goalId] = new Set([...(answers[goalId] ?? []), name])
				} else if (open.length) {
					const goalId = oneOf(open).id
					const next = random()
					if (next < 0.6) who.act({ type: 'finish', goalId, outcome: 'failed' }, goalId)
					else if (next < 0.75) who.act({ type: 'finish', goalId, outcome: 'succeeded' }, goalId)
					else if (next < 0.85) who.act({ type: 'agree', goalId })
					else if (next < 0.95)
						who.act({ type: 'edit', goalId, title: `Other name ${i}`, patch: {} })
					else who.act({ type: 'remove', goalId }, goalId)
				}
				if (random() < 0.3) who.save(oneOf([1, 2, 99]))
			}
			for (let i = 0; i < 20 && !(phone.isSaved() && laptop.isSaved()); i++)
				for (const who of [phone, laptop]) who.save(oneOf([1, 2, 99]))

			expect(phone.isSaved() && laptop.isSaved(), `seed ${seed} settles`).toBe(true)
			expect(phone.state(), `seed ${seed}`).toEqual(laptop.state())
			const { now } = check(server)
			crossed += Object.values(answers).filter(({ size }) => size > 1).length

			const all = Object.values(now.goals)
			for (const goal of all) {
				const fresh = freshTriesFor(goal, now)
				expect(fresh.length, `seed ${seed}: fresh tries for ${goal.title}`).toBeLessThanOrEqual(1)
				if (goal.isUndone) expect(goal.status, `seed ${seed}`).toBe('removed')
				// An undo never goes round the back of a fresh try that somebody has since touched.
				const isBack = goal.isUndone && goal.replacedBy
				const touched = all.filter(
					({ retryOf, isUndone, status }) =>
						isBack && retryOf === goal.id && !isUndone && status !== 'removed',
				)
				expect(touched, `seed ${seed}: “${goal.title}” is back beside its fresh try`).toEqual([])
			}
			const inReach = new Set(
				notesIn([
					all.filter(({ isUndone }) => !isUndone).map(({ reflection }) => reflection),
					phone.told,
					laptop.told,
				]),
			)
			const lost = typed.filter((each) => !inReach.has(each) && !takenBack.has(each))
			expect(lost, `seed ${seed}`).toEqual([])
		}
		// Otherwise this proves nothing.
		expect(crossed).toBeGreaterThan(10)
		expect(undone).toBeGreaterThan(10)
		expect(refused).toBeGreaterThan(0)
	}, 20_000)

	it.each([
		['done', { type: 'finish', outcome: 'succeeded' }, 'was marked done'],
		['failed', { type: 'finish', outcome: 'failed' }, 'was marked as failed'],
		['started', { type: 'agree' }, 'was started'],
		['renamed', { type: 'edit', title: 'Email the garage', patch: {} }, 'was changed'],
		['taken off', { type: 'remove' }, 'came off your list'],
	] as const)(
		'refuses an undo once the new try was %s elsewhere, there and then or made offline',
		(_, change, words) => {
			for (const isOffline of [false, true]) {
				const clock = { now: NOW }
				const server: NudgeEvent[] = []
				const phone = device('phone', server, clock)
				phone.act({ type: 'dump', text: '', drafts: untangle('ring the garage', { now: NOW }) })
				const { id } = Object.values(phone.state().goals)[0] as Goal
				phone.act({ type: 'agree', goalId: id })
				phone.act({ type: 'finish', goalId: id, outcome: 'failed' }, id)
				const reflection = { note: 'typed 1' }
				phone.act({ type: 'reflect', goalId: id, reflection, goOn: 'other-way' }, id)
				phone.save(99)
				const laptop = device('laptop', server, clock)
				const retry = Object.values(laptop.state().goals).find((goal) => goal.retryOf === id)
				clock.now = new Date(clock.now.getTime() + MINUTE)
				laptop.act({ ...change, goalId: (retry as Goal).id } as Command)
				if (isOffline) expect(phone.undo()).not.toBeNull()
				laptop.save(99)
				phone.save(99)
				if (!isOffline) expect(phone.undo()).toBeNull()
				phone.save(99)

				const now = phone.state()
				expect(now.goals[id]).toMatchObject({ status: 'failed', isUndone: false, reflection })
				expect(Object.values(now.goals)).toHaveLength(2)
				expect(whyNotUndone(now.goals[id] as Goal, now)).toMatch(
					new RegExp(
						`${words} on another device or tab\\. So Nudge left “Ring the garage” as it is`,
					),
				)
			}
		},
	)
})

describe('a day they pick while another device is offline', () => {
	it('is never moved by a guess from before, whatever order things arrive in', () => {
		let gone = 0
		for (let seed = 1; seed <= 200; seed++) {
			const random = numbers(seed * 7919)
			const clock = { now: NOW }
			const server: NudgeEvent[] = []
			const first = device('both', server, clock)
			first.act({ type: 'dump', text: '', drafts: untangle('move the blue folder', { now: NOW }) })
			first.save(99)
			const { id } = Object.values(first.state().goals)[0] as Goal
			const both = [device('phone', server, clock), device('laptop', server, clock)]
			/** Every day anyone picked. */
			const picked = new Set<string>()
			for (let i = 0; i < 8; i++) {
				clock.now = new Date(clock.now.getTime() + random() * 3 * 1440 * MINUTE)
				const who = both[random() < 0.5 ? 0 : 1] as (typeof both)[number]
				if (random() < 0.3) {
					const dueAt = new Date(clock.now.getTime() + (1 + random() * 3) * 1440 * MINUTE)
					const did = who.act({ type: 'edit', goalId: id, patch: { dueAt: dueAt.toISOString() } })
					if (did) picked.add(dueAt.toISOString())
				} else who.act({ type: 'expire' })
				if (random() < 0.4) who.save(99)
			}
			for (const who of [...both, ...both]) who.save(99)
			const { now } = check(server)
			const goal = now.goals[id] as Goal
			if (!picked.size) continue
			gone++
			expect(picked, `seed ${seed}`).toContain(goal.smart.dueAt)
		}
		expect(gone).toBeGreaterThan(50)
	}, 20_000)
})
