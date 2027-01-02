import { act, cleanup } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { numbers } from '@/core/__tests__/devices'
import { calibrate } from '@/core/calibration'
import { toCheck } from '@/core/checking'
import { type Command, decide } from '@/core/decide'
import { isOpen, listGoals, replay } from '@/core/journal'
import type { Goal, NudgeEvent, NudgeState } from '@/core/types'
import { untangle } from '@/core/untangle'
import { standInLocks } from './__tests__/standInLocks'
import { startServer } from './__tests__/standInServer'
import { openTab, pass, sharedStorage } from './__tests__/tabs'
import { standsAlone } from './unsaved'

/**
 * Two tabs, each with its own code and memory, and another device, all changing the same things.
 * Nothing anyone typed goes missing unseen, even with no room left to store it.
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

const mine = (state: NudgeState) => listGoals(state, (goal) => isOpen(goal) && !goal.parentId)

const NAMES = ['Ring', 'Decorate the', 'Learn', 'Sort out the', 'Buy']
/** "Yes, that's right", to all of it. */
const yesTo = (goal: Goal, state: NudgeState): Command => ({
	type: 'confirm',
	each: toCheck(goal, state, new Date()).seen('all'),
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

/** Two tabs with the plumber on their list, as the server has it. */
async function twoTabs() {
	const server = startServer()
	phone(server, dump('call the plumber'))
	const shared = sharedStorage()
	const one = await openTab(shared)
	const two = await openTab(shared)
	return { server, ...shared, one, two, goalId: mine(one.now.journal.state)[0]?.id ?? '' }
}

it('with no room to store it, what’s typed in one tab on something taken off in the other is shown', async () => {
	const { server, room, one, two, goalId } = await twoTabs()
	server.isDown = true
	room.left = 0
	await one.run({ type: 'remove', goalId })
	await two.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	room.left = null
	// Long enough for each tab to store its own, and hear of the other's.
	await pass(2 * MINUTE)
	server.isDown = false
	await pass(5 * MINUTE)
	expect(mine(replay(server.list))).toEqual([])
	for (const tab of [one, two]) expect(tab.box()).toContain('The ceiling is dripping')
})

it('nor does one tab’s change go on top of the other’s unseen, and neither asks again after that', async () => {
	const { server, room, one, two, goalId } = await twoTabs()
	server.isDown = true
	room.left = 0
	await one.run(edit(goalId, { relevant: 'Mum asked me to' }))
	await two.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	room.left = null
	// Long enough for each tab to store its own, and hear of the other's.
	await pass(2 * MINUTE)
	server.isDown = false
	await pass(5 * MINUTE)
	const stays = replay(server.list).goals[goalId]?.smart.relevant
	const other = ['Mum asked me to', 'The ceiling is dripping'].find((each) => each !== stays)
	for (const tab of [one, two]) expect(tab.box()).toContain(`“${other}”. Now it’s “${stays}”`)
	await one.press('Leave it out')
	await pass(5 * MINUTE)
	for (const tab of [one, two]) expect(tab.box()).toBe('')
})

it('using words instead of others shows any newer ones from another tab first', async () => {
	const { server, one, two, goalId } = await twoTabs()
	phone(server, edit(goalId, { relevant: 'Mum asked me to' }))
	await one.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	expect(one.box()).toContain('Now it’s “The ceiling is dripping”')
	one.tab.isAsleep = true
	await two.run(edit(goalId, { relevant: 'The floor is wet' }))
	await one.press('Use this instead')
	expect(replay(server.list).goals[goalId]?.smart.relevant).toBe('The floor is wet')
	expect(one.box()).toContain('This has just changed on another device or tab. Is it right now?')
	expect(one.box()).toContain('Now it’s “The floor is wet”')
	await one.press('Use this instead')
	expect(replay(server.list).goals[goalId]?.smart.relevant).toBe('Mum asked me to')
	expect(one.box()).toBe('')
})

/** What a tab on the live version stores once it has saved `list`, with `gone` no longer waiting. */
function oldTabSaved(server: ReturnType<typeof startServer>, gone: string[]) {
	const copy = { mark: null, shared: true, seq: server.list.length, confirmed: server.list }
	localStorage.setItem('nudge_copy_v3', JSON.stringify(copy))
	for (const key of gone) localStorage.removeItem(key)
}
const unsavedKeys = () =>
	Object.keys(localStorage).filter((key) => key.startsWith('nudge_unsaved_v1:'))

it('what a tab on the version before this one dropped is shown', async () => {
	const { server, one, two, goalId } = await twoTabs()
	two.close()
	server.isDown = true
	await one.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	phone(server, { type: 'remove', goalId })
	// It hears of that first, and drops what no longer fits.
	oldTabSaved(server, unsavedKeys())
	server.isDown = false
	await pass(5 * MINUTE)
	expect(one.box()).toContain('The ceiling is dripping')
})

it('and so is what it saved another change on top of', async () => {
	const { server, one, two, goalId } = await twoTabs()
	two.close()
	server.isDown = true
	await one.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	phone(server, edit(goalId, { relevant: 'Mum asked me to' }))
	const [key = ''] = unsavedKeys()
	server.list = [...server.list, JSON.parse(localStorage.getItem(key) ?? '').event]
	oldTabSaved(server, [key])
	server.isDown = false
	await pass(5 * MINUTE)
	expect(one.box()).toContain('“Mum asked me to”. Now it’s “The ceiling is dripping”')
})

it('what’s left out stays so, even when storage won’t let go of it', async () => {
	const { server, room, one, goalId } = await twoTabs()
	for (const part of ['relevant', 'measurable']) {
		phone(server, edit(goalId, { [part]: `Theirs, ${part}` }))
		await one.run(edit(goalId, { [part]: `Mine, ${part}` }))
	}
	expect(one.now.journal.leftOut).toHaveLength(2)
	room.left = Number.NEGATIVE_INFINITY
	await one.press('Leave it out')
	await pass(2 * MINUTE)
	expect(one.now.journal.leftOut).toHaveLength(1)
	room.left = null
	await pass(2 * MINUTE)
	expect(JSON.parse(localStorage.getItem('nudge_left_out_v1') ?? '')).toHaveLength(1)
})

it('something made later that would have room waits for what it’s about', async () => {
	const { server, room, one, two } = await twoTabs()
	server.isDown = true
	room.left = 270
	await one.run(dump('buy milk'))
	const milk = mine(one.now.journal.state).find(({ title }) => title === 'Buy milk')
	await one.run(edit(milk?.id ?? '', { relevant: 'We’re out' }))
	// On its own, it would stay in storage for good if this page were closed, and nobody would see it.
	expect(unsavedKeys()).toEqual([])
	expect(one.now.journal.isOnlyOnPage).toBe(true)
	room.left = null
	await pass(2 * MINUTE)
	expect(unsavedKeys()).toHaveLength(2)
	expect(mine(two.now.journal.state).map(({ smart }) => smart.relevant)).toContain('We’re out')
})

it('words that had no room don’t go over newer ones that did, in a tab opened later', async () => {
	const { server, room, one, two, goalId, ...shared } = await twoTabs()
	server.isDown = true
	room.left = 400
	await one.run(edit(goalId, { relevant: 'The ceiling is dripping. '.repeat(20).trim() }))
	expect(unsavedKeys()).toHaveLength(0)
	await one.run(edit(goalId, { relevant: 'The floor is wet' }))
	expect(unsavedKeys()).toHaveLength(1)
	room.left = null
	await pass(2 * MINUTE)
	expect(unsavedKeys()).toHaveLength(2)
	one.close()
	two.close()
	const later = await openTab({ room, ...shared })
	expect(mine(later.now.journal.state)[0]?.smart.relevant).toBe('The floor is wet')
})

it('a change in two parts, with room for only one, isn’t two things in another tab', async () => {
	const { server, room, one, two, goalId } = await twoTabs()
	server.isDown = true
	room.left = Number(process.env.ROOM ?? 400)
	await one.run({ type: 'edit', goalId, patch: {}, kind: 'goal' })
	expect(mine(two.now.journal.state)).toHaveLength(1)
	expect(one.now.journal.isOnlyOnPage).toBe(true)
	room.left = null
	await pass(2 * MINUTE)
	expect(mine(two.now.journal.state)).toMatchObject([{ kind: 'goal' }])
})

it('says when something is only on this page, and not once it’s stored or saved', async () => {
	const { server, room, one, two, goalId } = await twoTabs()
	room.left = 0
	server.isDown = true
	await one.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	expect([one, two].map(({ now }) => now.journal.isOnlyOnPage)).toEqual([true, false])
	room.left = null
	await pass(MINUTE + 1000)
	expect(one.now.journal.isOnlyOnPage).toBe(false)
	room.left = 0
	await one.run(edit(goalId, { measurable: 'The tap is dry' }))
	expect(one.now.journal.isOnlyOnPage).toBe(true)
	server.isDown = false
	await pass(3 * MINUTE)
	expect(one.now.journal).toMatchObject({ status: 'saved', isOnlyOnPage: false })
})

it('a tab that hasn’t heard something went doesn’t put away the words that went with it', async () => {
	const { server, room, one, two, goalId } = await twoTabs()
	server.isDown = true
	await two.run(edit(goalId, { relevant: 'The ceiling is dripping' }))
	room.left = 0
	await one.run({ type: 'remove', goalId })
	two.tab.isAsleep = true
	phone(server, edit(goalId, { measurable: 'The tap is dry' }))
	room.left = 400
	server.isDown = false
	await pass(3 * MINUTE)
	await two.wake()
	room.left = null
	await pass(3 * MINUTE)
	expect(one.box()).toContain('The tap is dry')
})

/** A list that's been on another phone all along. */
function anotherList(...commands: ((goalId: string) => Command)[]) {
	const other = { list: [] as NudgeEvent[] } as ReturnType<typeof startServer>
	phone(other, dump('paint the fence'))
	const goalId = mine(replay(other.list))[0]?.id ?? ''
	for (const command of commands) phone(other, command(goalId))
	return { list: other.list, goalId }
}
const whyIs = (words: string) => (id: string) => edit(id, { relevant: words })

it.each([
	['the same words again', ['same', 'other', 'same']],
	['newer words each time', ['one', 'two', 'three', 'four', 'five', 'six']],
])(
	'linking leaves nothing of the old list behind, and no box about the new one: %s',
	async (_, said) => {
		const { server, room, one, two, goalId, ...shared } = await twoTabs()
		// This clock is a day ahead, so what's changed here is refused.
		server.ahead = 24 * 60 * MINUTE
		await one.run(edit(goalId, { relevant: 'An old reason' }))
		phone(server, dump('buy eggs'))
		await pass(3 * MINUTE)
		await one.run(edit(goalId, { measurable: 'An old sign' }))
		await one.run(dump('water the plants'))
		expect(one.now.journal.goesIfLinked()).toEqual(['Call the plumber'])

		const other = anotherList(...said.map(whyIs))
		await one.leave('link', () => Object.assign(server, { list: other.list, ahead: 0 }))
		// The page opens afresh then.
		one.close()
		const again = await openTab({ room, ...shared })
		await pass(5 * MINUTE)
		const saved = replay(server.list)
		expect(saved.goals[other.goalId]?.smart.relevant).toBe(said.at(-1))
		expect(mine(saved).map(({ title }) => title)).toEqual(['Paint the fence', 'Water the plants'])
		for (const tab of [again, two]) {
			expect(tab.box()).toBe('')
			expect(mine(tab.now.journal.state)).toHaveLength(2)
		}
		expect(unsavedKeys()).toEqual([])
		expect(JSON.stringify(localStorage)).not.toContain('An old')
	},
)

it('linking is heard in every tab, even with storage full', async () => {
	const { server, room, one, two } = await twoTabs()
	room.left = 0
	const other = anotherList()
	await one.leave('link', () => Object.assign(server, { list: other.list }))
	await pass(MINUTE)
	for (const { now } of [one, two])
		expect(mine(now.journal.state).map(({ title }) => title)).toEqual(['Paint the fence'])
})

it('a change left behind on an old list by the version before this one is cleared away', async () => {
	const { server, room, one, two, goalId, ...shared } = await twoTabs()
	const [event] = [{ id: 'stray', at: new Date().toISOString(), type: 'removed', goalId: 'old' }]
	localStorage.setItem('nudge_unsaved_v1:stray', JSON.stringify({ n: 1, event, had: 1 }))
	await openTab({ room, ...shared })
	await pass(MINUTE)
	expect(unsavedKeys()).toEqual([])
	expect(server.list).toHaveLength(1)
	expect(mine(one.now.journal.state)[0]?.id).toBe(goalId)
	two.close()
})

const SEEDS = Number(process.env.SEEDS ?? 40)
const FROM = Number(process.env.FROM ?? 0)
/** With ROOMY set, storage never fills up, so that what's only lost without room can be told apart. */
const IS_ROOMY = Boolean(process.env.ROOMY)
/** Each of these lost something, or never stopped asking, before a part of the rules was put right. */
const ONCE_LOST = [
	1040, 80271, 110131, 1000422, 2000352, 3000257, 3000426, 3000499, 5000118, 5400084, 7100095,
	8100018, 8300464, 9900625,
]
const RENAMING_ONCE_LOST = [
	17, 77, 147, 20103, 50178, 200270, 400420, 600485, 600567, 600623, 600745, 700344, 1300386,
	1400261, 1500563, 2200237, 3000426, 3000481, 3000739,
]
/** Every `w1x` in it. Each is typed once only. */
const words = (what: unknown) => new Set(JSON.stringify(what ?? '').match(/w\d+x/g) ?? [])
const onShow = (state: NudgeState) =>
	words(
		listGoals(state, ({ status, isUndone }) => status !== 'removed' && !isUndone).map(
			({ title, smart, pace }) => [title, smart, pace],
		),
	)

describe.each([
	['random changes and presses lose nothing', null],
	['nor does linking to other lists and deleting them, beyond what was said', 'moving'],
	['nor do new names that make it another kind of thing, with a yes or an undo', 'renaming'],
] as const)('%s', (_, also) => {
	const isMoving = also === 'moving'
	it.each([0, 1, 2, 3])('part %i', { timeout: 240_000 }, async (part) => {
		const lost: string[] = []
		const seeds = [
			...ONCE_LOST.filter((_, i) => i % 4 === part),
			...(also === 'renaming' ? RENAMING_ONCE_LOST.filter((_, i) => i % 4 === part) : []),
			...Array.from({ length: SEEDS }, (_, i) => FROM + part * SEEDS + i + 1),
		]
		for (const seed of seeds) {
			const random = numbers(seed * 104729)
			const forNames = numbers(seed * 15485863)
			// How long it waits to try again, so that a failure can be looked into.
			vi.spyOn(Math, 'random').mockImplementation(numbers(seed))
			// Nor are the ids the same each time otherwise, and some things go by their order.
			const forIds = numbers(seed * 6271)
			const some = () =>
				Math.floor(forIds() * 2 ** 32)
					.toString(16)
					.padStart(8, '0')
			vi.spyOn(crypto, 'randomUUID').mockImplementation(
				() => `${some()}-0000-4000-8000-${some()}0000`,
			)
			const oneOf = <T,>(all: readonly T[]) => all[Math.floor(random() * all.length)] as T
			cleanup()
			// Nothing from the last one goes on into this.
			vi.clearAllTimers()
			localStorage.clear()
			const shared = sharedStorage()
			const { room } = shared
			const server = startServer()
			if (random() < 0.8) phone(server, dump('call the plumber\nget fit'))
			const tabs = [await openTab(shared), await openTab(shared)]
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
				if (also === 'renaming' && forNames() < 0.6) {
					if (forNames() < 0.25) return yesTo(goal, state)
					// Each sounds like another kind of thing, so it often becomes a new goal.
					const title = `${oneOf(NAMES)} ${word()}`
					return { ...it, title, patch: forNames() < 0.2 ? { relevant: `It’s ${word()}` } : {} }
				}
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
			const here = async (pick: (state: NudgeState) => Command | null) => {
				const tab = oneOf(tabs)
				// They can't change what's on a page without it hearing what the other has done.
				await tab.wake()
				const { journal } = tab.now
				const command = pick(journal.stateNow())
				await does(command, journal.stateNow, () => command && journal.dispatch(command))
			}
			const there = (pick: (state: NudgeState) => Command | null) => {
				const now = () => replay(server.list)
				const command = pick(now())
				return does(command, now, () => command && phone(server, command))
			}
			/** The same with a way back, or takes the last one back. */
			const renames = async () => {
				const tab = oneOf(tabs)
				await tab.wake()
				const { journal, undoing } = tab.now
				if (undoing.slip) {
					const before = onShow(journal.stateNow())
					await act(async () => void undoing.undo())
					// They see what goes. What can't go back is in the box.
					const after = onShow(journal.stateNow())
					for (const each of before) if (!after.has(each)) meant.add(each)
					return look('an undo')
				}
				const command = aChange(journal.stateNow())
				if (command?.type !== 'edit') return
				await does(command, journal.stateNow, () =>
					undoing.undoably(command.goalId, () => undoing.dispatch(command)),
				)
			}
			// Its own numbers, so that the rest of each history stays as it was.
			const forMoves = numbers(seed * 7919)
			/** Links this browser to another list, or deletes this one. */
			const moves = async () => {
				// What a tab had no room to store, no other can tell them of. It asks to be kept open.
				if (tabs.some(({ now: { journal: j } }) => j.isOnlyOnPage || j.isLeftOutOnPage)) return
				const tab = tabs[forMoves() < 0.5 ? 0 : 1]
				if (!tab) return
				await tab.wake()
				const isLink = forMoves() < 0.7
				const isTold = tab.now.journal.goesIfLinked().length > 0
				const isNotSaved = ({ id }: NudgeEvent) => !server.list.some((e) => e.id === id)
				const comesAlong = words(standsAlone(tab.now.journal.eventsNow().filter(isNotSaved)))
				const isSaved = onShow(replay(server.list))
				for (const each of typed)
					if (!isLink || isSaved.has(each) || (isTold && !comesAlong.has(each))) meant.add(each)
				Object.assign(server, { isDown: false, losesAnswers: false })
				const { list } = anotherList(whyIs(`It’s ${word()}`))
				await tab.leave(isLink ? 'link' : 'delete', () => {
					server.list = isLink ? list : []
				})
				if (!isLink) meant.add(`w${typed.size}x`)
				look('moving to another list')
			}
			const look = (when: string, isOver = false) => {
				const found = new Set([
					...onShow(replay(server.list)),
					...tabs.flatMap(({ now, keptNow }) => [
						...onShow(now.journal.stateNow()),
						...words(now.journal.leftOut),
						...words(keptNow()),
					]),
					// What's only in storage is shown within a minute, or once the server can be reached.
					...words(isOver ? [] : Object.values(localStorage)),
				])
				for (const each of typed) {
					if (meant.has(each) || found.has(each)) continue
					meant.add(each)
					lost.push(`history ${seed}: ${each} went after ${when}`)
				}
			}

			for (let i = 0; i < 22; i++) {
				if (isMoving && forMoves() < 0.08) await moves()
				if (also === 'renaming' && forNames() < 0.35) await renames()
				const what = random()
				if (what < 0.3) await here(aChange)
				else if (what < 0.4) await here(anEnd)
				else if (what < 0.52) await there(aChange)
				else if (what < 0.6) await there(anEnd)
				else if (what < 0.67) await here(() => dump('call the plumber'))
				else if (what < 0.75) server.isDown = !server.isDown
				else if (what < 0.84) {
					const left = oneOf([null, 0, 250, 600, 1500])
					room.left = IS_ROOMY ? null : left
				} else if (what < 0.87) server.losesAnswers = !server.losesAnswers
				else if (what < 0.91) oneOf(tabs).tab.isAsleep = true
				else if (what < 0.94) {
					const closing = oneOf(tabs)
					const { journal } = closing.now
					// It asks to be kept open while there's something only it has.
					if (journal.isOnlyOnPage || journal.isLeftOutOnPage) continue
					for (const each of words(closing.keptNow())) meant.add(each)
					closing.close()
					tabs[tabs.indexOf(closing)] = await openTab(shared)
				} else await pass(oneOf([5000, 3 * MINUTE]))
				await pass(100)
				look('a change')

				const tab = oneOf(tabs)
				const buttons = tab.buttons()
				if (!buttons.length || random() < 0.4) continue
				const button = oneOf([...buttons, ...buttons.slice(0, 1)])
				const isLeft = button.textContent === 'Leave it out'
				const shown = isLeft
					? tab.now.changing.stillOut[0]
					: tab.box().match(/Now it’s “[^”]*”|“[^”]*” would go|no place for it: .*/g)
				for (const each of words(shown)) meant.add(each)
				await act(async () => button.click())
				look(`“${button.textContent}”`)
			}
			room.left = null
			Object.assign(server, { isDown: false, losesAnswers: false })
			for (const tab of tabs) {
				await tab.wake()
				await act(async () => tab.now.journal.tryAgain())
			}
			await pass(5 * MINUTE)
			look('all was saved', true)
			expect(unsavedKeys(), `history ${seed}`).toEqual([])
			for (const { now } of tabs) expect(now.journal.status, `history ${seed}`).toBe('saved')
			vi.mocked(Storage.prototype.setItem).mockRestore()
			vi.mocked(Storage.prototype.removeItem).mockRestore()
			vi.mocked(window.addEventListener).mockRestore()
			vi.mocked(window.removeEventListener).mockRestore()
		}
		expect(lost).toEqual([])
	})
})
