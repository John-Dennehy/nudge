import { describe, expect, it } from 'vitest'
import { draftToGoals } from '../decide'
import { eventSchema } from '../events'
import { listGoals } from '../journal'
import { MAX_GOALS, MAX_SAVE_BYTES, MAX_TEXT, sizeOf } from '../limits'
import type { NudgeEvent } from '../types'
import { draftFromSuggestion, untangle } from '../untangle'
import { context, NOW, session } from './helpers'

/** What the add box takes. */
const BOX = 4000
const fill = (text: string) => text.repeat(Math.ceil(BOX / text.length)).slice(0, BOX)

/** The server takes each change as it is, with nothing altered. */
function expectTaken(events: NudgeEvent[]) {
	for (const event of events) expect(eventSchema.parse(event)).toEqual(event)
	expect(sizeOf(events)).toBeLessThan(MAX_SAVE_BYTES)
}

describe('limits', () => {
	for (const [what, text, count] of [
		// "ß" becomes "SS", so it's the only single letter that counts as an idea.
		['as many goals as it can make', fill('ß;'), MAX_GOALS],
		['two letters to a line', 'ab\n'.repeat(1333), 2666],
		['one word', 'x'.repeat(BOX), 2],
		['one word after a verb', `clean ${'x'.repeat(BOX - 6)}`, 1],
		['three bytes a letter', '漢'.repeat(BOX), 2],
		['characters that take six to send', fill('\u0001'), 2],
	] as const) {
		it(`take a full box: ${what}`, () => {
			const s = session()
			s.dump(text)
			expect(listGoals(s.state())).toHaveLength(count)
			expectTaken(s.events)
		})
	}

	it('leave room for the biggest dump the box can make, with ids as long as real ones', () => {
		const ctx = { ...context(), newId: () => crypto.randomUUID() }
		const goals = untangle(fill('ß;'), { now: NOW }).flatMap((draft) => draftToGoals(draft, ctx))
		expect(goals).toHaveLength(MAX_GOALS)
		expectTaken([
			{ id: ctx.newId(), at: NOW.toISOString(), type: 'dumped', text: fill('ß;'), goals },
		])
	})

	it('take everything that can happen to a thought that fills the box', () => {
		const s = session()
		s.dump(`sort out tax-${'x'.repeat(BOX - 13)}`)
		const [big, step] = listGoals(s.state())
		if (!big || !step) throw new Error('No goals')
		expect(big.title).toHaveLength(BOX)
		s.run({ type: 'finish', goalId: step.id, outcome: 'succeeded' })
		let latest = listGoals(s.state()).at(-1)
		// Trying again puts "Just start:" in front of the last try.
		for (let i = 0; i < 20 && latest; i++) {
			s.run({ type: 'agree', goalId: latest.id })
			s.run({ type: 'finish', goalId: latest.id, outcome: 'failed' })
			s.run({ type: 'reflect', goalId: latest.id, reflection: {}, goOn: 'again' })
			latest = listGoals(s.state()).at(-1)
		}
		s.run({ type: 'edit', goalId: latest?.id ?? '', title: 'y'.repeat(BOX), patch: {} })
		expectTaken(s.events)
	})

	it('take the most the AI can send back', () => {
		const suggestion = {
			title: 'x'.repeat(160),
			big: true,
			minutes: 600,
			specific: null,
			measurable: null,
			relevant: 'y'.repeat(160),
			when: null,
			starters: [1, 2, 3].map((n) => ({ title: `${n}`.repeat(160), minutes: 60 })),
		}
		const drafts = Array.from({ length: 20 }, () =>
			draftFromSuggestion(suggestion, 'typed', { now: NOW }),
		)
		const ctx = context()
		const goals = drafts.flatMap((draft) => draftToGoals(draft, ctx))
		expect(goals).toHaveLength(40)
		expectTaken([{ id: 'ai', at: NOW.toISOString(), type: 'dumped', text: 'typed', goals }])
	})

	it('take every task from the first version of Nudge at once', () => {
		const s = session()
		s.dump('sort out the garage\n'.repeat(200))
		const goals = s.events.flatMap((e) => ('goals' in e ? e.goals : []))
		expectTaken([{ id: 'i', at: NOW.toISOString(), type: 'imported', goals }])
	})

	it('are still limits', () => {
		const s = session()
		s.dump('call mum')
		const [event] = s.events
		if (event?.type !== 'dumped') throw new Error('No dump')
		const [goal] = event.goals
		if (!goal) throw new Error('No goal')
		const refuses = (changed: object) =>
			expect(eventSchema.safeParse({ ...event, ...changed }).success).toBe(false)
		refuses({ goals: [{ ...goal, title: 'x'.repeat(MAX_TEXT + 1) }] })
		refuses({ goals: Array.from({ length: MAX_GOALS + 1 }, () => goal) })
		refuses({ text: 'x'.repeat(BOX + 1) })
	})
})
