import { describe, expect, it } from 'vitest'
import { slipWords } from '@/components/slipWords'
import { kindWords } from '../afterFailing'
import { callIt, isNotForAList, saysPlainly } from '../distress'
import { doneLine } from '../doneLine'
import { newsNow, whatHappened } from '../elsewhere'
import { doingIn, isThere, mayBeAll } from '../onScreen'
import type { Goal, NudgeState } from '../types'
import { whyNotUndone } from '../undo'
import { NOW, olderBigger, session } from './helpers'

/** Lists from before Nudge held worrying words back. Nudge never says those back (ADR 11). */
const WORRYING = 'Kill myself'
const LISTS = {
	'the thing itself': { bigger: WORRYING, step: 'Open the drawer' },
	'a step of something ordinary': { bigger: 'Sort the loft', step: WORRYING },
}

const STATUSES: Partial<Goal>[] = [
	{ status: 'ready' },
	{ status: 'agreed' },
	{ status: 'shaping' },
	{ status: 'split' },
	{ status: 'succeeded' },
	{ status: 'failed' },
	{ status: 'removed' },
	{ status: 'removed', isUndone: true },
	{ status: 'removed', replacedBy: 'other' },
]

describe.each(Object.entries(LISTS))('a worrying name on %s', (_, { bigger, step }) => {
	const list = session(NOW, [olderBigger(bigger, step)])
	list.dump('call mum')
	const before = list.state()
	const [big, small, mum] = [list.goal(bigger), list.goal(step), list.goal('Call mum')]
	const withGoals = (agreedId: string | null, ...goals: Goal[]): NudgeState => ({
		...before,
		agreedId,
		goals: { ...before.goals, ...Object.fromEntries(goals.map((goal) => [goal.id, goal])) },
	})
	const worrying = [big, small].filter((goal) => isNotForAList(goal, before))

	it('is known to be one', () => {
		expect(worrying.some(({ title }) => title === WORRYING)).toBe(true)
		expect(isNotForAList(small, before)).toBe(true)
	})

	it.each(STATUSES)('is never in what’s said about it, as %o', (is) => {
		for (const main of [big, small]) {
			const goal = { ...main, ...is }
			const nothingDoing = withGoals(null, goal)
			const said = [
				callIt(goal, nothingDoing),
				whatHappened(goal.id, nothingDoing),
				whatHappened(goal.id, withGoals(mum.id, goal)),
				newsNow({ about: goal.id }, nothingDoing),
				// When it's the other one, which pushed something else aside.
				whatHappened(mum.id, withGoals(goal.id, goal)),
				whyNotUndone(goal, nothingDoing),
				whyNotUndone(small, nothingDoing),
				...[0, 1, 5].map((today) => doneLine(goal, nothingDoing, today)),
				doneLine(small, withGoals(null, { ...goal, stepsDone: [step] }), 1),
				...(['done', 'failed', 'removed', 'becameATask'] as const).map((what) =>
					slipWords({ goalId: goal.id, name: callIt(goal, nothingDoing), what, isSeveral: false }),
				),
				...([undefined, 'not-wanted', 'too-big'] as const).map((why) =>
					kindWords(small, { next: 'let-go', ...(why ? { why } : {}) }, nothingDoing),
				),
			]
			expect(said.join('\n')).not.toMatch(/kill/i)
		}
	})

	it('is never on a screen of its own', () => {
		for (const main of worrying) {
			const doing = withGoals(main.id, { ...main, status: 'agreed' })
			expect(doingIn(doing)).toBeUndefined()
			expect(isThere('doing', main.id, doing)).toBe(false)
			const asks = withGoals(null, {
				...main,
				status: 'split',
				card: { id: 'c', question: '?', hint: '', options: [] } as unknown as Goal['card'],
			})
			expect(mayBeAll(main.id, asks)).toBeUndefined()
			expect(isThere('isThatAll', main.id, asks)).toBe(false)
		}
	})
})

it('goes along with someone who says it’s nothing like that, and so for its steps', () => {
	const added = olderBigger('Kill off the weeds or myself trying', WORRYING)
	const list = session(NOW, [
		{
			...added,
			goals: added.goals.map((goal) =>
				goal.parentId ? goal : { ...goal, isOrdinary: true as const },
			),
		},
	])
	// Except for a plain statement, which nobody can have meant as something to do.
	expect(isNotForAList(list.goal(WORRYING), list.state())).toBe(saysPlainly(WORRYING))
	const step = { ...list.goal(WORRYING), title: 'Say bye to grandma before I go' }
	expect(isNotForAList({ ...step, parentId: null }, list.state())).toBe(true)
	expect(isNotForAList({ ...step }, list.state())).toBe(false)
})

it('still asks and shows what has an ordinary name', () => {
	const list = session()
	list.dump('call mum')
	const mum = list.goal('Call mum')
	list.run({ type: 'agree', goalId: mum.id })
	expect(doingIn(list.state())?.title).toBe('Call mum')
	expect(isThere('doing', mum.id, list.state())).toBe(true)
})

describe('news of something done elsewhere', () => {
	const done = () => {
		const list = session()
		list.dump('call mum\nbuy milk')
		const { id } = list.goal('Call mum')
		list.run({ type: 'agree', goalId: id })
		return { list, id, did: list.run({ type: 'finish', goalId: id, outcome: 'succeeded' }) }
	}

	it('goes once that’s undone and is being done again, as home says so', () => {
		const { list, id, did } = done()
		const news = { about: id }
		expect(newsNow(news, list.state())).toBe('“Call mum” was marked done on another device or tab.')
		list.undo(did)
		expect(newsNow(news, list.state())).toBe('')
	})

	it('says so once that’s undone but isn’t being done', () => {
		const { list, id, did } = done()
		list.run({ type: 'agree', goalId: list.goal('Buy milk').id })
		list.undo(did)
		expect(newsNow({ about: id }, list.state())).toBe(
			'“Call mum” is back on your list. It was undone on another device or tab.',
		)
	})
})
