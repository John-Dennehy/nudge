import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LeftOutBox } from '@/components/LeftOutBox'
import { calibrate } from '@/core/calibration'
import { type Command, decide } from '@/core/decide'
import { isOpen, listGoals, replay } from '@/core/journal'
import type { NudgeState } from '@/core/types'
import { untangle } from '@/core/untangle'
import { standInLocks } from './__tests__/standInLocks'
import { startServer } from './__tests__/standInServer'
import { keepLeftOut } from './browserCopy'
import { forgetAll } from './keptHere'
import type { useAside } from './useAside'
import { useChangingGoals } from './useChangingGoals'
import { useJournal } from './useJournal'

/**
 * Two devices change the same things, and what lost its place is added back with the real box and
 * hooks. Nothing anyone typed is lost or written over unseen.
 */

vi.mock('@/server/journal', () => ({ appendEvents: vi.fn(), loadJournal: vi.fn() }))

const MINUTE = 60_000
const aside = { isSetAside: () => false } as unknown as ReturnType<typeof useAside>

beforeEach(() => {
	vi.useFakeTimers()
	Object.defineProperty(navigator, 'locks', { value: standInLocks(), configurable: true })
	localStorage.clear()
	vi.resetAllMocks()
	vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
	cleanup()
	forgetAll()
	keepLeftOut([])
	vi.useRealTimers()
	vi.restoreAllMocks()
})

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

interface Now {
	journal: ReturnType<typeof useJournal>
	changing: ReturnType<typeof useChangingGoals>
}
/** The box as the real page has it. `now` is given what the hooks say. */
function Page({ now }: { now: Now }) {
	const journal = useJournal()
	const changing = useChangingGoals({ journal, aside, announce: () => {} })
	Object.assign(now, { journal, changing })
	return (
		<LeftOutBox
			state={journal.state}
			leftOut={changing.stillOut}
			now={new Date()}
			onAddAgain={changing.addLeftOut}
			onLeave={journal.putAway}
		/>
	)
}

async function openTab() {
	const now = {} as Now
	const { unmount: close } = render(<Page now={now} />)
	await pass(50)
	const run = async (command: Command) => {
		await act(async () => void now.journal.dispatch(command))
		await pass(50)
	}
	return { now, close, run }
}

const mine = (state: NudgeState) => listGoals(state, (goal) => isOpen(goal) && !goal.parentId)
const box = () => document.body.textContent ?? ''
const press = async (name: string) => {
	await act(async () => screen.getByRole('button', { name }).click())
	await pass(50)
}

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
const dump = (text: string): Command => ({
	type: 'dump',
	text,
	drafts: untangle(text, { now: new Date() }),
})
const edit = (goalId: string, patch: Record<string, string>): Command => ({
	type: 'edit',
	goalId,
	patch,
})

/** Storage that's full for as long as `isFull` is set. */
function storage() {
	const now = { isFull: false }
	const keep = Storage.prototype.setItem
	vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
		if (now.isFull) throw new DOMException('No', 'QuotaExceededError')
		keep.call(this, key, value)
	})
	return now
}

const SECOND = 'There’s already one called that on your list. Adding it again makes a second one.'

/** A tab with the plumber on its list, as the server has it, and the plumber's id. */
async function withPlumber(text = 'call the plumber') {
	const server = startServer()
	phone(server, dump(text))
	const tab = await openTab()
	return { server, tab, goalId: mine(tab.now.journal.state)[0]?.id ?? '' }
}

it('adding back never writes over one with the same name that they’ve added since, and says it’s a second one', async () => {
	const { server, tab, goalId } = await withPlumber()
	phone(server, { type: 'remove', goalId })
	await tab.run(edit(goalId, { measurable: 'The tap is dry' }))
	expect(box()).not.toContain(SECOND)
	await tab.run(dump('call the plumber'))
	const byHand = mine(tab.now.journal.state)[0]?.id ?? ''
	await tab.run(edit(byHand, { measurable: 'They have a date to come' }))
	expect(box()).toContain('The tap is dry')
	expect(box()).toContain(SECOND)

	await press('Add it again')
	for (const state of [tab.now.journal.state, replay(server.list)])
		expect(mine(state).map(({ id, smart }) => [id === byHand, smart.measurable])).toEqual([
			[true, 'They have a date to come'],
			[false, 'The tap is dry'],
		])
	expect(box()).toBe('')
})

it('shows what it says now, not what it said when the two crossed, before any of that is replaced', async () => {
	const { server, tab, goalId } = await withPlumber()
	phone(server, edit(goalId, { relevant: 'Mum asked me to' }))
	await tab.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	expect(box()).toContain('“Mum asked me to”. Now it’s “The ceiling is dripping”')
	await tab.run(edit(goalId, { relevant: 'The floor is wet' }))
	expect(box()).toContain('“Mum asked me to”. Now it’s “The floor is wet”')
	expect(box()).not.toContain('dripping')
	await press('Use this instead')
	expect(replay(server.list).goals[goalId]?.smart.relevant).toBe('Mum asked me to')
})

it('says what goes when it becomes another kind of thing, before it does', async () => {
	const { server, tab, goalId } = await withPlumber('get fit')
	phone(server, { type: 'edit', goalId, kind: 'job', patch: {} })
	await tab.run({ type: 'edit', goalId, kind: 'task', patch: {} })
	const [now] = mine(tab.now.journal.state)
	await tab.run({
		type: 'edit',
		goalId: now?.id ?? '',
		kind: 'goal',
		pace: 'twice a week',
		patch: {},
	})
	expect(box()).toContain('What kind of thing')
	expect(box()).toContain('“twice a week” would go, as')
})

it('shows what another device said about something made here, even if this one never heard it was saved', async () => {
	const server = startServer()
	const tab = await openTab()
	server.losesAnswers = true
	await tab.run(dump('call the plumber'))
	const goalId = mine(tab.now.journal.state)[0]?.id ?? ''
	phone(server, edit(goalId, { relevant: 'Mum asked me to' }))
	await tab.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	server.losesAnswers = false
	await pass(3 * MINUTE)
	expect(tab.now.journal.status).toBe('saved')
	expect(box()).toContain('“Mum asked me to”. Now it’s “The ceiling is dripping”')
})

it('a tab that’s been asleep doesn’t undo what was changed in another one since', async () => {
	const { server, tab: asleep, goalId } = await withPlumber()
	server.isDown = true
	await asleep.run({ type: 'edit', goalId, kind: 'job', patch: {} })
	const other = await openTab()
	server.isDown = false
	const now = mine(other.now.journal.stateNow())[0]?.id ?? ''
	await other.run({ type: 'edit', goalId: now, kind: 'task', patch: {} })
	expect(mine(replay(server.list))).toMatchObject([{ kind: 'task' }])
	await pass(3 * MINUTE)
	for (const { journal } of [asleep.now, other.now]) expect(journal.leftOut).toEqual([])
	expect(mine(replay(server.list))).toMatchObject([{ kind: 'task' }])
})

it('what’s changed and changed back in one tab isn’t changed again by another', async () => {
	const { server, tab, goalId } = await withPlumber()
	await tab.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	const other = await openTab()
	await tab.run(edit(goalId, { relevant: 'Mum asked me to' }))
	server.isDown = true
	await tab.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	await pass(MINUTE + 1000)
	server.isDown = false
	await pass(3 * MINUTE)
	for (const state of [tab.now.journal.state, other.now.journal.state, replay(server.list)])
		expect(state.goals[goalId]?.smart.relevant).toBe('The ceiling is dripping')
})

it('what another device changed back stays so, even if this one never heard its own was saved', async () => {
	const { server, tab, goalId } = await withPlumber()
	phone(server, edit(goalId, { relevant: 'Mum asked me to' }))
	await tab.run(dump('buy milk'))
	server.losesAnswers = true
	await tab.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	phone(server, edit(goalId, { relevant: 'Mum asked me to' }))
	server.losesAnswers = false
	await pass(3 * MINUTE)
	expect(tab.now.journal.status).toBe('saved')
	expect(replay(server.list).goals[goalId]?.smart.relevant).toBe('Mum asked me to')
})

it('shows what crossed with something there was no room to store, when another tab hears of it first', async () => {
	const { server, tab, goalId } = await withPlumber()
	const other = await openTab()
	const room = storage()
	server.isDown = true
	room.isFull = true
	await tab.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	room.isFull = false
	phone(server, edit(goalId, { relevant: 'Mum asked me to' }))
	server.isDown = false
	await other.run(dump('buy milk'))
	await pass(3 * MINUTE)
	expect(JSON.stringify(tab.now.journal.leftOut)).toContain('Mum asked me to')
	expect(replay(server.list).goals[goalId]?.smart.relevant).toBe('The ceiling is dripping')
})

it('a change that no longer fits is dealt with by one tab, and not again by another', async () => {
	const { server, tab, goalId } = await withPlumber()
	const other = await openTab()
	server.isDown = true
	await tab.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	await tab.run({ type: 'finish', goalId, outcome: 'succeeded' })
	await pass(MINUTE + 1000)
	phone(server, edit(goalId, { relevant: 'Mum asked me to' }))
	phone(server, { type: 'edit', goalId, kind: 'job', patch: {} })
	server.isDown = false
	// It saves at once, and then the other one hears of something newer than that.
	await tab.run(dump('buy milk'))
	expect(JSON.stringify(tab.now.journal.leftOut)).toContain('The ceiling is dripping')
	const plumber = () => mine(replay(server.list)).find(({ title }) => title === 'Call the plumber')
	phone(server, edit(plumber()?.id ?? '', { measurable: 'The tap is dry' }))
	await other.run(dump('post the letter'))
	await pass(5 * MINUTE)
	expect(plumber()?.smart).toMatchObject({
		relevant: 'Mum asked me to',
		measurable: 'The tap is dry',
	})
})

it('another tab saving first hides nothing that crossed with what there was no room to store', async () => {
	const { server, tab, goalId } = await withPlumber()
	const other = await openTab()
	const room = storage()
	server.isDown = true
	await tab.run(dump('buy milk'))
	await pass(MINUTE + 1000)
	room.isFull = true
	await tab.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	phone(server, edit(goalId, { relevant: 'Mum asked me to' }))
	server.isDown = false
	// This one knows of the milk, and not of the ceiling.
	await other.run(dump('post the letter'))
	await pass(3 * MINUTE)
	expect(mine(replay(server.list))).toHaveLength(3)
	expect(JSON.stringify(tab.now.journal.leftOut)).toContain('Mum asked me to')
})

it('asks nothing about what was only taken off here, when it’s opened again before that’s saved', async () => {
	const { server, tab, goalId } = await withPlumber()
	server.isDown = true
	await tab.run({ type: 'remove', goalId })
	tab.close()
	const { now } = await openTab()
	expect(now.journal.leftOut).toEqual([])
	server.isDown = false
	await pass(3 * MINUTE)
	expect(now.journal.leftOut).toEqual([])
	expect(mine(replay(server.list))).toEqual([])
})

it('nor when there was only room to store that, and not the list it’s about', async () => {
	const server = startServer()
	phone(server, dump('call the plumber'))
	const [goal] = mine(replay(server.list))
	const event = { id: 'x', at: new Date().toISOString(), type: 'removed', goalId: goal?.id }
	localStorage.setItem('nudge_unsaved_v1:x', JSON.stringify({ n: 1, event }))
	const { now } = await openTab()
	await pass(MINUTE)
	expect(now.journal.leftOut).toEqual([])
	expect(mine(replay(server.list))).toEqual([])
})

it('with storage full, shows everything that lost its place, and stores it once there’s room', async () => {
	const { server, tab } = await withPlumber('call the plumber\nbuy milk')
	const room = storage()
	room.isFull = true
	for (const { id, title } of mine(tab.now.journal.state)) {
		phone(server, { type: 'remove', goalId: id })
		await tab.run(edit(id, { relevant: `Why ${title}` }))
	}
	expect(tab.now.journal.leftOut).toHaveLength(2)
	// Something typed while nothing can be stored or sent.
	server.isDown = true
	await tab.run(dump('post the letter'))
	room.isFull = false
	await pass(MINUTE + 1000)
	tab.close()
	const { now } = await openTab()
	expect(JSON.stringify(now.journal.leftOut)).toMatch(/Why Call the plumber.*Why Buy milk/)
	expect(mine(now.journal.state).map(({ title }) => title)).toContain('Post the letter')
})

it('a list there was no room for is stored later, with what was said about it since', async () => {
	const server = startServer()
	const tab = await openTab()
	const room = storage()
	room.isFull = true
	await tab.run(dump('call the plumber'))
	server.isDown = true
	const goalId = mine(tab.now.journal.state)[0]?.id ?? ''
	await tab.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	room.isFull = false
	await pass(MINUTE + 1000)
	tab.close()
	const { now } = await openTab()
	expect(now.journal.state.goals[goalId]?.smart.relevant).toBe('The ceiling is dripping')
})
