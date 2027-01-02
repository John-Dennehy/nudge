import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { session } from '@/core/__tests__/helpers'
import { listGoals, replay } from '@/core/journal'
import { MAX_SAVE_BYTES, sizeOf } from '@/core/limits'
import type { NudgeEvent } from '@/core/types'
import { untangle } from '@/core/untangle'
import { acceptBatch } from '@/server/accept'
import { appendEvents, loadJournal } from '@/server/journal'
import { standInLocks } from './__tests__/standInLocks'
import { leaveSpace as askToLeave } from './browserCopy'
import { useJournal } from './useJournal'

vi.mock('@/server/journal', () => ({ appendEvents: vi.fn(), loadJournal: vi.fn() }))
// So that one test can run the real server code, with this browser's cookie in `cookies`.
const cookies = vi.hoisted(() => new Map<string, string>())
vi.mock('@tanstack/react-start', () => ({
	createServerFn: () => {
		const fn = { validator: () => fn, handler: (work: unknown) => work }
		return fn
	},
}))
vi.mock('@tanstack/react-start/server', () => ({
	getCookie: (name: string) => cookies.get(name),
	setCookie: (name: string, value: string) => void cookies.set(name, value),
	deleteCookie: (name: string) => void cookies.delete(name),
}))

const saved = (events: NudgeEvent[]) => ({ events, seq: events.length, ai: false })
type Tab = { current: ReturnType<typeof useJournal> }

/** Tells every open tab that another one changed the copy, as the browser would. */
const tellTabs = () =>
	act(async () => void window.dispatchEvent(new StorageEvent('storage', { key: null })))

const wait = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Time only passes when a test says so, however slow the computer is. So a closed tab's next try, 10
 * seconds on, never comes in the middle of something else.
 */
const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

/** Lets what's under way carry on until `check` passes. That's well under 10 seconds for the tabs. */
async function until(check: () => void) {
	for (let turns = 0; turns < 400; turns++) {
		try {
			return check()
		} catch {
			await pass(10)
		}
	}
	check()
}

/** Leaves the list, with time passing meanwhile for what it waits for. */
async function leaveSpace(...how: Parameters<typeof askToLeave>) {
	let isOver = false
	const leaving = askToLeave(...how).finally(() => {
		isOver = true
	})
	// Whoever awaits it hears of any trouble.
	leaving.catch(() => {})
	while (!isOver) await vi.advanceTimersByTimeAsync(10)
	return leaving
}

/**
 * A server that behaves: one list, saved in order. Set `list` to swap it, `down` to stop it, `lag`
 * to have it take a while, and a different one each time.
 */
function fakeServer(list: NudgeEvent[] = []) {
	const server = { list, down: false, saves: Number.POSITIVE_INFINITY, lag: 0 }
	const answer = () => (server.lag ? wait(Math.random() * server.lag) : undefined)
	vi.mocked(loadJournal).mockImplementation((async () => {
		await answer()
		if (server.down) throw new Error('offline')
		return saved([...server.list])
	}) as unknown as typeof loadJournal)
	vi.mocked(appendEvents).mockImplementation((async ({
		data,
	}: {
		data: { afterSeq: number; events: NudgeEvent[] }
	}) => {
		await answer()
		if (server.down || server.saves < 1) throw new Error('offline')
		if (data.afterSeq !== server.list.length)
			return { ok: false, conflict: true, seq: server.list.length }
		server.saves -= 1
		server.list = [...server.list, ...data.events]
		return { ok: true, seq: server.list.length }
	}) as unknown as typeof appendEvents)
	return server
}

/** Dumps with ids of their own, so lists made apart don't clash. */
function dumps(...texts: string[]): NudgeEvent[] {
	return texts.flatMap((text) => {
		const s = session(new Date())
		s.dump(text)
		return JSON.parse(JSON.stringify(s.events).replace(/"e(\d+)"/g, `"${text}-$1"`))
	})
}

const onServer = (list: NudgeEvent[]) => listGoals(replay(list)).map((g) => g.title)

/** The copy as the version before this one writes it: all together, and with no mark. */
const writeOldCopy = (confirmed: NudgeEvent[], pending: NudgeEvent[]) =>
	localStorage.setItem(
		'nudge_journal_v2',
		JSON.stringify({ seq: confirmed.length, confirmed, pending }),
	)

beforeEach(() => {
	Object.defineProperty(navigator, 'locks', { value: standInLocks(), configurable: true })
	localStorage.clear()
	vi.resetAllMocks()
	vi.useFakeTimers()
	// The browser's own timer for giving up on a lock goes by the real clock otherwise.
	vi.spyOn(AbortSignal, 'timeout').mockImplementation((ms) => {
		const limit = new AbortController()
		setTimeout(() => limit.abort(new DOMException('Too long', 'TimeoutError')), ms)
		return limit.signal
	})
})

afterEach(() => {
	cleanup()
	vi.useRealTimers()
	vi.restoreAllMocks()
})

/** Each open hook stands in for a tab: they share this browser's storage and nothing else. */
async function openTab() {
	const { result, unmount } = renderHook(() => useJournal())
	await until(() => expect(result.current.status).not.toBe('loading'))
	return { tab: result, close: unmount }
}

const add = (tab: Tab, text: string) =>
	act(
		async () =>
			void tab.current.dispatch({
				type: 'dump',
				text,
				drafts: untangle(text, { now: new Date() }),
			}),
	)

const titles = (tab: Tab) => listGoals(tab.current.state).map((g) => g.title)

it('keeps unsaved goals stored by the version before this one', async () => {
	const s = session(new Date())
	s.dump('call mum')
	localStorage.setItem(
		'nudge_journal_v2',
		JSON.stringify({ seq: 0, confirmed: [], pending: s.events }),
	)
	vi.mocked(loadJournal).mockResolvedValue(saved([]))
	vi.mocked(appendEvents).mockRejectedValue(new Error('offline'))
	const first = await openTab()
	await add(first.tab, 'water the plants')
	first.close()
	const again = await openTab()
	expect(titles(again.tab)).toEqual(['Call mum', 'Water the plants'])
})

it('saves everything around a change the server refuses, which stays on the list in every tab', async () => {
	vi.spyOn(console, 'warn').mockImplementation(() => {})
	const server = fakeServer()
	const save = vi.mocked(appendEvents).getMockImplementation()
	let refusing = true
	vi.mocked(appendEvents).mockImplementation((async (call: { data: { events: NudgeEvent[] } }) =>
		refusing && JSON.stringify(call.data.events).includes('Call mum')
			? { ok: false, conflict: false, reason: 'No' }
			: save?.(call as never)) as unknown as typeof appendEvents)
	server.down = true
	const one = await openTab()
	for (const text of ['buy milk', 'call mum', 'water the plants']) await add(one.tab, text)
	const goalId = listGoals(one.tab.current.state)[1]?.id ?? ''
	await act(async () => void one.tab.current.dispatch({ type: 'agree', goalId }))
	const two = await openTab()

	server.down = false
	await tellTabs()
	for (const { tab } of [one, two]) {
		await until(() => expect(tab.current.status).toBe('problem'))
		expect(titles(tab).sort()).toEqual(['Buy milk', 'Call mum', 'Water the plants'])
		expect(tab.current.state.agreedId).toBe(goalId)
	}
	expect(onServer(server.list)).toEqual(['Buy milk', 'Water the plants'])
	await add(one.tab, 'post the letter')
	await until(() => expect(onServer(server.list)).toContain('Post the letter'))

	one.close()
	two.close()
	refusing = false
	const { tab } = await openTab()
	await until(() => expect(tab.current.status).toBe('saved'))
	expect(onServer(server.list)).toEqual([
		'Buy milk',
		'Water the plants',
		'Post the letter',
		'Call mum',
	])
	expect(replay(server.list).agreedId).toBe(goalId)
})

/** A server that won't take anything with `words` in it, until `refusing` is turned off. */
function pickyServer(words: string) {
	vi.spyOn(console, 'warn').mockImplementation(() => {})
	const server = Object.assign(fakeServer(), { refusing: true })
	const save = vi.mocked(appendEvents).getMockImplementation()
	vi.mocked(appendEvents).mockImplementation((async (call: { data: { events: NudgeEvent[] } }) =>
		server.refusing && JSON.stringify(call.data.events).includes(words)
			? { ok: false, conflict: false, reason: 'No' }
			: save?.(call as never)) as unknown as typeof appendEvents)
	return server
}

it('stops saying something could not be saved once another tab has saved it', async () => {
	const server = pickyServer('Call mum')
	const one = await openTab()
	const two = await openTab()
	await add(one.tab, 'call mum')
	await tellTabs()
	for (const { tab } of [one, two]) {
		await until(() => expect(tab.current.status).toBe('problem'))
		expect(tab.current.couldNotSave).toHaveLength(1)
	}
	server.refusing = false
	await act(async () => one.tab.current.tryAgain())
	await until(() => expect(one.tab.current.status).toBe('saved'))
	await tellTabs()
	expect(two.tab.current.status).toBe('saved')
	expect(two.tab.current.couldNotSave).toEqual([])
	expect(titles(two.tab)).toEqual(['Call mum'])
})

it('saves what comes after an order of the notes that the server would not take', async () => {
	const server = pickyServer('"arranged"')
	const { tab } = await openTab()
	await add(tab, 'buy milk')
	await add(tab, 'call mum')
	const shown = listGoals(tab.current.state).map(({ id }) => id)
	const [goalId = ''] = shown
	await act(async () => void tab.current.dispatch({ type: 'arrange', goalId, shown, to: 1 }))
	await act(async () => void tab.current.dispatch({ type: 'agree', goalId, among: shown }))
	await until(() => expect(replay(server.list).agreedId).toBe(goalId))
	expect(server.list.some(({ type }) => type === 'arranged')).toBe(false)
})

it('forgets what could not be saved when the list it was on is deleted or swapped', async () => {
	pickyServer('Call mum')
	const { tab } = await openTab()
	await add(tab, 'call mum')
	await until(() => expect(tab.current.couldNotSave).toHaveLength(1))
	// The new list can't be loaded yet, so nothing else can clear it.
	vi.mocked(loadJournal).mockReturnValue(new Promise(() => {}) as never)
	await act(() => leaveSpace(async () => ({ ok: true })))
	await tellTabs()
	expect(titles(tab)).toEqual([])
	expect(tab.current.couldNotSave).toEqual([])
})

it('a copy to keep has goals the server refused, but not a "Doing now" since replaced', async () => {
	vi.spyOn(console, 'warn').mockImplementation(() => {})
	const server = fakeServer()
	const save = vi.mocked(appendEvents).getMockImplementation()
	vi.mocked(appendEvents).mockImplementation((async (call: { data: { events: NudgeEvent[] } }) =>
		JSON.stringify(call.data.events).includes('Call mum')
			? { ok: false, conflict: false, reason: 'No' }
			: save?.(call as never)) as unknown as typeof appendEvents)
	const { tab } = await openTab()
	await add(tab, 'buy milk')
	await add(tab, 'call mum')
	await until(() => expect(tab.current.status).toBe('problem'))
	const [milk = '', mum = ''] = listGoals(tab.current.state).map((g) => g.id)
	await act(async () => void tab.current.dispatch({ type: 'agree', goalId: mum }))
	expect(onServer(server.list)).toEqual(['Buy milk'])
	const gathered = async () => {
		const all = await tab.current.gatherAll()
		const copy = replay(all?.events ?? [])
		const titles = listGoals(copy).map((g) => g.title)
		return { titles, doing: copy.agreedId, complete: all?.complete }
	}
	const titles = ['Buy milk', 'Call mum']
	server.down = true
	expect(await gathered()).toEqual({ titles, doing: mum, complete: false })
	server.down = false
	expect(await gathered()).toEqual({ titles, doing: mum, complete: true })

	// Another device picks something else later, before this one has heard of it.
	const later = new Date(Date.now() + 1000).toISOString()
	server.list.push({ id: 'elsewhere', at: later, type: 'agreed', goalId: milk })
	expect(await gathered()).toEqual({ titles, doing: milk, complete: true })
})

it('saves a lot of waiting changes in several goes, none bigger than the server takes', async () => {
	const server = fakeServer()
	server.down = true
	const first = await openTab()
	// As many goals as the box can make from ordinary letters, twice.
	for (const letters of ['ab', 'cd']) await add(first.tab, `${letters}\n`.repeat(1333))
	const shown = titles(first.tab)
	expect(shown).toHaveLength(2 * 2666)
	first.close()

	server.down = false
	vi.mocked(appendEvents).mockClear()
	const { tab } = await openTab()
	// Thousands of goals take a good part of a second to save, and longer on a busy computer.
	await until(() => expect(tab.current.status).toBe('saved'))
	expect(onServer(server.list)).toEqual(shown)
	const sizes = vi.mocked(appendEvents).mock.calls.map(([call]) => sizeOf(call.data.events))
	expect(sizes.length).toBeGreaterThan(1)
	expect(Math.max(...sizes)).toBeLessThanOrEqual(MAX_SAVE_BYTES)
}, 30_000)

it('asks once at each look about changes from a fast clock, however many, and saves them in time', async () => {
	vi.spyOn(console, 'warn').mockImplementation(() => {})
	const server = fakeServer()
	const save = vi.mocked(appendEvents).getMockImplementation()
	let now = new Date()
	vi.mocked(appendEvents).mockImplementation((async (call: { data: { events: NudgeEvent[] } }) => {
		const verdict = acceptBatch(server.list, call.data.events, now)
		return verdict.ok ? save?.(call as never) : { ...verdict, conflict: false }
	}) as unknown as typeof appendEvents)
	const day = 86_400_000
	const ahead = (events: NudgeEvent[]) =>
		events.map((e) => ({ ...e, at: new Date(Date.now() + day).toISOString() }))
	const letters = Array.from({ length: 60 }, (_, i) => `post letter ${i}`)
	const [milk] = dumps('buy milk')
	if (milk?.type !== 'dumped') throw new Error('No dump')
	const picked = { id: 'p', at: milk.at, type: 'agreed', goalId: milk.goals[0]?.id } as NudgeEvent
	// The clock was put right again half way through.
	const waiting = [...ahead(dumps(...letters)), milk, picked]
	writeOldCopy([], waiting)

	const { tab } = await openTab()
	await until(() => expect(tab.current.status).toBe('problem'))
	expect(server.list).toEqual([milk, picked])
	expect(titles(tab)).toHaveLength(61)

	vi.mocked(appendEvents).mockClear()
	vi.mocked(loadJournal).mockClear()
	const look = () => act(async () => void document.dispatchEvent(new Event('visibilitychange')))
	await look()
	await until(() => expect(tab.current.status).toBe('problem'))
	expect(appendEvents).toHaveBeenCalledTimes(1)
	expect(loadJournal).toHaveBeenCalledTimes(1)
	expect(titles(tab)).toHaveLength(61)

	now = new Date(Date.now() + day)
	await look()
	await until(() => expect(tab.current.status).toBe('saved'))
	expect(server.list).toEqual([milk, picked, ...waiting.slice(0, 60)])
	expect(titles(tab)).toHaveLength(61)
})

it('keeps unsaved goals on screen if storage is blocked part-way, even after an earlier delete', async () => {
	localStorage.setItem('nudge_cleared_v1', 'an earlier delete')
	vi.mocked(loadJournal).mockResolvedValue(saved([]))
	vi.mocked(appendEvents).mockRejectedValue(new Error('offline'))
	const { tab } = await openTab()
	await add(tab, 'call mum')
	vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
		throw new DOMException('No', 'SecurityError')
	})
	await add(tab, 'water the plants')
	expect(titles(tab)).toEqual(['Call mum', 'Water the plants'])
})

for (const how of ['deleted', 'linked'] as const) {
	it(`keeps a goal added in a tab on the version before this one, after the list was ${how}`, async () => {
		const old = dumps('call mum', 'buy milk')
		const unsaved = dumps('ring the dentist')
		const added = dumps('water the plants')
		writeOldCopy(old, unsaved)
		await leaveSpace(async () => ({ ok: true }), { takeUnsaved: how === 'linked' })
		// The old tab never heard, so it writes all it has over the top.
		writeOldCopy(old, [...unsaved, ...added])

		const server = fakeServer(how === 'linked' ? dumps('post the letter') : [])
		const { tab } = await openTab()
		const expected =
			how === 'linked'
				? ['Post the letter', 'Ring the dentist', 'Water the plants']
				: ['Water the plants']
		await until(() => expect(onServer(server.list)).toEqual(expected))
		expect(titles(tab)).toEqual(expected)
	})
}

for (const how of ['deleted', 'linked'] as const) {
	it(`puts back goals saved by the version before this one, if cookies are cleared after the list was ${how}`, async () => {
		const old = dumps('call mum')
		writeOldCopy(old, [])
		await leaveSpace(async () => ({ ok: true }), { takeUnsaved: how === 'linked' })
		// The old tab saved two more, then the cookies went, so the server has nothing.
		writeOldCopy([...old, ...dumps('water the plants', 'buy milk')], dumps('ring the dentist'))
		const server = fakeServer()
		const { tab } = await openTab()
		const expected = ['Water the plants', 'Buy milk', 'Ring the dentist']
		await until(() => expect(onServer(server.list)).toEqual(expected))
		expect(titles(tab)).toEqual(expected)
	})
}

for (const [first, second] of [
	['linked', 'linked'],
	['deleted', 'linked'],
	['linked', 'deleted'],
] as const) {
	it(`does not bring back saved goals from a tab on the version before this one, after the list was ${first}, then ${second}`, async () => {
		const old = dumps('call mum', 'buy milk')
		writeOldCopy(old, [])
		const server = fakeServer(old)
		for (const [how, goal] of [
			[first, 'post the letter'],
			[second, 'ring the dentist'],
		] as const) {
			await leaveSpace(async () => ({ ok: true }), { takeUnsaved: how === 'linked' })
			server.list = how === 'linked' ? dumps(goal) : []
			const { tab, close } = await openTab()
			await until(() => expect(tab.current.status).toBe('saved'))
			close()
		}
		// The old tab never heard about either, so it still has its first list.
		writeOldCopy([...old, ...dumps('water the plants')], [])
		const { tab } = await openTab()
		const expected =
			second === 'linked' ? ['Ring the dentist', 'Water the plants'] : ['Water the plants']
		await until(() => expect(onServer(server.list)).toEqual(expected))
		expect(titles(tab)).toEqual(expected)
	})
}

it('puts back the goals of an earlier list it was linked back to, if cookies are then cleared', async () => {
	const old = dumps('call mum', 'buy milk')
	writeOldCopy(old, [])
	const server = fakeServer()
	for (const list of [dumps('post the letter'), old]) {
		await leaveSpace(async () => ({ ok: true }), { takeUnsaved: true })
		server.list = list
		const { tab, close } = await openTab()
		await until(() => expect(tab.current.status).toBe('saved'))
		close()
	}
	// The old tab adds one and writes this browser's copy last. Then the cookies go.
	writeOldCopy([...old, ...dumps('water the plants')], [])
	server.list = []
	const { tab } = await openTab()
	const expected = ['Call mum', 'Buy milk', 'Water the plants']
	await until(() => expect(onServer(server.list)).toEqual(expected))
	expect(titles(tab)).toEqual(expected)
})

it('puts back a saved goal and its unsaved change in order, even if closed part-way', async () => {
	const server = fakeServer()
	await leaveSpace(async () => ({ ok: true }))
	server.list = dumps('call mum')
	const first = await openTab()
	server.down = true
	const goalId = listGoals(first.tab.current.state)[0]?.id ?? ''
	await act(async () => {
		const edit = { type: 'edit', goalId, title: 'Call mum tonight', patch: {} } as const
		first.tab.current.dispatch(edit)
	})
	first.close()
	writeOldCopy(server.list, [])
	server.list = []
	server.down = false
	server.saves = 0
	const second = await openTab()
	second.close()
	server.saves = Number.POSITIVE_INFINITY
	await openTab()
	await until(() => expect(onServer(server.list)).toEqual(['Call mum tonight']))
})

it('keeps a goal it shows from one tab on the version before this one when another writes over it', async () => {
	const server = fakeServer()
	server.down = true
	const { tab, close } = await openTab()
	writeOldCopy([], dumps('call mum'))
	await tellTabs()
	expect(titles(tab)).toEqual(['Call mum'])
	writeOldCopy([], dumps('water the plants'))
	await tellTabs()
	close()
	server.down = false
	await openTab()
	await until(() => expect(onServer(server.list).sort()).toEqual(['Call mum', 'Water the plants']))
})

for (const cleared of [false, true]) {
	it(`leaves goals the version before this one has saved when linking${cleared ? ', after an earlier delete' : ''}`, async () => {
		if (cleared) await leaveSpace(async () => ({ ok: true }))
		const server = fakeServer()
		server.down = true
		const { tab } = await openTab()
		const goal = dumps('call mum')
		// Seen here unsaved, then saved by the old tab.
		writeOldCopy([], goal)
		await tellTabs()
		writeOldCopy(goal, [])
		await tellTabs()
		await leaveSpace(
			async () => {
				server.list = dumps('post the letter')
				server.down = false
				return { ok: true }
			},
			{ takeUnsaved: true },
		)
		await tellTabs()
		await until(() => expect(tab.current.status).toBe('saved'))
		expect(titles(tab)).toEqual(['Post the letter'])
		expect(onServer(server.list)).toEqual(['Post the letter'])
	})
}

for (const open of [true, false]) {
	it(`keeps every goal when a tab on the version before this one writes a shorter list and cookies are cleared, ${open ? 'with this version open' : 'with no tab open'}`, async () => {
		const old = dumps('call mum')
		writeOldCopy(old, [])
		await leaveSpace(async () => ({ ok: true }))
		const server = fakeServer()
		const { tab, close } = await openTab()
		await add(tab, 'water the plants')
		await add(tab, 'buy milk')
		await until(() => expect(tab.current.status).toBe('saved'))
		if (!open) close()
		// The old tab never got those two, and has one more of its own.
		writeOldCopy([...old, ...dumps('post the letter')], [])
		if (open) {
			await tellTabs()
			close()
		}
		server.list = []
		const again = await openTab()
		const expected = ['Buy milk', 'Post the letter', 'Water the plants']
		await until(() => expect(onServer(server.list).sort()).toEqual(expected))
		expect(titles(again.tab).sort()).toEqual(expected)
	})
}

for (const storage of ['working', 'full'] as const) {
	it(`puts back saved goals from an old copy that says it is at the start, if the server is empty, storage ${storage}`, async () => {
		const list = dumps('call mum', 'buy milk')
		localStorage.setItem(
			'nudge_journal_v2',
			JSON.stringify({ seq: 0, confirmed: list, pending: [] }),
		)
		if (storage === 'full')
			vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
				throw new DOMException('No', 'QuotaExceededError')
			})
		const server = fakeServer()
		const { tab } = await openTab()
		await until(() => expect(onServer(server.list)).toEqual(['Call mum', 'Buy milk']))
		expect(titles(tab)).toEqual(['Call mum', 'Buy milk'])
	})
}

it('does not blank a tab on the version before this one while goals are put back', async () => {
	// The real server code, as what it answers that tab is what's tested here.
	const real = await vi.importActual<typeof import('@/server/journal')>('@/server/journal')
	vi.mocked(loadJournal).mockImplementation(real.loadJournal)
	vi.mocked(appendEvents).mockImplementation(real.appendEvents)
	const list = dumps('call mum', 'buy milk', 'post the letter')
	cookies.clear()
	await real.appendEvents({ data: { afterSeq: 0, events: list } })
	writeOldCopy(list, [])
	const { tab } = await openTab()
	await until(() => expect(titles(tab)).toHaveLength(3))

	// Cookies cleared, then a goal added in that tab. It saves the way that version does.
	cookies.clear()
	const old = { seq: list.length, confirmed: list, pending: dumps('water the plants') }
	const trySaving = async () => {
		const sent = await real.appendEvents({ data: { afterSeq: old.seq, events: old.pending } })
		expect(sent).toMatchObject({ ok: false, conflict: true })
		const fresh = await real.loadJournal({ data: { afterSeq: old.seq } })
		old.seq = fresh.seq
		old.confirmed = [...old.confirmed, ...fresh.events]
	}
	await trySaving()
	writeOldCopy(old.confirmed, old.pending)
	await tellTabs()
	await until(() => expect(tab.current.status).toBe('saved'))
	await trySaving()

	const all = ['Call mum', 'Buy milk', 'Post the letter', 'Water the plants']
	expect(titles(tab)).toEqual(all)
	// Replaying throws if it was sent a goal it already had, which is what left that tab blank.
	expect(onServer(old.confirmed)).toEqual(all)
})

it('opens the list saved by the version before this one unchanged, and keeps it from being written over', async () => {
	const list = dumps('call mum', 'buy milk')
	const unsaved = dumps('ring the dentist')
	writeOldCopy(list, unsaved)
	const server = fakeServer(list)
	server.down = true
	const { tab, close } = await openTab()
	expect(tab.current.events).toEqual([...list, ...unsaved])
	close()
	writeOldCopy([], [])
	const again = await openTab()
	expect(again.tab.current.events).toEqual([...list, ...unsaved])
})

it('leaves the whole list, unsaved goals too, where the version before this one looks', async () => {
	const server = fakeServer(dumps('call mum'))
	const { tab } = await openTab()
	server.down = true
	await add(tab, 'water the plants')
	const old = JSON.parse(localStorage.getItem('nudge_journal_v2') ?? '')
	expect(old.seq).toBe(1)
	expect(onServer(old.confirmed)).toEqual(['Call mum'])
	expect(onServer(old.pending)).toEqual(['Water the plants'])
})

for (const open of [true, false]) {
	it(`lets go of the list when a tab on the version before this one deletes it, ${open ? 'with this version open' : 'with no tab open'}`, async () => {
		const server = fakeServer(dumps('call mum'))
		const { tab, close } = await openTab()
		if (!open) close()
		server.list = []
		localStorage.removeItem('nudge_journal_v2')
		if (open) await tellTabs()
		const shown = open ? tab : (await openTab()).tab
		await until(() => expect(shown.current.status).toBe('saved'))
		expect(titles(shown)).toEqual([])
		expect(server.list).toEqual([])
	})
}

it('puts back a list it was linked back to while the release was undone, if cookies are then cleared', async () => {
	const old = dumps('call mum')
	writeOldCopy(old, [])
	const server = fakeServer()
	await leaveSpace(async () => ({ ok: true }), { takeUnsaved: true })
	server.list = dumps('post the letter')
	const { tab, close } = await openTab()
	await until(() => expect(titles(tab)).toEqual(['Post the letter']))
	close()
	writeOldCopy(old, [])
	server.list = []
	await openTab()
	await until(() => expect(onServer(server.list)).toEqual(['Post the letter', 'Call mum']))
})

it('keeps a goal from a tab on the version before this one that this one has written over', async () => {
	const server = fakeServer()
	server.down = true
	const { tab } = await openTab()
	await add(tab, 'call mum')
	const newValue = JSON.stringify({ seq: 0, confirmed: [], pending: dumps('water the plants') })
	const wrote = new StorageEvent('storage', { key: 'nudge_journal_v2', newValue })
	await act(async () => void window.dispatchEvent(wrote))
	expect(titles(tab).sort()).toEqual(['Call mum', 'Water the plants'])
})

it('keeps goals the server refused only because it now holds a different list of the same length', async () => {
	const server = fakeServer(dumps('call mum'))
	const { tab } = await openTab()
	server.down = true
	await add(tab, 'water the plants')
	// Cookies cleared, and an old tab saved its goal to the new list, which this tab has too.
	const other = dumps('post the letter')
	writeOldCopy(server.list, other)
	await tellTabs()
	server.list = other
	const save = vi.mocked(appendEvents).getMockImplementation()
	vi.mocked(appendEvents).mockImplementation((async (call: {
		data: { afterSeq: number; events: NudgeEvent[] }
	}) => {
		const twice = call.data.events.some((e) => server.list.some((held) => held.id === e.id))
		if (twice && call.data.afterSeq === server.list.length)
			return { ok: false, conflict: false, reason: 'A change was sent twice' }
		return save?.(call)
	}) as unknown as typeof appendEvents)
	server.down = false
	await add(tab, 'buy milk')
	const expected = ['Buy milk', 'Call mum', 'Post the letter', 'Water the plants']
	await until(() => expect(onServer(server.list).sort()).toEqual(expected))
	expect(titles(tab).sort()).toEqual(expected)
})

it('keeps an unsaved change made after a release was undone, then released again', async () => {
	await leaveSpace(async () => ({ ok: true }))
	const list = dumps('call mum')
	const goalId = listGoals(replay(list))[0]?.id ?? ''
	const edit = {
		id: 'edit',
		at: new Date().toISOString(),
		type: 'edited',
		goalId,
		title: 'Call mum tonight',
		patch: {},
	} as NudgeEvent
	writeOldCopy(list, [edit])
	const server = fakeServer(list)
	await openTab()
	await until(() => expect(onServer(server.list)).toEqual(['Call mum tonight']))
})

// Over and over with a slow server, as its answers can then come in any order.
it.each([0, ...Array.from({ length: 12 }, () => 12)])(
	'takes goals not yet saved along when linking to another list, %i ms away',
	async (lag) => {
		const server = fakeServer(dumps('call mum'))
		server.lag = lag
		const { tab } = await openTab()
		server.down = true
		await add(tab, 'water the plants')
		await leaveSpace(
			async () => {
				server.list = dumps('post the letter')
				server.down = false
				return { ok: true }
			},
			{ takeUnsaved: true },
		)
		await tellTabs()
		await until(() =>
			expect(onServer(server.list)).toEqual(['Post the letter', 'Water the plants']),
		)
		await until(() => expect(titles(tab)).toEqual(['Post the letter', 'Water the plants']))
	},
)

it('deletes what was there when asked, but not a goal added while it was deleting', async () => {
	const server = fakeServer(dumps('call mum'))
	const { tab } = await openTab()
	server.down = true
	await add(tab, 'buy milk')
	await leaveSpace(async () => {
		await add(tab, 'water the plants')
		server.list = []
		server.down = false
		return { ok: true }
	})
	await tellTabs()
	await until(() => expect(onServer(server.list)).toEqual(['Water the plants']))
	expect(titles(tab)).toEqual(['Water the plants'])
})

for (const storage of ['working', 'full'] as const) {
	it(`finishes putting back a long list after cookies are cleared, storage ${storage}`, async () => {
		const names = Array.from({ length: 120 }, (_, i) => `phone shop ${i + 1}`)
		const server = fakeServer(dumps(...names))
		const one = await openTab()
		const two = await openTab()
		if (storage === 'full')
			vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
				throw new DOMException('No', 'QuotaExceededError')
			})
		// Cookies cleared: a new, empty space. The first tab gets one batch back, then closes.
		server.list = []
		server.saves = 1
		await add(one.tab, 'call mum')
		await until(() => expect(server.list).toHaveLength(50))
		await until(() => expect(one.tab.current.status).toBe('offline'))
		one.close()

		server.saves = Number.POSITIVE_INFINITY
		await add(two.tab, 'water the plants')
		await until(() => expect(two.tab.current.status).toBe('saved'))
		const all = names.map((n) => `Phone${n.slice(5)}`)
		// With storage full, a goal only the closed tab held had nowhere to go.
		if (storage === 'working') all.push('Call mum')
		expect(onServer(server.list).sort()).toEqual([...all, 'Water the plants'].sort())
	})
}

it('reads the list once for a long run of unsaved changes from another tab, not once for each', async () => {
	const server = fakeServer()
	server.down = true
	const { tab } = await openTab()
	// Another tab puts back a long list: a key, and an event, for every change.
	const list = dumps(...Array.from({ length: 100 }, (_, i) => `phone shop ${i + 1}`))
	const reads = vi.spyOn(Storage.prototype, 'getItem')
	await act(async () => {
		for (const [n, event] of list.entries()) {
			const key = `nudge_unsaved_v1:${event.id}`
			localStorage.setItem(key, JSON.stringify({ n, event }))
			window.dispatchEvent(new StorageEvent('storage', { key }))
		}
	})
	await until(() => expect(titles(tab)).toHaveLength(100))
	// Once for each would be thousands.
	expect(reads.mock.calls.length).toBeLessThan(list.length * 10)
})

describe('another device saving first', () => {
	const WHY = 'The kitchen ceiling is dripping'
	/** A list on the server, open here, and then what another device saves to it. */
	async function crossed(others: (s: ReturnType<typeof session>, id: string) => void) {
		const s = session(new Date())
		s.dump('call the plumber')
		const server = fakeServer([...s.events])
		const { tab, close } = await openTab()
		await until(() => expect(tab.current.status).toBe('saved'))
		const { id } = s.goal('Call the plumber')
		others(s, id)
		server.list = [...s.events]
		const type = () =>
			act(
				async () =>
					void tab.current.dispatch({ type: 'edit', goalId: id, patch: { relevant: WHY } }),
			)
		return { server, tab, close, type }
	}

	it('puts what was typed here onto what took its place, and saves it', async () => {
		const { server, tab, type } = await crossed((s, goalId) =>
			s.run({ type: 'edit', goalId, kind: 'job', patch: {} }),
		)
		await type()
		await until(() => expect(tab.current.status).toBe('saved'))
		const [job] = listGoals(replay(server.list), ({ status }) => status === 'split')
		expect(job?.smart.relevant).toBe(WHY)
		expect(tab.current.leftOut).toEqual([])
	})

	it('shows it when there’s nowhere to put it, also on the next visit, until told', async () => {
		const { tab, close, type } = await crossed((s, goalId) => s.run({ type: 'remove', goalId }))
		await type()
		await until(() => expect(tab.current.leftOut).toHaveLength(1))
		expect(tab.current.leftOut[0]?.change.patch.relevant).toBe(WHY)
		close()

		const { tab: later } = await openTab()
		const [left] = later.current.leftOut
		expect(left?.change.patch.relevant).toBe(WHY)
		act(() => left && later.current.putAway(left))
		expect(later.current.leftOut).toEqual([])
		expect(localStorage.getItem('nudge_left_out_v1')).toBeNull()
	})

	it('lets go of it when everything is deleted', async () => {
		const { type, tab } = await crossed((s, goalId) => s.run({ type: 'remove', goalId }))
		await type()
		await until(() => expect(tab.current.leftOut).toHaveLength(1))
		await act(async () => void (await leaveSpace(async () => ({ ok: true }))))
		expect(localStorage.getItem('nudge_left_out_v1')).toBeNull()
	})
})
