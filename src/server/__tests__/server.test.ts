import { describe, expect, it } from 'vitest'
import { session } from '@/core/__tests__/helpers'
import { MAX_GOALS, MAX_SAVE_BYTES, sizeOf } from '@/core/limits'
import type { NudgeEvent } from '@/core/types'
import { acceptBatch, MAX_BATCH, saveSchema, storable } from '../accept'
import { makePairCode, normalisePairCode } from '../pairCode'
import { memoryStore } from '../store'

const NOW = new Date(2025, 10, 5, 10)

describe('saveSchema', () => {
	const at = '2025-11-05T10:00:00Z'
	const smart = { specific: null, measurable: null, minutes: null, relevant: null, dueAt: null }
	const goal = { id: 'g', title: 'x', parentId: null, smart, card: null }
	const dump = (goals: unknown[], text = '') => ({ id: 'e', at, type: 'dumped', text, goals })
	const check = (events: unknown[]) => saveSchema.safeParse({ afterSeq: 0, events })
	/** One change sent once and pointed to 50 times, as a packed request can. */
	const packed = (goals: unknown[]) => Array.from({ length: MAX_BATCH }, () => dump(goals))

	it('takes a save right up to the limit, however small the things in it, and no more', () => {
		const option = { id: 'o', label: 'x', effect: { kind: 'complete' } }
		const card = { id: 'c', about: 'next', question: 'x', options: Array(5).fill(option) }
		// An empty part is left out as JSON, so it's the most parts there can be for the size.
		const patch = Object.fromEntries(Object.keys(smart).map((part) => [part, undefined]))
		const empty = { ...option, hint: undefined, effect: { kind: 'set', patch } }
		const emptier = { ...card, options: Array(5).fill(empty) }
		for (const small of [goal, { ...goal, card }, { ...goal, card: emptier }]) {
			const last = dump([goal])
			const events = [last]
			for (let fits = MAX_GOALS; fits > 0; ) {
				const room = MAX_SAVE_BYTES - 3000 - sizeOf([...events, dump([])])
				fits = Math.min(MAX_GOALS, Math.floor(room / (sizeOf(small) + 1)))
				if (fits > 0) events.push(dump(Array(fits).fill(small)))
			}
			last.text = 'x'.repeat(MAX_SAVE_BYTES - sizeOf(events))
			expect(sizeOf(events)).toBe(MAX_SAVE_BYTES)
			expect(check(events).data?.events).toEqual(events)
			last.text += 'x'
			expect(check(events).error?.issues).toMatchObject([{ path: ['events'] }])
		}
	})

	it('stops counting a packed request at the limit, before checking the goals in it', () => {
		let looks = 0
		const counted = (value: object) =>
			new Proxy(value, {
				get: (target, key) => {
					if (key === 'title') looks++
					return Reflect.get(target, key)
				},
			})
		const long = counted({ ...goal, title: 'x'.repeat(5000) })
		for (const each of [long, counted(goal), counted({}), undefined]) {
			looks = 0
			const result = check(packed(Array(MAX_GOALS).fill(each)))
			expect(result.error?.issues).toMatchObject([{ path: ['events'] }])
			expect(looks).toBeLessThan(MAX_SAVE_BYTES / 50)
		}
		const options = Array(MAX_SAVE_BYTES).fill({})
		expect(check([dump([{ ...goal, card: { options } }])]).error?.issues).toHaveLength(1)
	})

	it('stops counting a packed request full of empty parts, or of anything but ordinary objects', () => {
		let looks = 0
		const parts = Object.fromEntries(Array.from({ length: 3000 }, (_, i) => [`p${i}`, undefined]))
		const empty = new Proxy(parts, {
			ownKeys: (target) => {
				looks++
				return Reflect.ownKeys(target)
			},
		})
		expect(check([dump(Array(28_000).fill(empty))]).error?.issues).toMatchObject([
			{ path: ['events'] },
		])
		expect(looks).toBeLessThan(150)

		const others = [new Date(), new Map(), new Uint8Array(9), Object('x'), new Error()]
		for (const other of others) {
			const wrong = check([dump([goal]), dump([{ ...goal, extra: other }])]).error?.issues
			expect(wrong).toMatchObject([{ path: ['events'] }])
		}
	})

	it('says one thing about each wrong change, however much is wrong with it', () => {
		const wrong = check(packed(Array(590).fill({ big: 1n }))).error?.issues
		expect(wrong?.map((issue) => issue.path[1])).toEqual(Array.from(Array(MAX_BATCH).keys()))
	})

	it('says which change is wrong, so that the rest can be saved', () => {
		const wrong = check([dump([goal]), dump([{ ...goal, title: '' }])]).error?.issues
		expect(wrong?.map((issue) => issue.path.slice(0, 2))).toEqual([['events', 1]])
	})
})

describe('acceptBatch', () => {
	it('accepts what the core accepts', () => {
		const s = session()
		s.dump('call mum today')
		expect(acceptBatch([], s.events, NOW)).toEqual({ ok: true })
	})

	it('refuses an event that does not fit the journal', () => {
		const bad = { id: 'x', at: NOW.toISOString(), type: 'agreed', goalId: 'nope' } as NudgeEvent
		expect(acceptBatch([], [bad], NOW)).toMatchObject({ ok: false })
	})

	it('refuses events dated in the future, so a goal cannot be failed early', () => {
		const s = session(new Date(NOW.getTime() + 60 * 60 * 1000))
		s.dump('call mum today')
		expect(acceptBatch([], s.events, NOW)).toEqual({
			ok: false,
			reason: 'A change is dated in the future',
			why: 'clockAhead',
			at: 0,
			latest: NOW.getTime() + 5 * 60_000,
		})
	})

	it('refuses the same change twice', () => {
		const s = session()
		s.dump('call mum today')
		expect(acceptBatch(s.events, s.events, NOW)).toMatchObject({ ok: false })
	})
})

describe('storable', () => {
	it('takes out what the database cannot hold, and nothing that only looks like it', () => {
		const s = session()
		s.dump('call mum')
		const [event] = s.events
		const odd = { ...event, text: 'a\0b \ud83d c \ud83d\ude00 \\u0000 "' } as NudgeEvent
		expect(storable([odd])).toEqual([{ ...event, text: 'ab  c \ud83d\ude00 \\u0000 "' }])
		expect(storable(s.events)).toBe(s.events)
	})
})

describe('memoryStore', () => {
	it('appends at a position and reports conflicts', async () => {
		const store = memoryStore()
		await store.createOwner('a')
		const s = session()
		s.dump('call mum today')
		expect(await store.append('a', 0, s.events)).toEqual({ ok: true, seq: 1 })
		expect(await store.append('a', 0, s.events)).toEqual({ ok: false, conflict: true })
		expect(await store.load('a')).toMatchObject({ seq: 1, events: s.events })
		expect((await store.load('a', 1)).events).toEqual([])
	})

	it('redeems a pairing code once, and not after it expires', async () => {
		const store = memoryStore()
		await store.createOwner('a')
		await store.savePairCode('fox-owl-42', 'a', new Date(NOW.getTime() + 60_000))
		expect(await store.redeemPairCode('fox-owl-42', NOW)).toBe('a')
		expect(await store.redeemPairCode('fox-owl-42', NOW)).toBeNull()
		await store.savePairCode('fox-owl-43', 'a', new Date(NOW.getTime() - 1))
		expect(await store.redeemPairCode('fox-owl-43', NOW)).toBeNull()
	})
})

describe('pairing codes', () => {
	it('are two words and a number, typed loosely', () => {
		expect(makePairCode()).toMatch(/^[a-z]+-[a-z]+-\d{2}$/)
		expect(normalisePairCode('  Fox Owl 42 ')).toBe('fox-owl-42')
	})
})
