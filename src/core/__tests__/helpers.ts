import { calibrate } from '../calibration'
import { type Command, type DecideContext, decide } from '../decide'
import { emptyState, replay } from '../journal'
import type { NudgeEvent, NudgeState } from '../types'
import { untangle } from '../untangle'

/** Wednesday 5 November 2025, 10am local time. */
export const NOW = new Date(2025, 10, 5, 10, 0, 0)

export function context(now = NOW, state: NudgeState = emptyState()): DecideContext {
	let n = 0
	return { now, newId: () => `id${++n}`, calibration: calibrate(state) }
}

/** A tiny journal driver for tests: run commands, keep the events, read the state. */
export function session(start = NOW) {
	const events: NudgeEvent[] = []
	let now = start
	let n = 0
	const state = () => replay(events)
	return {
		events,
		state,
		setNow(next: Date) {
			now = next
		},
		run(command: Command) {
			const s = state()
			const result = decide(s, command, { now, newId: () => `e${++n}`, calibration: calibrate(s) })
			if (!result.ok) throw new Error(result.message)
			events.push(...result.events)
			return result.events
		},
		dump(text: string) {
			return this.run({ type: 'dump', dumps: [{ text, drafts: untangle(text, { now }) }] })
		},
		goal(title: string) {
			const goal = Object.values(state().goals).find((g) => g.title === title)
			if (!goal) throw new Error(`No goal called ${title}`)
			return goal
		},
		/** Answers the goal's current card with the option whose label matches. */
		choose(title: string, label: string | RegExp) {
			const goal = this.goal(title)
			const option = goal.card?.options.find((o) =>
				typeof label === 'string' ? o.label === label : label.test(o.label),
			)
			if (!option) throw new Error(`No option ${label} on ${goal.card?.question}`)
			return this.run({ type: 'answer', goalId: goal.id, optionId: option.id })
		},
	}
}

/** A goal from before ADR 9, still waiting on a question about why it matters. */
export function olderGoal(): NudgeEvent {
	return {
		id: 'old',
		at: NOW.toISOString(),
		type: 'dumped',
		text: 'call the dentist',
		goals: [
			{
				id: 'g1',
				title: 'Call the dentist',
				parentId: null,
				smart: {
					specific: 'Call the dentist',
					measurable: "I've called",
					minutes: 10,
					relevant: null,
					dueAt: new Date(NOW.getTime() + 86_400_000).toISOString(),
				},
				card: {
					id: 'c1',
					about: 'relevant',
					question: 'Why does this matter?',
					options: [
						{
							id: 'o1',
							label: 'My health matters',
							effect: { kind: 'set', patch: { relevant: 'My health matters' } },
						},
					],
				},
			},
		],
	} as NudgeEvent
}
