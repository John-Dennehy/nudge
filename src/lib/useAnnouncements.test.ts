import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { useAnnouncements } from './useAnnouncements'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms))

it('says the same words again when they’re news again', () => {
	const said: string[] = []
	const { result } = renderHook(() => {
		const [words, announce] = useAnnouncements()
		if (said.at(-1) !== words) said.push(words)
		return announce
	})
	for (let i = 0; i < 2; i++) {
		act(() => result.current('“Call mum” is back.'))
		pass(500)
	}
	expect(said).toEqual(['', '“Call mum” is back.', '', '“Call mum” is back.'])
})

it('leaves nothing old to come across later', () => {
	const { result } = renderHook(useAnnouncements)
	act(() => result.current[1]('Kept.'))
	pass(500)
	expect(result.current[0]).toBe('Kept.')
	pass(11_000)
	expect(result.current[0]).toBe('')
})
