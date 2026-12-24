import { afterEach, expect, it, vi } from 'vitest'
import { suggestWithAi } from '../untangleAi'

afterEach(() => {
	vi.unstubAllEnvs()
	vi.unstubAllGlobals()
})

const goal = (title: string) => ({
	title,
	big: false,
	minutes: 5,
	specific: null,
	measurable: null,
	relevant: null,
	when: null,
	starters: [],
})

function reply(titles: string[], ok = true) {
	vi.stubEnv('GEMINI_API_KEY', 'made-up')
	const text = JSON.stringify({ goals: titles.map(goal) })
	const body = { candidates: [{ content: { parts: [{ text }] } }] }
	vi.stubGlobal('fetch', async () => new Response(JSON.stringify(body), { status: ok ? 200 : 429 }))
}

it('hands over to the rules rather than leaving out a goal that uses a banned word', async () => {
	reply(['Call mum', 'Water the plants'])
	expect(await suggestWithAi('x')).toHaveLength(2)
	reply(['Call mum', 'Book the smart meter visit'])
	expect(await suggestWithAi('x')).toBeNull()
})

it('has no answer when the AI is out of money', async () => {
	reply(['Call mum'], false)
	expect(await suggestWithAi('x')).toBeNull()
})
