import { beforeEach, describe, expect, it, vi } from 'vitest'
import { type Kept, NOTHING_KEPT, storable, takeIn } from './keptHere'

const kept = (some: Partial<Kept>): Kept => ({ ...NOTHING_KEPT, ...some })
const form = (typed: Record<string, string>) => ({
	typed,
	picked: null,
	atFirst: {} as never,
})

describe('what may be stored', () => {
	it('never has words the help panel would hold back, in any box', () => {
		const all = kept({
			thought: 'buy milk\nI want to die',
			forms: { g1: form({ relevant: 'he hit me again last night', measurable: 'It’s done' }) },
			lookingBack: {
				g2: { reflection: { note: 'I want to kill myself', stretched: true }, wantsRetry: false },
			},
		})
		const stored = JSON.stringify(storable(all))
		expect(stored).not.toMatch(/die|hit me|kill/)
		expect(storable(all)).toMatchObject({
			thought: 'buy milk',
			forms: { g1: { typed: { measurable: 'It’s done' } } },
			lookingBack: { g2: { reflection: { stretched: true }, wantsRetry: false } },
		})
		// They're still on the screen.
		expect(all.thought).toContain('I want to die')
	})

	it('has words they say are ordinary, and only while those are still in a box', () => {
		const notMeant = ['my dad died']
		expect(storable(kept({ thought: 'my dad died', notMeant }))).toMatchObject({
			thought: 'my dad died',
			notMeant,
		})
		expect(storable(kept({ thought: 'buy milk', notMeant })).notMeant).toEqual([])
	})
})

describe('taking over what a closed tab left', () => {
	it('keeps both lots of words, each line once', () => {
		const { mine } = takeIn(
			kept({ thought: 'call mum' }),
			kept({ thought: 'buy milk\ncall mum', screen: 'typing' }),
		)
		expect(mine.thought).toBe('buy milk\ncall mum')
		expect(mine.screen).toBe('typing')
	})

	it('leaves a form for the next tab when this one has words about the same thing', () => {
		const { mine, left } = takeIn(
			kept({ forms: { g1: form({ relevant: 'here' }) } }),
			kept({
				forms: { g1: form({ relevant: 'there' }), g2: form({ minutes: '5' }), g3: form({}) },
			}),
		)
		expect(mine.forms.g1?.typed.relevant).toBe('here')
		expect(mine.forms.g2?.typed.minutes).toBe('5')
		expect(mine.forms.g3).toBeUndefined()
		expect(left.forms.g1?.typed.relevant).toBe('there')
	})
})

describe('in the browser', () => {
	beforeEach(() => {
		localStorage.clear()
		sessionStorage.clear()
		vi.resetModules()
		vi.useFakeTimers()
	})
	const stored = () => JSON.stringify(localStorage)

	it('waits for a pause in the typing, and is there after a reload', async () => {
		const first = await import('./keptHere')
		first.openKept()
		first.keep(() => ({ thought: 'buy m' }), { isTyping: true })
		expect(stored()).not.toContain('buy m')
		first.keep(() => ({ thought: 'buy milk' }), { isTyping: true })
		vi.advanceTimersByTime(1000)
		expect(stored()).toContain('buy milk')

		vi.resetModules()
		const again = await import('./keptHere')
		again.openKept()
		expect(again.keptNow().thought).toBe('buy milk')
		// Once it's added, it's gone from here straight away.
		again.keep(() => ({ thought: '' }))
		expect(stored()).not.toContain('buy milk')
	})

	it('is stored as the page goes, without waiting', async () => {
		const { openKept, keep } = await import('./keptHere')
		openKept()
		keep(() => ({ thought: 'half a th' }), { isTyping: true })
		window.dispatchEvent(new Event('pagehide'))
		expect(stored()).toContain('half a th')
	})
})
