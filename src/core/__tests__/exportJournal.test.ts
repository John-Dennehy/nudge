import { describe, expect, it } from 'vitest'
import { exportFileName, exportJournal } from '../exportJournal'
import { replay } from '../journal'
import type { NudgeEvent } from '../types'
import { session } from './helpers'

const NOW = new Date(2025, 10, 5, 10)

describe('exportJournal', () => {
	it('holds the whole journal, so everything can be rebuilt from the file', () => {
		const s = session()
		s.dump('call mum today\ntext Jo today')
		const file = JSON.parse(JSON.stringify(exportJournal(s.events, NOW)))
		expect(file).toMatchObject({ app: 'nudge', version: 1, exportedAt: NOW.toISOString() })
		expect(file.events).toEqual(s.events)
		expect(replay(file.events)).toEqual(replay(s.events))
		expect(file.goals.map((g: { title: string }) => g.title)).toEqual(['Call mum', 'Text Jo'])
	})

	it('still gives the events when they no longer fit together', () => {
		const odd = { id: 'x', at: NOW.toISOString(), type: 'agreed', goalId: 'nope' } as NudgeEvent
		expect(exportJournal([odd], NOW)).toMatchObject({ goals: [], events: [odd] })
	})

	it('holds the first version’s tasks as they were', () => {
		const old = [{ title: 'Post the parcel', state: 'Done' }]
		expect(exportJournal([], NOW, old).firstVersionTasks).toEqual(old)
	})

	it('names the file by day', () => {
		expect(exportFileName(NOW)).toBe('nudge-2025-11-05.json')
	})
})
