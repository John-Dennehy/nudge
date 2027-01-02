import { act, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { calibrate } from '@/core/calibration'
import { type Command, decide } from '@/core/decide'
import { isOpen, listGoals, replay } from '@/core/journal'
import type { NudgeState } from '@/core/types'
import { untangle } from '@/core/untangle'
import { standInLocks } from './__tests__/standInLocks'
import { startServer } from './__tests__/standInServer'
import { openTab, pass, sharedStorage } from './__tests__/tabs'

/**
 * One tab gives something a name that makes it another kind of thing, which is a new one in place of
 * the old. Meanwhile the old one is changed elsewhere, where nobody has heard of the new name.
 */

const server = vi.hoisted(() => ({ appendEvents: vi.fn(), loadJournal: vi.fn() }))
vi.mock('@/server/journal', () => server)

const MINUTE = 60_000

beforeEach(() => {
	vi.useFakeTimers()
	Object.defineProperty(navigator, 'locks', { value: standInLocks(), configurable: true })
	localStorage.clear()
	vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
	cleanup()
	sessionStorage.clear()
	vi.useRealTimers()
	vi.restoreAllMocks()
})

let changes = 0
/** Another device, which always has the latest list. */
function phone(server: ReturnType<typeof startServer>, command: Command) {
	const state = replay(server.list)
	const decision = decide(state, command, {
		now: new Date(),
		newId: () => `phone${++changes}`,
		calibration: calibrate(state),
	})
	if (decision.ok) server.list = [...server.list, ...decision.events]
}
const mine = (state: NudgeState) => listGoals(state, (goal) => isOpen(goal) && !goal.parentId)
/** The bigger things, in words: their name, and why they matter if that was typed. */
const onList = (list: Parameters<typeof replay>[0]) =>
	listGoals(
		replay(list),
		({ status, isUndone, parentId }) => status !== 'removed' && !isUndone && !parentId,
	).map(({ title, status, smart }) =>
		[title, status === 'succeeded' && 'done', smart.relevant === WHY && WHY]
			.filter(Boolean)
			.join(', '),
	)

const JOB = 'Decorate the hall'
const CALL = 'Ring the decorator'
const DAMP = 'Learn about damp'
const WHY = 'The walls are bare'
const MEANWHILE = {
	'another new name': { type: 'edit', patch: {}, title: DAMP },
	'why it matters': { type: 'edit', patch: { relevant: WHY } },
	'it’s all done': { type: 'complete' },
	'it’s taken off': { type: 'remove' },
} as const
type Meanwhile = keyof typeof MEANWHILE

async function setUp() {
	const server = startServer()
	phone(server, { type: 'dump', text: '', drafts: untangle(JOB, { now: new Date() }) })
	const shared = sharedStorage()
	const [one, two] = [await openTab(shared), await openTab(shared)]
	return { ...shared, server, one, two, goalId: mine(one.now.journal.state)[0]?.id ?? '' }
}

/** What's on the list after it all, and in the box. Both tabs have to agree, with nothing waiting. */
async function crossing(
	where: 'on another device' | 'in another tab',
	{ meanwhile, isUndone }: { meanwhile: Meanwhile; isUndone: boolean },
) {
	const { server, room, one, two, goalId } = await setUp()
	server.isDown = true
	// Two tabs only miss each other's changes while there's no room to store them.
	const isTab = where === 'in another tab'
	if (isTab) room.left = 0
	const { undoing } = one.now
	const rename: Command = { type: 'edit', goalId, patch: {}, title: CALL }
	await act(async () => void undoing.undoably(goalId, () => undoing.dispatch(rename)))
	await pass(100)
	const command = { ...MEANWHILE[meanwhile], goalId }
	if (isTab) await two.run(command)
	else phone(server, command)
	if (isUndone) await act(async () => void one.now.undoing.undo())
	room.left = null
	await pass(2 * MINUTE)
	server.isDown = false
	await pass(5 * MINUTE)
	for (const { now } of [one, two]) {
		expect(now.journal.status).toBe('saved')
		expect(onList(now.journal.eventsNow())).toEqual(onList(server.list))
	}
	expect(two.box()).toBe(one.box())
	return { list: onList(server.list), box: one.box(), undoLost: one.now.undoLost }
}

describe.each(['on another device', 'in another tab'] as const)(
	'a new name that makes it a quick task, and meanwhile %s',
	(where) => {
		const leftOut = (words: string, now: string) => `“${words}”. Now it’s “${now}”`

		it.each<[Meanwhile, string[], string]>([
			['another new name', [CALL], leftOut(DAMP, CALL)],
			['why it matters', [`${CALL}, ${WHY}`], ''],
			['it’s all done', [`${JOB}, done`, CALL], ''],
		])('%s', async (meanwhile, list, inBox) => {
			const { box, ...after } = await crossing(where, { meanwhile, isUndone: false })
			expect(new Set(after.list)).toEqual(new Set(list))
			if (inBox) expect(box).toContain(inBox)
			else expect(box).toBe('')
		})

		it('it’s taken off: the new name is on the list, or in the box', async () => {
			const { list, box } = await crossing(where, { meanwhile: 'it’s taken off', isUndone: false })
			expect([...list, box].join()).toContain(CALL)
		})

		const since = 'has changed on another device or tab since, so'
		it.each<[Meanwhile, string[], string, string | undefined]>([
			[
				'another new name',
				[CALL],
				leftOut(DAMP, CALL),
				`“${DAMP}” ${since} it stays as “${CALL}”.`,
			],
			['why it matters', [`${JOB}, ${WHY}`], '', undefined],
			['it’s all done', [`${JOB}, done`, CALL], '', `“${JOB}” ${since} Nudge left it as it is.`],
			[
				'it’s taken off',
				[],
				`“${JOB}” can go back on your list`,
				`“${JOB}” ${since} it’s still off your list.`,
			],
		])('%s, and then the new name is undone', async (meanwhile, list, inBox, says) => {
			const { box, undoLost, ...after } = await crossing(where, { meanwhile, isUndone: true })
			expect(new Set(after.list)).toEqual(new Set(list))
			if (inBox) expect(box).toContain(inBox)
			else expect(box).toBe('')
			expect(undoLost).toBe(says)
		})
	},
)

it('puts something back under its new name, with what was said about it', async () => {
	const { server, one, two, goalId } = await setUp()
	server.isDown = true
	await one.run({ type: 'edit', goalId, title: CALL, patch: { relevant: WHY } })
	phone(server, { type: 'remove', goalId })
	server.isDown = false
	await pass(5 * MINUTE)
	expect(onList(server.list)).toEqual([])
	await one.press('Add it again')
	await pass(MINUTE)
	expect(onList(server.list)).toEqual([`${CALL}, ${WHY}`])
	expect(mine(replay(server.list))).toMatchObject([{ kind: 'task' }])
	for (const tab of [one, two]) expect(tab.box()).toBe('')
})

it.each([0, 200, 600, 900, 1300, 2000])(
	'with room for %i more characters, a new name is stored whole or not at all',
	async (left) => {
		const { server, room, one, two, goalId } = await setUp()
		server.isDown = true
		room.left = left
		await one.run({ type: 'edit', goalId, patch: {}, title: CALL })
		for (const { now } of [one, two]) {
			const [only, ...others] = mine(now.journal.state)
			expect(others).toEqual([])
			expect([JOB, CALL]).toContain(only?.title)
		}
		expect(mine(one.now.journal.state)).toMatchObject([{ title: CALL }])
		room.left = null
		server.isDown = false
		await pass(5 * MINUTE)
		expect(onList(server.list)).toEqual([CALL])
		for (const tab of [one, two]) expect(tab.box()).toBe('')
	},
)
