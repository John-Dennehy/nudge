import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { type Kept, NOTHING_KEPT, storable, takeIn, withoutWords } from './keptHere'

/** What each page listens for goes with it, as it would if it were a page of its own. */
const listening: (() => void)[] = []
const closePages = () => {
	for (const stop of listening.splice(0)) stop()
}
beforeEach(() => {
	for (const target of [window, document]) {
		const listen = target.addEventListener.bind(target)
		vi.spyOn(target, 'addEventListener').mockImplementation(
			(type: string, work: EventListenerOrEventListenerObject) => {
				listen(type, work)
				listening.push(() => target.removeEventListener(type, work))
			},
		)
	}
})
afterEach(() => {
	closePages()
	vi.restoreAllMocks()
})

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
				g2: { reflection: { note: 'I want to kill myself', stretched: true } },
			},
		})
		const stored = JSON.stringify(storable(all))
		expect(stored).not.toMatch(/die|hit me|kill/)
		expect(storable(all)).toMatchObject({
			thought: 'buy milk',
			forms: { g1: { typed: { measurable: 'It’s done' } } },
			lookingBack: { g2: { reflection: { stretched: true } } },
		})
		// They're still on the screen.
		expect(all.thought).toContain('I want to die')
	})

	it('never has them in what was half typed when something was done, either', () => {
		const typed = { relevant: 'he hit me again last night', measurable: 'It’s done' }
		const all = kept({
			justDid: { goalId: 'g1', did: ['e1'], at: 1, steps: [], forms: { g1: form(typed) } },
		})
		expect(storable(all).justDid?.forms.g1?.typed).toEqual({ measurable: 'It’s done' })
		expect(all.justDid?.forms.g1?.typed).toEqual(typed)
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

	it('takes their open forms and answers too', () => {
		const { mine, left } = takeIn(
			kept({ forms: { g1: form({ relevant: 'here' }) } }),
			kept({
				forms: { g2: form({ minutes: '5' }), g3: form({}) },
				lookingBack: { g4: { reflection: { note: 'ok' } } },
			}),
		)
		expect(mine.forms.g1?.typed.relevant).toBe('here')
		expect(mine.forms.g2?.typed.minutes).toBe('5')
		expect(mine.forms.g3).toBeUndefined()
		expect(mine.lookingBack.g4?.reflection.note).toBe('ok')
		expect(left).toEqual(NOTHING_KEPT)
	})

	it('takes their undo, unless there’s one here, and never their “Done.” screen', () => {
		const justDid = (goalId: string) => ({ goalId, did: ['e1'], at: 1, steps: [], forms: {} })
		const checking = { screens: [['g1']], fixing: null, again: [], answered: [] }
		const slipped = { goalId: 'g1', checking, depth: 1 }
		const theirs = kept({ screen: 'done', about: 'g1', justDid: justDid('g1'), slipped })
		// Where an undo goes back to belongs with what it undoes.
		expect(takeIn(NOTHING_KEPT, theirs).mine.slipped).toEqual(slipped)
		expect(takeIn(kept({ justDid: justDid('g2') }), theirs).mine.slipped).toBeNull()
		expect(takeIn(NOTHING_KEPT, theirs).mine).toMatchObject({
			screen: null,
			justDid: justDid('g1'),
		})
		expect(takeIn(kept({ justDid: justDid('g2') }), theirs).mine.justDid).toEqual(justDid('g2'))
	})

	it('leaves them for the next tab when this one has words about the same thing', () => {
		const theirs = { g1: form({ relevant: 'there' }), g2: form({ minutes: '5' }) }
		const { mine, left } = takeIn(
			kept({ forms: { g1: form({ relevant: 'here' }) } }),
			kept({ thought: 'buy milk', forms: theirs }),
		)
		expect(mine.forms.g1?.typed.relevant).toBe('here')
		expect(mine.thought).toBe('buy milk')
		expect(left).toMatchObject({ thought: '', forms: theirs })
	})
})

describe('what’s half typed when they leave', () => {
	const left = (thought: string) => storable(kept({ thought })).thought

	it.each([
		'he hit',
		'I want to kill',
		'I want to ki',
		'I just want to',
		'buy milk\nhe keeps hitting',
	])('isn’t stored when it could be about to become a worrying phrase: %s', (thought) => {
		expect(left(thought)).toBe(thought.includes('milk') ? 'buy milk' : '')
	})

	it.each([
		'ring the den',
		'book the car in for its M',
		'buy milk\nI need to call mu',
		'sort the gar',
	])('is stored when it’s anything else: %s', (thought) => expect(left(thought)).toBe(thought))

	it('goes for a form and a note as well', () => {
		const all = kept({
			forms: { g1: form({ relevant: 'he hit', minutes: '5' }) },
			lookingBack: { g2: { reflection: { note: 'I want to kill' } } },
		})
		expect(storable(all).forms.g1?.typed).toEqual({ minutes: '5' })
		expect(storable(all).lookingBack.g2?.reflection).toEqual({})
	})
})

describe('taking out what was read', () => {
	it('leaves anything typed since', () => {
		expect(withoutWords('call mum', 'call mum')).toBe('')
		expect(withoutWords('fix the boiler\ncall mum', 'call mum')).toBe('fix the boiler')
		expect(withoutWords('something else', 'call mum')).toBe('something else')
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

	const isHidden = (is: boolean) => {
		vi.spyOn(document, 'visibilityState', 'get').mockReturnValue(is ? 'hidden' : 'visible')
		document.dispatchEvent(new Event('visibilitychange'))
	}

	it('is only stored once the page is hidden or closed, and is there after a reload', async () => {
		const first = await import('./keptHere')
		first.openKept()
		first.keep(() => ({ thought: 'buy milk' }), { isTyping: true })
		vi.advanceTimersByTime(60_000)
		expect(stored()).not.toContain('buy milk')
		window.dispatchEvent(new Event('pagehide'))
		expect(stored()).toContain('buy milk')

		vi.resetModules()
		const again = await import('./keptHere')
		again.openKept()
		expect(again.keptNow().thought).toBe('buy milk')
		// Once it's added, it's gone from here straight away.
		again.keep(() => ({ thought: '' }))
		expect(stored()).not.toContain('buy milk')
	})

	it('is stored when they look at something else, and what changes while they do', async () => {
		const { openKept, keep } = await import('./keptHere')
		openKept()
		keep(() => ({ thought: 'half a th' }), { isTyping: true })
		isHidden(true)
		expect(stored()).toContain('half a th')
		keep(() => ({ thought: 'the rest' }))
		expect(stored()).toContain('the rest')
		isHidden(false)
	})

	it('goes from every tab’s place when everything is deleted', async () => {
		localStorage.setItem('nudge_half_typed_v1:closed', JSON.stringify({ thought: 'ring Jo' }))
		const { openKept, keep, forgetAll, keptNow } = await import('./keptHere')
		openKept()
		keep(() => ({ thought: 'buy milk' }), { isTyping: true })
		isHidden(true)
		forgetAll()
		expect(keptNow().thought).toBe('')
		expect(stored()).not.toMatch(/ring Jo|buy milk/)
		isHidden(false)
	})
})

describe('what another tab left half typed, on a browser without Web Locks', () => {
	const WEEK = 7 * 24 * 60 * 60_000
	beforeEach(() => {
		vi.useFakeTimers()
		expect(navigator.locks).toBeUndefined()
	})

	/** Another page, a minute later: its own tab, or the same one reloaded. */
	const nextPage = async ({ isReload = false, later = 60_000 } = {}) => {
		vi.setSystemTime(Date.now() + later)
		Object.defineProperty(performance, 'timeOrigin', { value: Date.now(), configurable: true })
		if (!isReload) sessionStorage.clear()
		closePages()
		vi.resetModules()
		const page = await import('./keptHere')
		page.openKept()
		await vi.advanceTimersByTimeAsync(2000)
		return page
	}
	const typing = async (words: string) => {
		const page = await nextPage()
		page.keep(() => ({ thought: words, screen: 'typing' }), { isTyping: true })
		return page
	}
	/** Only for the page that's open now: those before it are gone. */
	const leave = (persisted: boolean) =>
		window.dispatchEvent(Object.assign(new Event('pagehide'), { persisted }))

	it('is picked up by the next one to open, once', async () => {
		await typing('ring Jo about')
		leave(false)
		const next = await nextPage()
		expect(next.keptNow()).toMatchObject({ thought: 'ring Jo about', screen: 'typing' })
		expect((await nextPage()).keptNow().thought).toBe('')
	})

	it('stays with a tab that may still be open, until a week has gone by', async () => {
		await typing('ring Jo about')
		// Put by for the Back button, or hidden and then closed by the phone without a word.
		leave(true)
		expect((await nextPage()).keptNow().thought).toBe('')
		expect((await nextPage({ later: WEEK })).keptNow().thought).toBe('ring Jo about')
	})

	it('stays with the same tab after a reload, though others open then', async () => {
		await typing('ring Jo about')
		leave(false)
		const tab = sessionStorage.getItem('nudge_tab_v1') ?? ''
		expect((await nextPage({ isReload: true })).keptNow().thought).toBe('ring Jo about')
		expect((await nextPage()).keptNow().thought).toBe('')
		sessionStorage.setItem('nudge_tab_v1', tab)
		expect((await nextPage({ isReload: true })).keptNow().thought).toBe('ring Jo about')
	})
})
