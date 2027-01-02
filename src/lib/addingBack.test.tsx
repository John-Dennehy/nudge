import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { LeftOutBox } from '@/components/LeftOutBox'
import { numbers } from '@/core/__tests__/devices'
import { calibrate } from '@/core/calibration'
import { type Command, decide } from '@/core/decide'
import { isOpen, listGoals, replay } from '@/core/journal'
import type { NudgeState } from '@/core/types'
import { untangle } from '@/core/untangle'
import { standInLocks } from './__tests__/standInLocks'
import { startServer } from './__tests__/standInServer'
import { keepLeftOut, readLeftOut } from './browserCopy'
import { forgetAll, keptNow } from './keptHere'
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

const SEEDS = 60
/** Every `w1x` in it. Each is typed once only. */
const words = (what: unknown) => new Set(JSON.stringify(what ?? '').match(/w\d+x/g) ?? [])
const onShow = (state: NudgeState) =>
	words(
		listGoals(state, ({ status, isUndone }) => status !== 'removed' && !isUndone).map(
			({ title, smart, pace }) => [title, smart, pace],
		),
	)

it.each([0, 1, 2, 3])(
	'random changes and presses lose nothing: part %i',
	{ timeout: 120_000 },
	async (part) => {
		const room = storage()
		const lost: string[] = []
		for (let seed = part * SEEDS + 1; seed <= (part + 1) * SEEDS; seed++) {
			const random = numbers(seed * 104729)
			// How long it waits to try again, so that a failure can be looked into.
			vi.spyOn(Math, 'random').mockImplementation(numbers(seed))
			const oneOf = <T,>(all: readonly T[]) => all[Math.floor(random() * all.length)] as T
			cleanup()
			// Nothing from the last one goes on into this.
			vi.clearAllTimers()
			localStorage.clear()
			forgetAll()
			keepLeftOut([])
			const server = startServer()
			if (random() < 0.7) phone(server, dump('call the plumber\nget fit'))
			let tab = await openTab()
			server.isDown = random() < 0.7

			const typed = new Set<string>()
			/** What someone replaced or took off, with it in front of them. */
			const meant = new Set<string>()
			const word = () => {
				typed.add(`w${typed.size + 1}x`)
				return `w${typed.size}x`
			}
			const aChange = (state: NudgeState): Command | null => {
				const goal = oneOf(listGoals(state, isOpen).slice(0, 3))
				if (!goal) return null
				const it = { type: 'edit', goalId: goal.id, patch: {} } as const
				const what = random()
				if (what < 0.1) return { ...it, title: 'Call the plumber' }
				if (what < 0.2) return { ...it, kind: oneOf(['task', 'job', 'goal'] as const) }
				if (what < 0.25) return { ...it, title: `Call ${word()}` }
				if (what < 0.3 && goal.kind === 'goal') return { ...it, pace: `every ${word()}` }
				// Only a quick task has a box for the first thing to do.
				const parts = ['relevant', 'measurable', ...(goal.kind === 'task' ? ['specific'] : [])]
				return edit(goal.id, { [oneOf(parts)]: `It’s ${word()}` })
			}
			const anEnd = (state: NudgeState): Command | null => {
				const goal = oneOf(listGoals(state, isOpen).slice(0, 3))
				if (!goal) return null
				return random() < 0.6 || goal.status === 'split'
					? { type: 'remove', goalId: goal.id }
					: { type: 'finish', goalId: goal.id, outcome: 'succeeded' }
			}
			/** Makes a change on one of them, and notes which words were meant to go with it. */
			const does = async (command: Command | null, now: () => NudgeState, work: () => unknown) => {
				if (!command) return
				const before = now()
				const goal = command.type === 'edit' && before.goals[command.goalId]
				// Nudge can still have the old words in something of its own.
				if (goal && command.type === 'edit') {
					const { title, pace, patch } = command
					const parts = Object.keys(patch).map((part) => goal.smart[part as 'relevant'])
					for (const each of words([title && goal.title, pace && goal.pace, parts])) meant.add(each)
				}
				await act(async () => void work())
				const after = onShow(now())
				for (const each of [...onShow(before), ...words(command)])
					if (!after.has(each)) meant.add(each)
			}
			const here = (pick: (state: NudgeState) => Command | null) => {
				const { journal } = tab.now
				const command = pick(journal.stateNow())
				return does(command, journal.stateNow, () => command && journal.dispatch(command))
			}
			const there = (pick: (state: NudgeState) => Command | null) => {
				const now = () => replay(server.list)
				const command = pick(now())
				return does(command, now, () => command && phone(server, command))
			}
			const look = (when: string, isOver = false) => {
				const { journal } = tab.now
				const found = new Set([
					...onShow(journal.stateNow()),
					...onShow(replay(server.list)),
					...words(journal.leftOut),
					// What's only in storage, or had no room there, is shown within a minute, or once the server can be reached.
					...words(isOver ? [] : [Object.values(localStorage), readLeftOut()]),
					...words(keptNow()),
				])
				for (const each of typed) {
					if (meant.has(each) || found.has(each)) continue
					meant.add(each)
					lost.push(`history ${seed}: ${each} went after ${when}`)
				}
			}

			for (let i = 0; i < 22; i++) {
				const what = random()
				if (what < 0.25) await here(aChange)
				else if (what < 0.33) await here(anEnd)
				else if (what < 0.5) await there(aChange)
				else if (what < 0.62) await there(anEnd)
				else if (what < 0.72) await here(() => dump('call the plumber'))
				else if (what < 0.8) server.isDown = !server.isDown
				else if (what < 0.84) room.isFull = part % 2 === 1 && !room.isFull
				else if (what < 0.87) server.losesAnswers = !server.losesAnswers
				else if (what < 0.9 && !room.isFull) {
					// Time enough to store what there was no room for.
					await pass(MINUTE + 1000)
					tab.close()
					tab = await openTab()
				} else await pass(oneOf([5000, 3 * MINUTE]))
				await pass(50)
				look('a change')

				const buttons = screen.queryAllByRole('button')
				if (!buttons.length || random() < 0.4) continue
				const button = oneOf([...buttons, ...buttons.slice(0, 1)])
				const isLeft = button.textContent === 'Leave it out'
				const shown = isLeft
					? tab.now.changing.stillOut[0]
					: box().match(/Now it’s “[^”]*”|“[^”]*” would go/g)
				for (const each of words(shown)) meant.add(each)
				await act(async () => button.click())
				look(`“${button.textContent}”`)
			}
			room.isFull = false
			Object.assign(server, { isDown: false, losesAnswers: false })
			await act(async () => tab.now.journal.tryAgain())
			await pass(5 * MINUTE)
			look('all was saved', true)
			expect(tab.now.journal.status, `history ${seed}`).toBe('saved')
		}
		expect(lost).toEqual([])
	},
)
