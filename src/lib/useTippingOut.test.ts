import { act, renderHook } from '@testing-library/react'
import { beforeEach, expect, it, vi } from 'vitest'
import { session } from '@/core/__tests__/helpers'
import type { Command } from '@/core/decide'
import type { Piece } from '@/core/untangle'
import { keep, keptNow, NOTHING_KEPT } from './keptHere'
import { untangleDump } from './untangleDump'
import { useTippingOut } from './useTippingOut'

vi.mock('./untangleDump')

/** Answers in its own time, like the real thing on a slow line. */
let answer: () => Promise<void>
beforeEach(() => {
	act(() => keep(() => NOTHING_KEPT))
	vi.mocked(untangleDump).mockReset()
	vi.mocked(untangleDump).mockImplementation(
		(pieces) =>
			new Promise<Piece[]>((resolve) => {
				answer = () => act(async () => resolve([...pieces]))
			}),
	)
})

function home() {
	const list = session()
	const startChecking = vi.fn()
	const journal = {
		dispatch: (command: Command) => {
			const before = list.events.length
			list.run(command)
			return { ok: true, events: list.events.slice(before) }
		},
		stateNow: list.state,
		calibration: { comfortMinutes: 15 },
		ai: true,
	}
	const options = {
		journal,
		aside: { show: vi.fn(), keptTheRest: vi.fn() },
		startChecking,
		announce: vi.fn(),
	} as unknown as Parameters<typeof useTippingOut>[0]
	const open = () => renderHook(() => useTippingOut(options))
	const titles = () => Object.values(list.state().goals).map(({ title }) => title)
	return { open, titles, startChecking }
}

const press = async (page: ReturnType<ReturnType<typeof home>['open']>) => {
	await act(async () => {
		void page.result.current.done()
		await new Promise((resolve) => setTimeout(resolve, 150))
	})
}

it('reads it once, however long it takes and wherever they go meanwhile', async () => {
	const { open, titles, startChecking } = home()
	const page = open()
	act(() => page.result.current.type('call mum'))
	await press(page)
	page.unmount()

	// Back again, it's still reading. Pressing again changes nothing.
	const again = open()
	expect(again.result.current.isReading).toBe(true)
	await press(again)
	expect(untangleDump).toHaveBeenCalledOnce()
	expect(titles()).toEqual([])

	await answer()
	expect(titles()).toEqual(['Call mum'])
	expect(keptNow().thought).toBe('')
	expect(startChecking).toHaveBeenCalledOnce()
})

it('waits for them when it’s ready while they’re on another page', async () => {
	const { open, titles, startChecking } = home()
	const page = open()
	act(() => page.result.current.type('call mum'))
	await press(page)
	page.unmount()
	await answer()
	expect(titles()).toEqual([])
	expect(startChecking).not.toHaveBeenCalled()

	open()
	await act(async () => {})
	expect(titles()).toEqual(['Call mum'])
	expect(keptNow().isReading).toBe(false)
})

it('leaves what was typed meanwhile in the box', async () => {
	const { open, titles } = home()
	const page = open()
	act(() => page.result.current.type('call mum'))
	await press(page)
	act(() => page.result.current.type('call mum\nbuy milk'))
	await answer()
	expect(titles()).toEqual(['Call mum'])
	expect(keptNow().thought).toBe('buy milk')
})
