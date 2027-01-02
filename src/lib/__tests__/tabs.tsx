import { act, render, within } from '@testing-library/react'
import { vi } from 'vitest'
import type { Command } from '@/core/decide'
import type { leaveSpace as leave } from '../browserCopy'
import type { useAside } from '../useAside'
import type { useChangingGoals } from '../useChangingGoals'
import type { useJournal } from '../useJournal'
import type { useUndo } from '../useUndo'

/**
 * Real tabs share storage and nothing else: each has its own code and memory, and hears of what
 * another stored a moment later. These do too. The test has to mock '@/server/journal', with
 * functions from vi.hoisted so that every tab gets the same ones.
 */

const aside = { isSetAside: () => false } as unknown as ReturnType<typeof useAside>

export const pass = (ms: number) => act(() => vi.advanceTimersByTimeAsync(ms))

interface Now {
	journal: ReturnType<typeof useJournal>
	changing: ReturnType<typeof useChangingGoals>
	undoing: ReturnType<typeof useUndo>
	/** What it says when an undo hasn't held. */
	undoLost?: string
}

interface Listening {
	hear: Set<(event: StorageEvent) => void>
	waiting: StorageEvent[]
	/** It hears nothing for now, like one the browser has put to sleep. */
	isAsleep: boolean
}

/** Storage with only so much room, that tells the other tabs of each change. */
export function sharedStorage() {
	const room = {
		/** How many more characters it can hold, or null for plenty. */
		left: null as number | null,
	}
	const open = new Set<Listening>()
	let current: Listening | null = null
	/** Whatever `work` stores or listens to is this tab's doing. */
	const as = <T,>(tab: Listening, work: () => T): T => {
		const before = current
		current = tab
		try {
			return work()
		} finally {
			current = before
		}
	}
	const deliver = (tab: Listening) => {
		for (const event of tab.waiting.splice(0))
			for (const hear of tab.hear) as(tab, () => hear(event))
	}
	const tellOthers = (key: string, oldValue: string | null, newValue: string | null) => {
		if (!current || oldValue === newValue) return
		for (const tab of open) {
			if (tab === current) continue
			tab.waiting.push(new StorageEvent('storage', { key, oldValue, newValue }))
			setTimeout(() => {
				if (!tab.isAsleep && open.has(tab)) deliver(tab)
			}, 1)
		}
	}
	const { setItem, removeItem } = Storage.prototype
	vi.spyOn(Storage.prototype, 'setItem').mockImplementation(function (this: Storage, key, value) {
		const before = this.getItem(key)
		const more = value.length - (before === null ? -key.length : before.length)
		if (room.left !== null && more > room.left) throw new DOMException('No', 'QuotaExceededError')
		if (room.left !== null) room.left -= more
		setItem.call(this, key, value)
		tellOthers(key, before, value)
	})
	vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(function (this: Storage, key) {
		const before = this.getItem(key)
		if (room.left !== null && before !== null) room.left += key.length + before.length
		removeItem.call(this, key)
		tellOthers(key, before, null)
	})
	const { addEventListener, removeEventListener } = window
	vi.spyOn(window, 'addEventListener').mockImplementation(((type: string, listen: never) => {
		if (type === 'storage') current?.hear.add(listen)
		else addEventListener.call(window, type, listen)
	}) as never)
	vi.spyOn(window, 'removeEventListener').mockImplementation(((type: string, listen: never) => {
		if (type === 'storage') for (const tab of open) tab.hear.delete(listen)
		else removeEventListener.call(window, type, listen)
	}) as never)
	return { room, open, as, deliver }
}

/** Opens a tab with code of its own, and the box as the real page has it. */
export async function openTab({ open, as, deliver }: ReturnType<typeof sharedStorage>) {
	const tab: Listening = { hear: new Set(), waiting: [], isAsleep: false }
	vi.resetModules()
	let leaveSpace: typeof leave | undefined
	vi.doMock('../browserCopy', async (original) => {
		const all = Object.entries(await original<object>())
		const mine = all.map(([name, it]) => [
			name,
			typeof it === 'function' ? (...given: unknown[]) => as(tab, () => it(...given)) : it,
		])
		const { oneTabAtATime } = Object.fromEntries(mine)
		leaveSpace = Object.fromEntries(mine).leaveSpace
		return {
			...Object.fromEntries(mine),
			// Nothing in a tab runs once it's closed.
			oneTabAtATime: (work: () => unknown) =>
				open.has(tab) ? oneTabAtATime(work) : new Promise(() => {}),
		}
	})
	const { useJournal } = await import('../useJournal')
	const { useChangingGoals } = await import('../useChangingGoals')
	const { useUndo } = await import('../useUndo')
	const { LeftOutBox } = await import('@/components/LeftOutBox')
	const { keptNow } = await import('../keptHere')
	vi.doUnmock('../browserCopy')

	const now = {} as Now
	// biome-ignore lint/correctness/noComponentHookFactories: each tab has hooks of its own
	function Page() {
		const journal = useJournal()
		const changing = useChangingGoals({ journal, aside, announce: () => {} })
		const undoing = useUndo(journal, new Date(), (words) => {
			now.undoLost = words
		})
		Object.assign(now, { journal, changing, undoing })
		return (
			<LeftOutBox
				state={journal.state}
				leftOut={changing.stillOut}
				isOnlyOnPage={journal.isLeftOutOnPage}
				now={new Date()}
				onAddAgain={changing.addLeftOut}
				onLeave={journal.putAway}
			/>
		)
	}
	open.add(tab)
	const page = render(<Page />)
	await pass(100)
	return {
		now,
		keptNow,
		tab,
		box: () => page.container.textContent ?? '',
		buttons: () => within(page.container).queryAllByRole('button'),
		press: async (name: string) => {
			await act(async () => within(page.container).getByRole('button', { name }).click())
			await pass(100)
		},
		run: async (command: Command) => {
			await act(async () => void now.journal.dispatch(command))
			await pass(100)
		},
		/** Links this browser to another list, or deletes this one, as the Progress page does. */
		leave: async (how: 'link' | 'delete', work: () => void) => {
			const answer = async () => {
				work()
				return { ok: true }
			}
			await act(async () => void leaveSpace?.(answer, { takeUnsaved: how === 'link' }))
			await pass(100)
		},
		/** Hears what it has missed. */
		wake: async () => {
			tab.isAsleep = false
			await act(async () => deliver(tab))
			await pass(100)
		},
		close: () => {
			page.unmount()
			open.delete(tab)
		},
	}
}
