import { expect, it } from 'vitest'
import { isOpen, listGoals } from '../journal'
import type { Goal, NudgeEvent } from '../types'
import { untangle } from '../untangle'
import { device, MINUTE, numbers } from './devices'
import { NOW } from './helpers'

/**
 * Two devices give things new names, say why they matter, finish them, take them off and undo it, in
 * any order. Half the names make it another kind of thing. Nothing someone typed may go without a
 * word: it’s on the list, or kept with a result, or they've been told. Unless they saw it as they
 * typed over it or took it off.
 */

const SEEDS = 500
/** Each sounds like another kind of thing, so Nudge makes it one. */
const NAMES = ['Ring', 'Decorate', 'Learn about'] as const
const namesIn = (all: unknown) => JSON.stringify(all).match(/typed \d+/g) ?? []

function history(seed: number) {
	const random = numbers(seed * 104_729)
	const oneOf = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)] as T
	const forNames = numbers(seed * 15_485_863)
	const clock = { now: NOW }
	const server: NudgeEvent[] = []
	const first = device('both', server, clock)
	const text = 'sort the garage\ncall mum'
	first.act({ type: 'dump', text, drafts: untangle(text, { now: NOW }) })
	first.save(99)
	const both = [device('phone', server, clock), device('laptop', server, clock)]
	const typed: string[] = []
	const wentKnowingly = new Set<string>()

	const change = (who: (typeof both)[number]) => {
		const state = who.state()
		const open = listGoals(state, isOpen)
		if (!open.length) return
		const { id: goalId, title } = oneOf(open)
		if (random() < 0.6) {
			const name = `typed ${typed.length + 1}`
			const what = forNames()
			const isKind = what > 0.5
			const sounds = `${NAMES[Math.floor(forNames() * 3)]} ${name}`
			const says =
				what < 0.15 ? { patch: { relevant: name } } : { patch: {}, title: isKind ? sounds : name }
			if (!who.act({ type: 'edit', goalId, ...says }, isKind ? goalId : undefined)) return
			typed.push(name)
			const over = says.title ? title : state.goals[goalId]?.smart.relevant
			for (const before of namesIn(over)) wentKnowingly.add(before)
			// A quick task has no steps, so what was on one goes, in front of whoever renames it.
			const steps = listGoals(state, ({ parentId }) => parentId === goalId)
			for (const before of says.title ? namesIn(steps) : []) wentKnowingly.add(before)
			return
		}
		const how = oneOf(['done', 'failed', 'remove', 'complete', 'task', 'job'] as const)
		const command = {
			done: { type: 'finish', goalId, outcome: 'succeeded' },
			failed: { type: 'finish', goalId, outcome: 'failed' },
			remove: { type: 'remove', goalId },
			complete: { type: 'complete', goalId },
			task: { type: 'edit', goalId, kind: 'task', patch: {} },
			job: { type: 'edit', goalId, kind: 'job', patch: {} },
		} as const
		// Making it a bigger job isn't a slip, so there's no undo for it.
		if (!who.act(command[how], how === 'job' ? undefined : goalId)) return
		if (!['remove', 'complete', 'task'].includes(how)) return
		const withIt = listGoals(
			state,
			({ id, parentId }) => parentId === goalId || (id === goalId && how === 'remove'),
		)
		for (const name of namesIn(withIt)) wentKnowingly.add(name)
	}

	for (let i = 0; i < 10; i++) {
		const who = oneOf(both)
		if (random() < 0.3) {
			who.save(99)
			continue
		}
		clock.now = new Date(clock.now.getTime() + MINUTE)
		if (random() < 0.12 && who.slip()) {
			const did = who.slip()?.did
			// An undone name goes, as asked.
			if (who.undo()) for (const name of namesIn(did)) wentKnowingly.add(name)
			continue
		}
		const failed = listGoals(who.state(), (goal) => goal.status === 'failed' && !goal.reflection)
		if (failed.length && random() < 0.3) {
			const { id } = oneOf(failed) as Goal
			const goOn = oneOf(['again', 'smaller', 'now'] as const)
			who.act({ type: 'reflect', goalId: id, reflection: {}, goOn }, id)
			continue
		}
		change(who)
	}
	for (let i = 0; i < 20 && !both.every((who) => who.isSaved()); i++)
		for (const who of both) who.save(99)

	const state = both[0]?.state() ?? { goals: {} }
	const kept = Object.values(state.goals).filter(
		({ status, finishedAt }) => status !== 'removed' || finishedAt !== null,
	)
	const found = new Set(namesIn([kept, both.map(({ told }) => told)]))
	return typed.filter((name) => !found.has(name) && !wentKnowingly.has(name))
}

it('nothing typed is lost, however two devices change the same things', { timeout: 60_000 }, () => {
	const lost = Array.from({ length: SEEDS }, (_, i) => i + 1).flatMap((seed) =>
		history(seed).map((name) => `history ${seed}: ${name}`),
	)
	expect(lost).toEqual([])
})
