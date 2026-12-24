import { describe, expect, it } from 'vitest'
import { makeStep, nextStepCard } from '../cards'
import { decide, draftToGoals } from '../decide'
import { eventSchema, type NewGoal, type NudgeEvent } from '../events'
import { fitEvent } from '../fit'
import { listGoals, replay } from '../journal'
import { untangle } from '../untangle'
import { context, NOW, session } from './helpers'

const words = Array.from({ length: 90 }, (_, i) => `word${i}`).join(' ')
const at = NOW.toISOString()

/** A goal the way the version before this one made it, however long the title. */
function goals(title: string, id: string, big = true): NewGoal[] {
	const [draft] = untangle('sort out x', { now: NOW })
	if (!draft) throw new Error('No draft')
	let n = 0
	const ctx = { ...context(), newId: () => `${id}-${++n}` }
	return draftToGoals({ ...draft, title, big, specific: big ? null : title }, ctx)
}

const dumped = (list: NewGoal[], text = 'typed'): NudgeEvent => ({
	id: 'dump',
	at,
	type: 'dumped',
	text,
	goals: list,
})

function expectFits(events: NudgeEvent[]) {
	for (const event of events) expect(eventSchema.safeParse(event).error).toBeUndefined()
	return replay(events)
}

describe('fitEvent', () => {
	it('leaves a change that already fits as it is', () => {
		const s = session()
		s.dump('call mum\nsort out the garage')
		for (const event of s.events) expect(fitEvent(event)).toEqual([event])
	})

	for (const big of [true, false]) {
		it(`cuts a long thought into goals, with every word, ${big ? 'as bigger goals' : 'as small goals'}`, () => {
			const before = dumped([
				...goals('Before', 'b'),
				...goals(words, 'long', big),
				...goals('After', 'a'),
			])
			expect(eventSchema.safeParse(before).success).toBe(false)
			const fitted = fitEvent(before)
			const all = listGoals(expectFits(fitted), (g) => !g.parentId)
			expect(all.map((g) => g.title).join(' ')).toBe(`Before ${words} After`)
			expect(all[1]?.id).toBe('long-1')
			// Any tab, any number of times, makes the same of it.
			expect(fitEvent(before)).toEqual(fitted)
			expect(fitted.flatMap(fitEvent)).toEqual(fitted)
		})
	}

	it('fits a title that is allowed but too long to quote', () => {
		const title = 'shed '.repeat(39).trim()
		expect(eventSchema.safeParse(dumped(goals(title, 'x'))).success).toBe(false)
		expect(listGoals(expectFits(fitEvent(dumped(goals(title, 'x')))))[0]?.title).toBe(title)
	})

	it('splits a long dump into changes, keeping ids, order, words and steps with their goal', () => {
		const list = Array.from({ length: 50 }, (_, i) =>
			goals(`Thing ${i}`, `g${i}`, i % 3 > 0),
		).flat()
		const fitted = fitEvent(dumped(list))
		expect(fitted.map((e) => e.id)).toEqual(['dump', 'dump:2', 'dump:3'])
		expect(fitted.map((e) => e.type === 'dumped' && e.text)).toEqual(['typed', '', ''])
		expect(listGoals(expectFits(fitted)).map((g) => g.id)).toEqual(list.map((g) => g.id))
	})

	it('takes out what the database cannot hold, and nothing that only looks like it', () => {
		const [event] = fitEvent(dumped(goals('bad\0paste', 'x'), 'bad\0paste \\u0000 "'))
		expect(event).toMatchObject({ text: 'badpaste \\u0000 "' })
		expect(JSON.stringify(event)).not.toMatch(/(?<!\\)\\u0000/)
	})

	it('fits a guess of over 10 hours', () => {
		const [goal] = goals('Big one', 'x', false)
		if (!goal) throw new Error('No goal')
		expectFits(fitEvent(dumped([{ ...goal, smart: { ...goal.smart, minutes: 900 } }])))
	})

	it("fits Nudge's own words around a title of the full 200 characters", () => {
		const title = 'x'.repeat(200)
		const s = session()
		s.dump('call mum\nsort out the garage')
		const [small, big, step] = listGoals(s.state())
		if (!small || !big || !step) throw new Error('No goals')
		s.run({ type: 'edit', goalId: small.id, title, patch: { specific: title } })
		const asked = {
			id: 'a',
			at,
			type: 'asked' as const,
			goalId: big.id,
			card: nextStepCard(title, [], context()),
		}
		const answered = {
			id: 'b',
			at,
			type: 'answered' as const,
			goalId: big.id,
			cardId: asked.card.id,
			optionId: null,
			answer: 'x',
			effect: { kind: 'step' as const, step: makeStep({ ...big, title }, 'x', 5, context()) },
		}
		s.run({ type: 'finish', goalId: small.id, outcome: 'failed' })
		const retried = decide(
			s.state(),
			{ type: 'reflect', goalId: small.id, reflection: {}, retry: true },
			context(),
		)
		if (!retried.ok) throw new Error(retried.message)
		for (const event of [asked, answered, ...retried.events]) {
			expect(eventSchema.safeParse(event).success).toBe(false)
			for (const fitted of fitEvent(event))
				expect(eventSchema.safeParse(fitted).error).toBeUndefined()
		}
		// The start of a second try's title goes before any of the person's own words do.
		expect(retried.events.flatMap(fitEvent)[0]).toMatchObject({ retry: { title } })
	})
})
