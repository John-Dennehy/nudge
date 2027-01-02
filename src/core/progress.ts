import type { Goal, NudgeEvent, NudgeState } from './types'

/**
 * Quiet Progress: gentle counts of the work that doesn't show up as ticked boxes. Worked out
 * from the journal, so they're always right. Misses count too: each one is a lesson.
 */

export interface ProgressCounts {
	/** Ideas pulled out of brain dumps, plus questions answered. */
	untangled: number
	/** Goals and steps done. */
	done: number
	/** Misses, each one feedback for next time. */
	lessons: number
	reflections: number
	/** Wins that pushed past the comfort zone. */
	stretches: number
}

export interface Progress {
	today: ProgressCounts
	allTime: ProgressCounts
}

const zero = (): ProgressCounts => ({
	untangled: 0,
	done: 0,
	lessons: 0,
	reflections: 0,
	stretches: 0,
})

export function quietProgress(
	events: readonly NudgeEvent[],
	state: NudgeState,
	startOfToday: Date,
): Progress {
	const today = zero()
	const allTime = zero()
	const since = startOfToday.getTime()

	// A result put back after two devices crossed (crossed.ts) is the same one, not another.
	const counted = new Set<string>()
	const isNew = (goalId: string, what: string) => {
		const key = `${what} ${goalId}`
		return !counted.has(key) && counted.add(key)
	}

	for (const event of events) {
		const counts = Date.parse(event.at) >= since ? [today, allTime] : [allTime]
		const add = (key: keyof ProgressCounts, amount = 1) => {
			for (const c of counts) c[key] += amount
		}
		// What was undone never happened.
		if ('goalId' in event && state.goals[event.goalId]?.isUndone && event.type !== 'answered')
			continue
		switch (event.type) {
			case 'dumped':
				// Calling something a different kind of thing isn't another thought, and nor is an
				// undo. Steps are Nudge's own.
				if (!event.replaces && !event.undoes)
					add('untangled', event.goals.filter(({ parentId }) => !parentId).length)
				break
			case 'answered':
				if (!event.auto) add('untangled')
				if (event.effect.kind === 'complete' && !state.goals[event.goalId]?.isUndone) add('done')
				break
			case 'finished':
				if (isNew(event.goalId, event.outcome))
					add(event.outcome === 'succeeded' ? 'done' : 'lessons')
				break
			case 'kept':
				if (isNew(event.goalId, event.outcome))
					add(event.outcome === 'succeeded' ? 'done' : 'lessons')
				if (event.reflection && isNew(event.goalId, 'reflection')) add('reflections')
				break
			case 'reflected':
				if (isNew(event.goalId, 'reflection')) add('reflections')
				if (event.reflection.stretched && state.goals[event.goalId]?.status === 'succeeded')
					add('stretches')
				break
		}
	}
	return { today, allTime }
}

/** Time only ran out if its day went by. Before that, they're the one who said it failed. */
export function howItWent({ status, cause, finishedAt, smart }: Goal): string {
	if (status === 'succeeded') return 'Done'
	if (cause === 'never-started') return 'Failed: never started'
	const isLate = finishedAt && smart.dueAt && Date.parse(finishedAt) >= Date.parse(smart.dueAt)
	return isLate ? 'Failed: ran out of time' : 'Failed: you gave it a go'
}
