import { describe, expect, it } from 'vitest'
import { calibrate } from '@/core/calibration'
import { type Command, decide } from '@/core/decide'
import { listGoals, replay } from '@/core/journal'
import type { NudgeEvent } from '@/core/types'
import { untangle } from '@/core/untangle'
import { type Group, type Here, putTogether, type Stored } from './putTogether'

const now = new Date('2026-11-05T10:00:00.000Z')
let made = 0
/** What a command adds to a list. */
function change(list: NudgeEvent[], command: Command): NudgeEvent[] {
	const state = replay(list)
	const newId = () => `id${++made}`
	const decision = decide(state, command, { now, newId, calibration: calibrate(state) })
	if (!decision.ok) throw new Error(decision.message)
	return decision.events
}
const dump = (text: string): Command => ({ type: 'dump', text, drafts: untangle(text, { now }) })
const why = (goalId: string, relevant: string): Command => ({
	...{ type: 'edit', goalId, patch: { relevant } },
})
const idOf = (list: NudgeEvent[], title: string) =>
	listGoals(replay(list)).find((goal) => goal.title === title)?.id ?? ''

/** A list with the plumber on it, and then milk. */
const plumber = change([], dump('call the plumber'))
const list = [...plumber, ...change(plumber, dump('buy milk'))]
const plumberId = idOf(list, 'Call the plumber')
const milkId = idOf(list, 'Buy milk')
const last = (events: NudgeEvent[]) => events.at(-1)?.id ?? null

/** What a tab has, with everything unsaved put right with all of its list, unless it says. */
const here = (confirmed: NudgeEvent[], pending: NudgeEvent[] = [], more = {}): Here => ({
	...{ seq: confirmed.length, confirmed, pending, mark: 'this list', wrote: null },
	rightTo: new Map(pending.map(({ id }) => [id, last(confirmed)])),
	onlyHere: new Set(),
	...more,
})
const stored = (confirmed: NudgeEvent[], pending: NudgeEvent[] = [], more = {}): Stored => ({
	...here(confirmed, pending),
	...{ putRight: new Set<string>(), letGo: new Map() },
	...more,
})
const fromServer = (confirmed: NudgeEvent[], left: NudgeEvent[] = []) => ({
	...{ seq: confirmed.length, confirmed, left },
})
const go = (...[mine, theirs, server]: [Here, Stored, ReturnType<typeof fromServer>?]) =>
	putTogether(mine, theirs, new Map(), { now, newId: () => `id${++made}` }, server)
/** What's typed about the plumber, where it ends up. */
const saidOf = ({ next }: ReturnType<typeof putTogether>) =>
	replay([...next.confirmed, ...next.pending]).goals[plumberId]?.smart.relevant
const ids = (events: NudgeEvent[]) => events.map(({ id }) => id)

describe('every unsaved change goes in one group', () => {
	const [typed] = change(list, why(plumberId, 'The ceiling is dripping')) as [NudgeEvent]
	const [aboutMilk] = change(list, why(milkId, 'For the cat')) as [NudgeEvent]
	const [added] = change(list, dump('water the plants')) as [NudgeEvent]
	const from = (rightTo: string | null | undefined) => ({
		rightTo: new Map([[aboutMilk.id, rightTo]]),
	})
	const never = { letGo: new Map([[typed.id, 'never']]) }

	type Row = [string, NudgeEvent, Group, { stays: boolean }, Parameters<typeof go>]
	const stays = { stays: true }
	const goes = { stays: false }
	it.each<Row>([
		['it’s here, and stored', typed, 'mine', stays, [here(list, [typed]), stored(list, [typed])]],
		[
			'it’s here, with no room to store it',
			typed,
			'mine',
			stays,
			[here(list, [typed]), stored(list)],
		],
		['only another tab has it', typed, 'another tab’s', stays, [here(list), stored(list, [typed])]],
		[
			'another tab has it, new on the list',
			added,
			'another tab’s',
			stays,
			[here(plumber), stored(plumber, [added]), fromServer(plumber)],
		],
		[
			'it’s about something not heard of yet',
			aboutMilk,
			'waiting',
			goes,
			[here(plumber), stored(plumber, [aboutMilk], from(last(list)))],
		],
		[
			'the same, and the server has only what the other tab had',
			aboutMilk,
			'waiting',
			goes,
			[here(plumber), stored(plumber, [aboutMilk]), fromServer(plumber)],
		],
		[
			'it was made on a list that isn’t this one',
			aboutMilk,
			'not for this list',
			goes,
			[here(plumber), stored(plumber, [aboutMilk], from('elsewhere')), fromServer(plumber)],
		],
		[
			'an old tab left it behind, and doesn’t say where it was made',
			aboutMilk,
			'not for this list',
			goes,
			[here(plumber), stored(plumber, [aboutMilk], from(undefined)), fromServer(plumber)],
		],
		[
			'another tab got it saved',
			typed,
			'saved',
			goes,
			[here(list, [typed]), stored([...list, typed], [])],
		],
		[
			'the server has it, though its answer never came',
			typed,
			'saved',
			goes,
			[here(list, [typed]), stored(list, [typed]), fromServer([...list, typed])],
		],
		['it was let go', typed, 'let go', goes, [here(list, [typed]), stored(list, [typed], never)]],
		[
			'this browser has moved to another list',
			typed,
			'not for this list',
			goes,
			[here(list, [typed]), stored([], [], { mark: 'another list' })],
		],
		[
			'it has moved, and this needs nothing from the old list',
			added,
			'mine',
			stays,
			[here(list, [added]), stored([], [], { mark: 'another list' })],
		],
	])('%s', (_, event, group, { stays }, given) => {
		const { groups, next, letGo } = go(...given)
		expect(groups.get(event.id)).toBe(group)
		expect(ids(next.pending).includes(event.id)).toBe(stays)
		expect(letGo.includes(event.id)).toBe(group === 'not for this list')
	})
})

describe('a change is compared with what was saved since it was put right, and nothing else', () => {
	const [mine] = change(list, why(plumberId, 'The ceiling is dripping')) as [NudgeEvent]
	const [theirs] = change(list, why(plumberId, 'Mum asked me to')) as [NudgeEvent]
	const further = [...list, theirs]
	const shown = [{ change: { patch: { relevant: 'Mum asked me to' } }, goalId: plumberId }]
	const behind = { rightTo: new Map([[mine.id, last(list)]]) }

	it('when the server has more', () => {
		const result = go(here(list, [mine]), stored(list, [mine]), fromServer(further))
		expect(result.leftOut).toMatchObject(shown)
		expect(saidOf(result)).toBe('The ceiling is dripping')
		expect(result.next.rightTo.get(mine.id)).toBe(theirs.id)
		expect(result.hasPutRight).toBe(true)
	})

	it('when another tab stored more, but there had been no room for this', () => {
		expect(go(here(list, [mine]), stored(further)).leftOut).toMatchObject(shown)
	})

	it('not when that tab has put it right already', () => {
		const done = { ...behind, putRight: new Set([mine.id]) }
		const result = go(here(list, [mine]), stored(further, [mine], done))
		expect(result).toMatchObject({ leftOut: [], hasPutRight: false })
		expect(saidOf(result)).toBe('The ceiling is dripping')
	})

	it('but always when that was an old tab, even if it saved it', () => {
		const old = { ...behind, putRight: null }
		expect(go(here(list, [mine]), stored(further, [mine], old)).leftOut).toMatchObject(shown)
		const saved = stored([...further, mine], [], old)
		expect(go(here(list, [mine]), saved).leftOut).toMatchObject(shown)
	})

	it('when another tab made one with less of the list than this one has', () => {
		const result = go(here(further), stored(further, [mine], behind))
		expect(result.leftOut).toMatchObject(shown)
		expect(ids(result.next.pending)).toEqual([mine.id])
	})

	it('when neither tab could see the other’s', () => {
		const unseen = { onlyHere: new Set([theirs.id]) }
		const result = go(here(list, [theirs], unseen), stored(list, [mine]))
		expect(result.leftOut).toHaveLength(1)
		expect(ids(result.next.pending).sort()).toEqual([mine.id, theirs.id].sort())
	})

	it('not when the other tab could see this one’s', () => {
		const result = go(here(list, [theirs]), stored(list, [theirs, mine]))
		expect(result).toMatchObject({ leftOut: [], hasPutRight: false })
		expect(saidOf(result)).toBe('The ceiling is dripping')
	})

	it('later, if it was made on more of the list than this tab has heard of', () => {
		const typed = change(list, why(plumberId, 'The ceiling is dripping'))
		const ahead = { rightTo: new Map(typed.map(({ id }) => [id, last(list)])) }
		const { next } = go(here(plumber), stored(plumber, typed, ahead))
		expect(ids(next.pending)).toEqual(ids(typed))
		expect([...next.rightTo.values()]).toEqual([last(list)])
	})

	it('never by a place on another list, however long that is', () => {
		const other = ['one', 'two', 'three'].reduce((all, words) => {
			const on = all.length ? all : change([], dump('paint the fence'))
			return [...on, ...change(on, why(idOf(on, 'Paint the fence'), words))]
		}, [] as NudgeEvent[])
		// Both changes come from the old list, and it has gone.
		const strays = stored(other, [mine, theirs], {
			rightTo: new Map([
				[mine.id, last(list)],
				[theirs.id, undefined],
			]),
		})
		const result = go(here(other), strays, fromServer(other))
		expect(result).toMatchObject({ leftOut: [], hasPutRight: false })
		expect(result.next.pending).toEqual([])
		expect(result.letGo.sort()).toEqual([mine.id, theirs.id].sort())
	})

	it('one that needed something another tab let go of goes back where it can, if nobody else knew of it', () => {
		const moved = change(list, { type: 'edit', goalId: plumberId, patch: {}, kind: 'goal' })
		const newId = idOf([...list, ...moved], 'Call the plumber')
		const after = change([...list, ...moved], why(newId, 'The ceiling is dripping'))
		const result = go(
			here(list, [...moved, ...after], { onlyHere: new Set(ids(after)) }),
			stored(list, [], { letGo: new Map(ids(moved).map((id) => [id, 'never'])) }),
		)
		expect(JSON.stringify(result.next.pending)).toContain('The ceiling is dripping')
		expect(result.letGo).toEqual(ids(after))
	})
})

describe('the list itself', () => {
	it('goes back whole when the server has lost it, along with what was left on it before', () => {
		const added = change(list, dump('water the plants'))
		const left = change([], dump('post the letter'))
		const result = go(here(list, added), stored(list, added), fromServer([], left))
		expect(ids(result.next.pending)).toEqual(ids([...list, ...added, ...left]))
		expect(result.leftOut).toEqual([])
	})

	it('isn’t taken from storage if it’s an old one there was no room to replace', () => {
		const gone = here(plumber, [], { wrote: list.length })
		expect(go(gone, stored(list)).next.confirmed).toBe(plumber)
		expect(go({ ...gone, wrote: null }, stored(list)).next.confirmed).toBe(list)
	})

	it('stays if storage can’t be read any more', () => {
		const mine = change(list, dump('water the plants'))
		const nothing = stored([], [], { mark: undefined, putRight: null })
		expect(go(here(list, mine), nothing)).toMatchObject({
			...{ isOtherList: false, next: { mark: 'this list', confirmed: list, pending: mine } },
		})
	})
})

it('two tabs that each make another kind of thing of the same one leave nothing waiting, and nothing unsaid', () => {
	const named = (title: string): Command => ({ type: 'edit', goalId: plumberId, patch: {}, title })
	const one = change(list, named('Decorate the hall'))
	const two = change(list, named('Learn about damp'))
	const added = two.flatMap((event) => (event.type === 'dumped' ? event.goals : []))[0]?.id ?? ''
	two.push(...change([...list, ...two], why(added, 'The ceiling is dripping')))
	// There was no room for the first tab's until now.
	const mine = here(list, one, { onlyHere: new Set(ids(one)) })
	const { next, groups, leftOut, letGo } = go(mine, stored(list, two))
	expect(two.map(({ id }) => groups.get(id))).toEqual(two.map(() => 'another tab’s'))
	const pending = new Set(ids(next.pending))
	expect(two.filter(({ id }) => !pending.has(id) && !letGo.includes(id))).toEqual([])
	const all = JSON.stringify([listGoals(replay([...next.confirmed, ...next.pending])), leftOut])
	for (const words of ['Decorate the hall', 'Learn about damp', 'The ceiling is dripping'])
		expect(all).toContain(words)
})

describe('with no room in storage, nothing is lost by the order things got saved in', () => {
	const other = [...list, ...change(list, why(milkId, 'For the cat'))]
	const allOf = ({ next, leftOut }: ReturnType<typeof putTogether>) =>
		JSON.stringify([listGoals(replay([...next.confirmed, ...next.pending])), leftOut])

	it('what stood here is told, when it was saved ahead of something that was under it', () => {
		const theirs = change(list, why(plumberId, 'It’s noisy'))
		const mine = change(list, why(plumberId, 'The ceiling is dripping'))
		const both = [...theirs, ...mine]
		const result = go(here(list, both), stored(list, both), fromServer([...list, ...mine]))
		expect(saidOf(result)).toBe('It’s noisy')
		expect(result.leftOut[0]?.change.patch).toEqual({ relevant: 'The ceiling is dripping' })
	})

	it('what’s saved further on than the news isn’t taken for being gone back on', () => {
		const first = [...list, ...change(list, why(plumberId, 'It’s noisy'))]
		const saved = change(first, why(plumberId, 'The ceiling is dripping'))
		const waiting = change([...first, ...saved], dump('water the plants'))
		const later = change([...first, ...saved], dump('post the letter'))
		const news = change(first, why(milkId, 'For the cat'))
		const pending = [...saved, ...waiting, ...later]
		const rightTo = new Map(pending.map(({ id }) => [id, last(first)]))
		for (const id of ids(later)) rightTo.set(id, last(news))
		const result = go(
			here(first, pending, { rightTo }),
			stored(first, pending, { rightTo }),
			fromServer([...first, ...news, ...saved]),
		)
		expect(saidOf(result)).toBe('The ceiling is dripping')
		expect(result.leftOut).toEqual([])
	})

	it('what was done with something another tab let go of is told, whatever else is compared first', () => {
		const waiting = change(list, dump('water the plants'))
		const moved = change(list, { type: 'edit', goalId: plumberId, patch: {}, kind: 'goal' })
		const newId = idOf([...list, ...moved], 'Call the plumber')
		const after = change([...list, ...moved], why(newId, 'The ceiling is dripping'))
		const pending = [...waiting, ...moved, ...after]
		const rightTo = new Map(pending.map(({ id }) => [id, last(other)]))
		for (const id of ids(waiting)) rightTo.set(id, last(list))
		const result = go(
			here(list, pending, { rightTo, onlyHere: new Set(ids(after)) }),
			stored(other, waiting, { rightTo, letGo: new Map(ids(moved).map((id) => [id, 'never'])) }),
		)
		expect(allOf(result)).toContain('The ceiling is dripping')
	})

	it('what another tab typed about something only this one has as unsaved is told when that’s undone', () => {
		const named = change(list, {
			...{ type: 'edit', goalId: plumberId, patch: {}, title: 'Get fit' },
		})
		const both = [...list, ...named]
		const typed = change(both, why(idOf(both, 'Get fit'), 'So I can keep up'))
		const undone = change(both, { type: 'undo', before: replay(list), did: named })
		const pending = [...named, ...undone]
		const result = go(
			here(list, pending, { onlyHere: new Set(ids(pending)) }),
			stored(list, typed, { rightTo: new Map(ids(typed).map((id) => [id, 'not heard of yet'])) }),
		)
		expect(allOf(result)).toContain('So I can keep up')
	})

	it('an earlier change that only had room later doesn’t go on top of a newer one', () => {
		const first = change(list, why(plumberId, 'It’s noisy'))
		const then = change([...list, ...first], why(plumberId, 'The ceiling is dripping'))
		const result = go(here(list, then), stored(list, [...first, ...then]))
		expect(ids(result.next.pending)).toEqual(ids([...first, ...then]))
		expect(saidOf(result)).toBe('The ceiling is dripping')
	})

	it('what has only just been put back is compared with what another tab typed', () => {
		const named = change(list, {
			...{ type: 'edit', goalId: plumberId, patch: {}, title: 'Get fit' },
		})
		const before = [...list, ...named]
		const goalId = idOf(before, 'Get fit')
		const typed = change(before, why(goalId, 'The ceiling is dripping'))
		const yes = change([...before, ...typed], {
			...{ type: 'confirm', each: [{ goalId, seen: { kind: 'goal' } }] },
		})
		const undone = change(before, { type: 'undo', before: replay(list), did: named })
		const saved = [...before, ...undone]
		const back = listGoals(replay(saved)).find(
			(goal) => goal.title === 'Call the plumber' && goal.status === 'ready',
		)
		const theirs = change(saved, {
			...{ type: 'edit', goalId: back?.id ?? '', patch: {}, title: 'Ring the gas man' },
		})
		const mine = [...typed, ...yes]
		const rightTo = new Map(ids(mine).map((id) => [id, last(before)]))
		for (const id of ids(theirs)) rightTo.set(id, last(saved))
		const result = go(here(before, mine), stored(saved, [...mine, ...theirs], { rightTo }))
		for (const words of ['The ceiling is dripping', 'Ring the gas man'])
			expect(allOf(result)).toContain(words)
	})
})
