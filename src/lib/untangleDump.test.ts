import { beforeEach, expect, it, vi } from 'vitest'
import { context } from '@/core/__tests__/helpers'
import { calibrate } from '@/core/calibration'
import { decide } from '@/core/decide'
import { eventSchema } from '@/core/events'
import { emptyState } from '@/core/journal'
import type { Dump, Suggestion } from '@/core/untangle'
import { suggestGoals } from '@/server/journal'
import { goToLogin } from './needsLogin'
import { untangleDump } from './untangleDump'

vi.mock('@/server/journal', () => ({ suggestGoals: vi.fn() }))
vi.mock('./needsLogin', async (original) => ({
	...(await original<typeof import('./needsLogin')>()),
	goToLogin: vi.fn(),
}))

const calibration = calibrate(emptyState())
const staying = new AbortController().signal
const run = (text: string, ai = true, leaving = staying) =>
	untangleDump(text, calibration, ai, leaving)
const titles = (dumps: Dump[]) => dumps.flatMap((d) => d.drafts.map((draft) => draft.title))
const suggestion = (title: string, minutes = 5): Suggestion => ({
	title,
	big: false,
	minutes,
	specific: title,
	measurable: null,
	relevant: null,
	when: null,
	starters: [],
})
const answer = (suggestions: Suggestion[] | null) =>
	vi.mocked(suggestGoals).mockResolvedValue({ suggestions } as never)

beforeEach(() => void vi.resetAllMocks())

it('uses the AI, asking once, and never when it is off', async () => {
	answer([suggestion('Ring the bank')])
	expect(titles(await run('ring bank'))).toEqual(['Ring the bank'])
	expect(suggestGoals).toHaveBeenCalledOnce()
	expect(titles(await run('ring bank', false))).toEqual(['Ring bank'])
	expect(suggestGoals).toHaveBeenCalledOnce()
})

it('falls back to the rules when the AI has no answer or cannot be reached', async () => {
	answer(null)
	expect(titles(await run('ring bank'))).toEqual(['Ring bank'])
	vi.mocked(suggestGoals).mockRejectedValue(new Error('offline'))
	expect(titles(await run('ring bank'))).toEqual(['Ring bank'])
})

it('goes to the login when the AI call is refused, and still adds the goal', async () => {
	vi.mocked(suggestGoals).mockRejectedValue(new Error('offline'))
	await run('ring bank')
	expect(goToLogin).not.toHaveBeenCalled()
	vi.mocked(suggestGoals).mockRejectedValue(new Response(null, { status: 401 }))
	expect(titles(await run('ring bank'))).toEqual(['Ring bank'])
	expect(goToLogin).toHaveBeenCalledOnce()
})

it('works in browsers without AbortSignal.any, such as Safari before 17.4', async () => {
	vi.stubGlobal('AbortSignal', { timeout: AbortSignal.timeout })
	answer([suggestion('Ring the bank')])
	expect(titles(await run('ring bank'))).toEqual(['Ring the bank'])
	vi.unstubAllGlobals()
})

it('waits two seconds at most for one thing, and longer for a dump', async () => {
	vi.mocked(suggestGoals).mockReturnValue(new Promise(() => {}) as never)
	const start = performance.now()
	expect(titles(await run('ring bank'))).toEqual(['Ring bank'])
	expect(performance.now() - start).toBeLessThan(2500)

	vi.mocked(suggestGoals).mockReturnValue(
		new Promise((resolve) =>
			setTimeout(() => resolve({ suggestions: [suggestion('Dentist')] }), 2300),
		) as never,
	)
	expect(titles(await run('dentist, sam, taxes'))).toEqual(['Dentist'])
}, 10_000)

it('finishes with the rules at once when the page is closing', async () => {
	vi.mocked(suggestGoals).mockReturnValue(new Promise(() => {}) as never)
	const leaving = new AbortController()
	const adding = run('ring bank\nwater the plants', true, leaving.signal)
	leaving.abort()
	expect(titles(await adding)).toEqual(['Ring bank', 'Water the plants'])
})

/** A change the server refuses would be retried for ever and hold up every later one. */
it('only makes changes the server can take, with every word in them', async () => {
	const words = Array.from({ length: 2000 }, (_, i) => `w${i}`)
	const typed: [string, Suggestion[] | null][] = [
		['?', null],
		['bad\0paste', null],
		[words.join(' '), null],
		[`read https://example.com/${'x'.repeat(5000)}`, null],
		[Array.from({ length: 40 }, (_, i) => `sort out the garage ${i}`).join('\n'), null],
		['lots', Array.from({ length: 20 }, (_, i) => suggestion(`Big one ${i}`, 600))],
	]
	for (const [text, suggestions] of typed) {
		answer(suggestions)
		const slow = { ...calibration, minutesFactor: 1.5 }
		const dumps = await untangleDump(text, slow, true, staying)
		expect(dumps.length).toBeGreaterThan(0)
		const result = decide(emptyState(), { type: 'dump', dumps }, context())
		if (!result.ok) throw new Error(result.message)
		for (const event of result.events) expect(eventSchema.safeParse(event).error).toBeUndefined()
		expect(JSON.stringify(result.events)).not.toContain('\\u0000')
	}
	const all = titles(await run(words.join(' '), false))
		.join(' ')
		.toLowerCase()
	expect(all.split(' ')).toEqual(words)
})
