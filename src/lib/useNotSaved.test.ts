import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { session } from '@/core/__tests__/helpers'
import type { NudgeEvent } from '@/core/types'
import { useNotSaved } from './useNotSaved'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

function listWithBank() {
	const s = session()
	s.dump('call the bank')
	return { s, goalId: s.goal('Call the bank').id }
}

const visit = (changes: NudgeEvent[], s: ReturnType<typeof session>) =>
	renderHook((now: NudgeEvent[]) => useNotSaved(now, s.state()), { initialProps: changes })

it('is news once, and not on the next visit', () => {
	const { s, goalId } = listWithBank()
	const changes = s.run({ type: 'agree', goalId })
	const first = visit(changes, s)
	expect(first.result.current.notSaved?.isNews).toBe(true)
	act(() => first.result.current.understood())
	expect(first.result.current.notSaved?.isNews).toBe(false)
	first.unmount()
	expect(visit(changes, s).result.current.notSaved?.isNews).toBe(false)
})

it('is news again when it is another change to the same goal', () => {
	const { s, goalId } = listWithBank()
	const first = visit(s.run({ type: 'agree', goalId }), s)
	act(() => first.result.current.understood())
	// That one saved in the end.
	first.rerender([])
	expect(first.result.current.notSaved).toBeNull()
	const later = s.run({ type: 'putBack', goalId })
	first.rerender(later)
	expect(first.result.current.notSaved?.isNews).toBe(true)
	first.unmount()

	localStorage.clear()
	const before = visit(s.run({ type: 'agree', goalId }), s)
	before.unmount()
	expect(visit(s.run({ type: 'putBack', goalId }), s).result.current.notSaved?.isNews).toBe(true)
})
