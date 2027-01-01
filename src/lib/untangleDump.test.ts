import { expect, it, vi } from 'vitest'
import { calibrate } from '@/core/calibration'
import { emptyState } from '@/core/journal'
import { readDump } from '@/core/untangle'
import { untangleDump } from './untangleDump'

const suggested = (title: string) => ({
	title,
	big: false,
	minutes: 10,
	specific: null,
	measurable: null,
	relevant: null,
	when: null,
	starters: [],
})
const suggestGoals = vi.hoisted(() => vi.fn())
vi.mock('@/server/journal', () => ({ suggestGoals }))

it('uses the person’s own words when the AI’s aren’t for a list', async () => {
	suggestGoals.mockResolvedValue({
		suggestions: [suggested('Stop feeling worthless'), suggested('Buy milk')],
	})
	const read = readDump('feel like I am worth something\nbuy milk', { now: new Date() })
	const pieces = await untangleDump(read.pieces, calibrate(emptyState()), true)
	expect(pieces.flatMap(({ drafts }) => drafts).map(({ title }) => title)).toEqual([
		'Feel like I am worth something',
		'Buy milk',
	])
})
