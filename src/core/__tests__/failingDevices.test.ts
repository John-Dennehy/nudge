import { describe, expect, it } from 'vitest'
import type { GoOn } from '../afterFailing'
import { isOpen, listGoals } from '../journal'
import type { Goal, NudgeEvent, NudgeState } from '../types'
import { untangle } from '../untangle'
import { check, device, MINUTE, numbers } from './devices'
import { NOW } from './helpers'

/** Two devices that each say what came of the same failures, at random, with slips undone. */

const WAYS: readonly GoOn[] = ['other-way', 'again', 'smaller', 'let-go']
const WHYS = ['too-big', 'too-tired', 'distracted', undefined] as const

const notesIn = (all: unknown) => JSON.stringify(all).match(/typed \d+/g) ?? []
const freshTriesFor = ({ id }: Goal, { goals }: NudgeState) =>
	Object.values(goals).filter((goal) => goal.retryOf === id && goal.status !== 'removed')

describe('saying what came of a failure on two devices', () => {
	it('never loses a note, makes two fresh tries, or counts a result twice', () => {
		let crossed = 0
		let undone = 0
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
					}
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
					who.act({ type: 'finish', goalId, outcome: 'failed' }, goalId)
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
	}, 20_000)
})
