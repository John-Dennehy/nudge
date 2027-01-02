import { act, cleanup, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it } from 'vitest'
import { session } from '@/core/__tests__/helpers'
import type { WhyRefused } from '@/core/refusals'
import type { NudgeEvent } from '@/core/types'
import { useNotSaved } from './useNotSaved'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

function listWithBank() {
	const s = session()
	s.dump('call the bank')
	return { s, goalId: s.goal('Call the bank').id }
}

const visit = (
	changes: NudgeEvent[],
	s: ReturnType<typeof session>,
	why: ReadonlyMap<string, WhyRefused> = new Map(),
) => renderHook((now: NudgeEvent[]) => useNotSaved(now, why, s.state()), { initialProps: changes })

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

it.each([
	['clockAhead', /clock was ahead.*save it by itself when/],
	['full', /as many changes as Nudge can hold/],
	['tooBig', /too much in it to save in one go\. Add it again in smaller pieces/],
	['doesNotFit', /reload this page/],
	[null, /try again next time you open it/],
] as const)('says what to do when the reason is %s', (why, words) => {
	const { s } = listWithBank()
	const reasons = new Map(why ? s.events.map(({ id }) => [id, why] as const) : [])
	expect(visit(s.events, s, reasons).result.current.notSaved?.whatNext).toMatch(words)
})

it('gives no reason that’s only true of some of it', () => {
	const { s } = listWithBank()
	s.dump('buy milk')
	const [first] = s.events
	const reasons = new Map([[first?.id ?? '', 'tooBig' as const]])
	expect(visit(s.events, s, reasons).result.current.notSaved?.whatNext).not.toMatch(/too much/)
})
