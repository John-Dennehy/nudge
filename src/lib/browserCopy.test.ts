import { beforeEach, expect, it, vi } from 'vitest'
import type { NudgeEvent } from '@/core/types'
import { keepCopy, keepUnsaved, letGoOf, readCopy, tidySaved } from './browserCopy'

const removed = (id: string): NudgeEvent => ({
	id,
	type: 'removed',
	goalId: 'milk',
	at: '2025-11-05T10:00:00.000Z',
})
const keep = (...ids: string[]) =>
	keepCopy(null, { seq: ids.length, confirmed: ids.map(removed), pending: [] }, new Set())
const ids = () => readCopy().confirmed.map(({ id }) => id)

beforeEach(() => localStorage.clear())

it('only reads the whole list again once it has changed', () => {
	keep('one')
	readCopy()
	const reading = vi.spyOn(JSON, 'parse')
	expect(ids()).toEqual(['one'])
	expect(reading.mock.calls.filter(([words]) => words.includes('confirmed'))).toEqual([])
	reading.mockRestore()
})

it('always sees what was written last, by any tab, and that it has been cleared', () => {
	keep('one')
	expect(ids()).toEqual(['one'])
	keep('one', 'two')
	expect(ids()).toEqual(['one', 'two'])
	const own = JSON.parse(localStorage.getItem('nudge_copy_v3') ?? '')
	const another = { ...own, seq: 3, confirmed: ['one', 'two', 'three'].map(removed) }
	localStorage.setItem('nudge_copy_v3', JSON.stringify(another))
	expect(ids()).toEqual(['one', 'two', 'three'])
	localStorage.clear()
	expect(ids()).toEqual([])
})

it('never takes back a change that was let go of, even from a tab that hadn’t heard', () => {
	const [gone, kept] = [removed('gone'), removed('kept')]
	const waiting = () => readCopy().pending.map(({ id }) => id)
	keepUnsaved([gone, kept])
	letGoOf(['gone'])
	expect(waiting()).toEqual(['kept'])
	keepUnsaved([gone, kept])
	expect(waiting()).toEqual(['kept'])
})

it('tidies away what a tab that was behind put back after it was saved, and nothing else', () => {
	keep('one')
	keepUnsaved([removed('one'), removed('two')])
	tidySaved(readCopy())
	expect(readCopy().pending.map(({ id }) => id)).toEqual(['two'])
	expect(ids()).toEqual(['one'])
})
