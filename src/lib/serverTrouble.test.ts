import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { numbers } from '@/core/__tests__/devices'
import { session } from '@/core/__tests__/helpers'
import { addAgain, type LeftOut } from '@/core/crossed'
import type { Command } from '@/core/decide'
import { isOpen, listGoals, replay } from '@/core/journal'
import type { WhyRefused } from '@/core/refusals'
import type { NudgeEvent } from '@/core/types'
import { untangle } from '@/core/untangle'
import { acceptBatch, saveSchema } from '@/server/accept'
import { appendEvents, loadJournal } from '@/server/journal'
import { standInLocks } from './__tests__/standInLocks'
import type { useAside } from './useAside'
import { useChangingGoals } from './useChangingGoals'
import { useJournal } from './useJournal'
import { useNotSaved } from './useNotSaved'

/** The server fails, loses its answers and refuses things. Nothing typed is lost, in any tab. */

vi.mock('@/server/journal', () => ({ appendEvents: vi.fn(), loadJournal: vi.fn() }))

const MINUTE = 60_000
const DAY = 24 * 60 * MINUTE

/** The server's own checks, on a list in memory. */
function startServer(list: NudgeEvent[] = []) {
	const server = {
		list,
		asked: 0,
		isDown: false,
		/** Calls are never answered, until the browser gives up on them. */
		hangs: false,
		/** It saves, but the answer never arrives. */
		losesAnswers: false,
		/** It won't take anything with these words in it. */
		refuses: null as string | null,
		why: 'doesNotFit' as WhyRefused,
		/** How far this device's clock is ahead of it. */
		ahead: 0,
	}
	const now = () => new Date(Date.now() - server.ahead)
	const answer = async (work: () => unknown, signal?: AbortSignal) => {
		server.asked++
		// A save sent again for ever ends the test instead of hanging it.
		if (server.asked > 1000) throw new Error('Asked again and again')
		if (server.hangs)
			await new Promise((_, fail) => {
				signal?.addEventListener('abort', () => fail(signal.reason))
			})
		if (server.isDown) throw new Error('offline')
		const result = work()
		if (server.losesAnswers) throw new Error('offline')
		return JSON.parse(JSON.stringify(result))
	}
	vi.mocked(loadJournal).mockImplementation((({ signal }: { signal?: AbortSignal }) =>
		answer(() => ({ events: server.list, seq: server.list.length, ai: false }), signal)) as never)
	vi.mocked(appendEvents).mockImplementation(((call: { data: unknown; signal?: AbortSignal }) =>
		answer(() => {
			const { afterSeq, events } = saveSchema.parse(JSON.parse(JSON.stringify(call.data)))
			const seq = server.list.length
			if (afterSeq !== seq) return { ok: false, conflict: true, seq }
			const { refuses, why } = server
			const at = events.findIndex((e) => refuses && JSON.stringify(e).includes(refuses))
			if (at >= 0) return { ok: false, conflict: false, reason: 'No', why, at }
			const verdict = acceptBatch(server.list, events, now())
			if (!verdict.ok) return { ...verdict, conflict: false }
			server.list = [...server.list, ...events]
			return { ok: true, seq: server.list.length }
		}, call.signal)) as never)
	return server
}

beforeEach(() => {
	vi.useFakeTimers()
	Object.defineProperty(navigator, 'locks', { value: standInLocks(), configurable: true })
	localStorage.clear()
	vi.resetAllMocks()
	vi.spyOn(console, 'warn').mockImplementation(() => {})
})
afterEach(() => {
	cleanup()
	vi.useRealTimers()
	vi.restoreAllMocks()
})

const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))
/** Tells every open tab that another one changed what's stored, as the browser would. */
const tellTabs = () =>
	act(async () => {
		for (const key of [null, 'nudge_left_out_v1']) {
			const newValue = key && localStorage.getItem(key)
			window.dispatchEvent(new StorageEvent('storage', { key, newValue }))
		}
	})

/** Each open hook stands in for a tab: they share this browser's storage and nothing else. */
async function openTab() {
	const { result: tab, unmount: close } = renderHook(() => useJournal())
	await pass(50)
	return { tab, close }
}
type Tab = Awaited<ReturnType<typeof openTab>>['tab']

async function add(tab: Tab, text: string) {
	const drafts = untangle(text, { now: new Date() })
	await act(async () => void tab.current.dispatch({ type: 'dump', text, drafts }))
	await pass(50)
}
/** What they typed, without the steps Nudge thought of. */
const mine = (events: NudgeEvent[]) =>
	listGoals(replay(events), (goal) => isOpen(goal) && !goal.parentId)
const titles = (events: NudgeEvent[]) => mine(events).map((goal) => goal.title)
const idOf = (tab: Tab, title: string) =>
	listGoals(tab.current.state).find((goal) => goal.title === title)?.id ?? ''

it('opened while the server is failing, it saves by itself once that’s back, without asking all the time', async () => {
	const s = session(new Date())
	s.dump('buy milk')
	const server = startServer([...s.events])
	server.isDown = true
	const { tab } = await openTab()
	await add(tab, 'call mum')
	expect(tab.current.status).toBe('offline')
	expect(titles(tab.current.events)).toEqual(['Call mum'])

	server.asked = 0
	await pass(30 * MINUTE)
	expect(server.asked).toBeLessThan(25)
	expect(tab.current.status).toBe('offline')

	server.isDown = false
	await pass(2 * MINUTE + 1000)
	expect(tab.current.status).toBe('saved')
	expect(titles(server.list)).toEqual(['Buy milk', 'Call mum'])
	expect(titles(tab.current.events)).toEqual(['Buy milk', 'Call mum'])
})

it('asks within seconds when the connection is back', async () => {
	const server = startServer()
	server.isDown = true
	const { tab } = await openTab()
	await add(tab, 'call mum')
	await pass(20 * MINUTE)
	server.isDown = false
	window.dispatchEvent(new Event('online'))
	await pass(3100)
	expect(tab.current.status).toBe('saved')
	expect(titles(server.list)).toEqual(['Call mum'])
})

it('doesn’t forget that the connection is back because a call was hanging then', async () => {
	const server = startServer()
	server.isDown = true
	const { tab } = await openTab()
	await add(tab, 'call mum')
	await pass(20 * MINUTE)
	server.hangs = true
	server.asked = 0
	for (let i = 0; i < 150 && !server.asked; i++) await pass(1000)
	expect(server.asked).toBe(1)
	window.dispatchEvent(new Event('online'))
	Object.assign(server, { isDown: false, hangs: false })
	// It gives up on that one after a while, and then there's only a moment in between.
	await pass(35_000)
	expect(tab.current.status).toBe('saved')
	expect(titles(server.list)).toEqual(['Call mum'])
})

it.each([
	['clockAhead', /save it by itself when that time comes/],
	['tooBig', /too much in it to save in one go/],
] as const)(
	'still gives the reason (%s) once what was refused has been changed',
	async (why, words) => {
		const server = startServer()
		if (why === 'clockAhead') server.ahead = 3 * DAY
		else Object.assign(server, { refuses: 'Call mum', why })
		const { tab } = await openTab()
		await add(tab, 'call mum next month')
		// The clock is put right, and what comes next has nothing wrong with it.
		server.ahead = 0
		if (why === 'clockAhead') vi.setSystemTime(Date.now() - 3 * DAY)
		const change = {
			type: 'edit',
			goalId: idOf(tab, 'Call mum'),
			patch: { relevant: 'It’s her day' },
		}
		await act(async () => void tab.current.dispatch(change as Command))
		await pass(50)
		const { couldNotSave, whyRefused, state } = tab.current
		expect(couldNotSave).toHaveLength(2)
		expect(couldNotSave.map(({ id }) => whyRefused.get(id))).toEqual([why, why])
		const { result } = renderHook(() => useNotSaved(couldNotSave, whyRefused, state))
		expect(result.current.notSaved?.whatNext).toMatch(words)
	},
)

it('the same words can be added back again after that was refused, removed and let go', async () => {
	const s = session(new Date())
	s.dump('call the plumber')
	const server = startServer([...s.events])
	const { result } = renderHook(() => {
		const journal = useJournal()
		const aside = { isSetAside: () => false } as unknown as ReturnType<typeof useAside>
		return { journal, changing: useChangingGoals({ journal, aside, announce: () => {} }) }
	})
	await pass(50)
	const now = () => mine(result.current.journal.events)
	const was = now()[0]?.id ?? ''
	const remove = async (goalId: string) => {
		await act(async () => void result.current.journal.dispatch({ type: 'remove', goalId }))
		await pass(50)
	}
	await remove(was)
	const left: LeftOut = {
		...{ goalId: null, was, title: 'Call the plumber', nowhere: 'removed' },
		...{ change: { patch: { relevant: 'The ceiling is dripping' } }, instead: { patch: {} } },
	}
	const addBack = async () => {
		await act(async () => void result.current.changing.addLeftOut(left))
		await pass(50)
	}
	server.refuses = 'dripping'
	await addBack()
	expect(now()).toHaveLength(1)
	await remove(now()[0]?.id ?? '')
	await pass(61 * MINUTE)
	await act(async () => result.current.journal.tryAgain())
	await pass(50)
	expect(JSON.stringify(result.current.journal.events)).not.toContain('dripping')

	server.refuses = null
	await addBack()
	expect(now()).toMatchObject([{ title: 'Call the plumber' }])
	await tellTabs()
	await pass(50)
	expect(now()).toMatchObject([{ smart: { relevant: 'The ceiling is dripping' } }])
	expect(titles(server.list)).toEqual(['Call the plumber'])
})

it('gives the server’s reason for what it wouldn’t take, and saves the rest', async () => {
	const server = startServer()
	server.refuses = 'Call mum'
	for (const why of ['doesNotFit', 'tooBig'] as const) {
		server.why = why
		const { tab, close } = await openTab()
		if (why === 'doesNotFit') await add(tab, 'buy milk\ncall mum')
		await add(tab, `post the letter ${why}`)
		const [refused] = tab.current.couldNotSave
		expect(tab.current.status).toBe('problem')
		expect(tab.current.whyRefused.get(refused?.id ?? '')).toBe(why)
		close()
	}
	expect(titles(server.list).sort()).toEqual([
		'Post the letter doesNotFit',
		'Post the letter tooBig',
	])
})

it('sets everything aside at once when the list is full', async () => {
	const server = startServer()
	server.isDown = true
	const { tab } = await openTab()
	for (let i = 1; i <= 20; i++) await add(tab, `post letter ${i}`)
	server.isDown = false
	server.refuses = 'Post letter'
	server.why = 'full'
	server.asked = 0
	await pass(3 * MINUTE)
	expect(tab.current.status).toBe('problem')
	expect([...new Set(tab.current.whyRefused.values())]).toEqual(['full'])
	expect(server.asked).toBeLessThan(6)
	expect(titles(tab.current.events)).toHaveLength(20)
})

it('lets go of a goal that never saved once it’s off the list, in every tab and at every visit', async () => {
	const server = startServer()
	server.refuses = 'Call mum'
	const one = await openTab()
	const two = await openTab()
	await add(one.tab, 'call mum')
	await add(one.tab, 'buy milk')
	await tellTabs()
	const goalId = idOf(one.tab, 'Call mum')
	await act(async () => void one.tab.current.dispatch({ type: 'remove', goalId }))
	await pass(50)
	await tellTabs()
	// There's still time to undo that.
	expect(one.tab.current.couldNotSave.length).toBeGreaterThan(0)

	await pass(61 * MINUTE)
	await add(one.tab, 'post the letter')
	await tellTabs()
	await add(two.tab, 'water the plants')
	await tellTabs()
	for (const { tab, close } of [one, two]) {
		expect(tab.current.status).toBe('saved')
		expect(JSON.stringify(tab.current.events)).not.toContain('Call mum')
		close()
	}
	expect(JSON.stringify(localStorage)).not.toContain('Call mum')
	vi.mocked(appendEvents).mockClear()
	const { tab } = await openTab()
	expect(tab.current.status).toBe('saved')
	expect(appendEvents).not.toHaveBeenCalled()
})

it('a move made while the clock was days ahead is saved now, and so is every later one', async () => {
	const s = session(new Date())
	// Nothing runs out of time meanwhile.
	s.dump('buy milk next month\ncall mum next month\npost the letter next month')
	const server = startServer([...s.events])
	const { tab } = await openTab()
	const start = Date.now()
	const shown = listGoals(tab.current.state).map(({ id }) => id)
	const [a = '', b = ''] = shown
	const move = async (goalId: string, to: number) => {
		await act(async () => void tab.current.dispatch({ type: 'arrange', goalId, shown, to }))
		await pass(50)
	}
	vi.setSystemTime(start + 3 * DAY)
	server.ahead = 3 * DAY
	await move(a, 2)
	expect(tab.current.status).toBe('saved')
	expect(replay(server.list).arranged?.ids.at(-1)).toBe(a)

	// The clock is put right.
	vi.setSystemTime(start + 10 * MINUTE)
	server.ahead = 0
	await move(b, 2)
	expect(tab.current.status).toBe('saved')
	const { arranged } = replay(server.list)
	expect(arranged?.ids.at(-1)).toBe(b)
	expect(Date.parse(arranged?.at ?? '')).toBeLessThan(start + DAY)
})

it('a move from a clock that’s ahead is dated once, even with storage full', async () => {
	const s = session(new Date())
	s.dump('buy milk next month\ncall mum next month')
	const server = startServer([...s.events])
	server.ahead = 3 * DAY
	const { tab } = await openTab()
	const shown = mine(tab.current.events).map(({ id }) => id)
	// The move itself just fits, and nothing after it does.
	const full = () => {
		throw new DOMException('No', 'QuotaExceededError')
	}
	const keep = Storage.prototype.setItem
	vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
		if (value.includes('dated-') || key === 'nudge_let_go_v1') full()
		keep.call(this, key, value)
	})
	server.asked = 0
	const move = { type: 'arrange', goalId: shown[0] ?? '', shown, to: 1 } as const
	await act(async () => void tab.current.dispatch(move))
	await pass(50)
	expect(server.asked).toBeLessThan(10)
	expect(tab.current.status).toBe('saved')
	expect(replay(server.list).arranged?.ids.at(-1)).toBe(shown[0])
})

it('what has a date still to come saves by itself once that comes, with nobody looking', async () => {
	const server = startServer()
	server.ahead = 60 * MINUTE
	const { tab } = await openTab()
	await add(tab, 'call mum')
	expect([...tab.current.whyRefused.values()]).toEqual(['clockAhead'])
	server.asked = 0
	await pass(50 * MINUTE)
	expect(server.asked).toBe(0)
	await pass(10 * MINUTE)
	expect(tab.current.status).toBe('saved')
	expect(titles(server.list)).toEqual(['Call mum'])
})

it('“Add it again” in two tabs at once adds it once', async () => {
	const s = session(new Date())
	s.dump('call the plumber')
	const server = startServer([...s.events])
	const one = await openTab()
	const two = await openTab()
	const goalId = idOf(one.tab, 'Call the plumber')
	s.run({ type: 'remove', goalId })
	server.list = [...s.events]
	const patch = { relevant: 'The ceiling is dripping' }
	await act(async () => void one.tab.current.dispatch({ type: 'edit', goalId, patch }))
	await pass(50)
	await tellTabs()
	// Neither has heard from the other yet when both are pressed.
	const pressed = [one, two].map(({ tab }) => {
		const [left] = tab.current.leftOut
		const command = left && addAgain(left, tab.current.stateNow(), new Date())
		if (!command) throw new Error('Nothing to add again')
		return () => tab.current.dispatch(command)
	})
	await act(async () => {
		for (const press of pressed) press()
	})
	await pass(50)
	await tellTabs()
	await pass(50)
	expect(titles(server.list)).toEqual(['Call the plumber'])
	for (const { tab } of [one, two]) expect(titles(tab.current.events)).toEqual(['Call the plumber'])
})

const SEEDS = 60

it.each([0, 1, 2])(
	'random trouble in two tabs, with another device, loses nothing: part %i',
	async (part) => {
		for (let seed = part * SEEDS + 1; seed <= (part + 1) * SEEDS; seed++) {
			const random = numbers(seed * 7919)
			const oneOf = <T>(all: readonly T[]) => all[Math.floor(random() * all.length)] as T
			localStorage.clear()
			const server = startServer()
			const tabs = [await openTab(), await openTab()]
			/** The last name they gave each thing, by its id. */
			const typed = new Map<string, string>()
			let n = 0
			for (let i = 0; i < 14; i++) {
				const at = random() < 0.5 ? 0 : 1
				const { tab, close } = tabs[at] as (typeof tabs)[number]
				const what = random()
				if (what < 0.35) {
					const name = `${oneOf(['Ring', 'Cursed'])} shop ${++n}x`
					await add(tab, name)
					typed.set(idOf(tab, name), name)
				} else if (what < 0.5) {
					const goal = oneOf(mine(tab.current.events))
					const title = `Ring shop ${++n}x`
					const change = { type: 'edit', goalId: goal?.id ?? '', patch: {}, title } as const
					await act(async () => {
						if (goal && tab.current.dispatch(change).ok) typed.set(goal.id, title)
					})
					await pass(50)
				} else if (what < 0.6) server.isDown = !server.isDown
				else if (what < 0.7) server.losesAnswers = !server.losesAnswers
				else if (what < 0.8) server.refuses = server.refuses ? null : 'Cursed'
				else if (what < 0.87) {
					const other = session(new Date())
					const name = `Ring phone ${i}x`
					other.dump(name)
					const own = JSON.stringify(other.events).replace(/"e(\d+)"/g, `"phone-${i}-$1"`)
					const events = JSON.parse(own) as NudgeEvent[]
					for (const { id } of mine(events)) typed.set(id, name)
					server.list = [...server.list, ...events]
				} else if (what < 0.93) {
					close()
					tabs[at] = await openTab()
				} else await pass(oneOf([5000, MINUTE, 5 * MINUTE]))
				if (random() < 0.6) await tellTabs()
			}
			Object.assign(server, { isDown: false, losesAnswers: false, refuses: null })
			await tellTabs()
			await act(async () => {
				for (const { tab } of tabs) tab.current.tryAgain()
			})
			await pass(3 * MINUTE)
			await tellTabs()
			await pass(1000)
			expect(titles(server.list).sort(), `history ${seed}`).toEqual([...typed.values()].sort())
			for (const { tab, close } of tabs) {
				expect(tab.current.status, `history ${seed}`).toBe('saved')
				close()
			}
		}
	},
)
