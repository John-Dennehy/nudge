import type { LeftOut } from './crossed'
import type { Change } from './decide'
import { type Field, LABELS } from './goalForm'
import { listGoals, replay } from './journal'
import { KIND_NAMES } from './kinds'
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
	/** What they typed that lost its place when two devices crossed, and isn't in any of the above. */
	notOnTheList: NotOnTheList[]
}

/** Under the names that Nudge shows, as this is only for reading. */
export interface NotOnTheList {
	about: string
	typed: Record<string, string | number>
	firstStep?: Record<string, string | number>
	note?: string
}

export function exportJournal(
	events: readonly NudgeEvent[],
	now: Date,
	firstVersionTasks: unknown[] = [],
	leftOut: readonly LeftOut[] = [],
): JournalExport {
	return {
		app: 'nudge',
		version: 1,
		exportedAt: now.toISOString(),
		goals: readableGoals(events),
		events: [...events],
		firstVersionTasks,
		notOnTheList: leftOut.map(({ title, change, step, note }) => ({
			...{ about: title, typed: readable(change) },
			...(step && { firstStep: readable(step) }),
			...(note && { note }),
		})),
	}
}

function readable({ title, kind, pace, patch }: Change): NotOnTheList['typed'] {
	const labels: Partial<Record<Field, string>> = { ...LABELS.goal, ...LABELS.task }
	const all = Object.entries({ title, pace, ...patch }).flatMap(([part, words]) =>
		words ? [[labels[part as Field] ?? part, words] as const] : [],
	)
	return { ...Object.fromEntries(all), ...(kind && { 'What kind of thing': KIND_NAMES[kind] }) }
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
