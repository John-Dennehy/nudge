import { calibrate } from '../calibration'
import { type Command, type DecideContext, decide } from '../decide'
import { emptyState, isOpen, isToDo, openSteps, replay } from '../journal'
import type { Goal, NudgeEvent, NudgeState } from '../types'
import { untangle } from '../untangle'
import { replay as replayBefore75 } from './before75/journal'

/** Wednesday 5 November 2025, 10am local time. */
export const NOW = new Date(2025, 10, 5, 10, 0, 0)

export function context(now = NOW, state: NudgeState = emptyState()): DecideContext {
	let n = 0
	return { now, newId: () => `id${++n}`, calibration: calibrate(state) }
}

/** A tiny journal driver for tests: run commands, keep the events, read the state. */
export function session(start = NOW, saved: NudgeEvent[] = []) {
	const events = [...saved]
	let now = start
	let n = 0
	const newId = () => `${saved.length ? 'later' : 'e'}${++n}`
	const state = () => replay(events)
	return {
		events,
		state,
		setNow(next: Date) {
			now = next
		},
		run(command: Command) {
			const s = state()
			const result = decide(s, command, { now, newId, calibration: calibrate(s) })
			if (!result.ok) throw new Error(result.message)
			events.push(...result.events)
			// A tab still open on the version before ADR 10 loads this list too. If anything in it
			// didn't fit, it would show an empty one.
			replayBefore75(events)
			return result.events
		},
		/** Takes back what was just done, from the changes it made. */
		undo(did: NudgeEvent[]) {
			const first = events.findIndex(({ id }) => id === did[0]?.id)
			return this.run({ type: 'undo', before: replay(events.slice(0, first)), did })
		},
		dump(text: string) {
			return this.run({ type: 'dump', text, drafts: untangle(text, { now }) })
		},
		goal(title: string) {
			const goal = Object.values(state().goals).find((g) => g.title === title)
			if (!goal) throw new Error(`No goal called ${title}`)
			return goal
		},
		/** The same, when others by that name have gone. */
		goalNow(title: string) {
			const goal = Object.values(state().goals).find((g) => g.title === title && isOpen(g))
			if (!goal) throw new Error(`No open goal called ${title}`)
			return goal
		},
		/** The step something bigger is waiting on. */
		stepOf(title: string) {
			const step = openSteps(state().goals, this.goal(title).id)[0]
			if (!step) throw new Error(`No step for ${title}`)
			return step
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

/** Types something in, starts the first thing there is to do, and says it failed. */
export function failed(text: string) {
	const s = session()
	s.dump(text)
	const { id } = Object.values(s.state().goals).find(isToDo) as Goal
	s.run({ type: 'agree', goalId: id })
	s.run({ type: 'finish', goalId: id, outcome: 'failed' })
	return { s, goal: s.state().goals[id] as Goal }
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

/** Something bigger with one step, as Nudge saved it before ADR 10. */
export function olderBigger(title: string, stepTitle: string, dueAt: string | null = null) {
	const due = dueAt ?? new Date(NOW.getTime() + 2 * 86_400_000).toISOString()
	const common = { measurable: 'The first bit is done', relevant: 'It matters to me', dueAt: due }
	return {
		id: `old ${title}`,
		at: NOW.toISOString(),
		type: 'dumped',
		text: title,
		goals: [
			{
				id: `big ${title}`,
				title,
				parentId: null,
				smart: { ...common, specific: title, minutes: 60 },
				card: null,
			},
			{
				id: `step ${title}`,
				title: stepTitle,
				parentId: `big ${title}`,
				smart: { ...common, specific: stepTitle, minutes: 2 },
				card: null,
			},
		],
	} satisfies NudgeEvent
}
