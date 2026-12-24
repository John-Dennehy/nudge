import { listGoals, replay } from './journal'
import type { Goal, NudgeEvent } from './types'

export interface JournalExport {
	app: 'nudge'
	version: 1
	exportedAt: string
	/** Every goal as it stands, for reading. Removed goals are only in the events. */
	goals: Goal[]
	/** The whole journal, exactly as saved. Replaying it rebuilds everything. */
	events: NudgeEvent[]
	/** Tasks from the first version of Nudge, as it saved them, finished ones included. */
	firstVersionTasks: unknown[]
}

export function exportJournal(
	events: readonly NudgeEvent[],
	now: Date,
	firstVersionTasks: unknown[] = [],
): JournalExport {
	return {
		app: 'nudge',
		version: 1,
		exportedAt: now.toISOString(),
		goals: readableGoals(events),
		events: [...events],
		firstVersionTasks,
	}
}

/** A copy must never fail: if the journal can't be replayed, the events still go in the file. */
function readableGoals(events: readonly NudgeEvent[]): Goal[] {
	try {
		return listGoals(replay(events), (g) => g.status !== 'removed')
	} catch {
		return []
	}
}

export function exportFileName(now: Date): string {
	const pad = (n: number) => String(n).padStart(2, '0')
	return `nudge-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.json`
}
