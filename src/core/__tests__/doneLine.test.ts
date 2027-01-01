import { describe, expect, it } from 'vitest'
import { allDoneText, doneLine, enoughLine } from '../doneLine'
import { whatHappened } from '../elsewhere'
import { isPlainEnglish } from '../plainEnglish'
import { quietProgress } from '../progress'
import { mayBeFinished } from '../steps'
import { NOW, session } from './helpers'

type Session = ReturnType<typeof session>

const midnight = (now = NOW) => new Date(new Date(now).setHours(0, 0, 0, 0))
const doneToday = (s: Session, now = NOW) =>
	quietProgress(s.events, s.state(), midnight(now)).today.done

function finish(s: Session, title: string) {
	const { id } = s.goal(title)
	s.run({ type: 'agree', goalId: id })
	s.run({ type: 'finish', goalId: id, outcome: 'succeeded' })
	return doneLine(s.goal(title), s.state(), doneToday(s))
}

describe('what’s said once something’s done', () => {
	it('only ever counts what they did today', () => {
		const s = session()
		s.dump('call mum\ntext Jo\nwater the plants\nsweep the yard')
		const said = ['Call mum', 'Text Jo', 'Water the plants', 'Sweep the yard'].map((title) =>
			finish(s, title),
		)
		for (const [i, line] of said.entries()) {
			const numbers = line.match(/\d+/g) ?? []
			expect(numbers.every((number) => Number(number) === i + 1)).toBe(true)
			if (/\bone\b|That’s one/i.test(line)) expect(i).toBe(0)
			if (/\btwo\b/i.test(line)) expect(i).toBe(1)
		}
		expect(said[3]).toContain('4')
	})

	it('has every word whole, whichever line comes up', () => {
		const s = session()
		s.dump('call mum')
		finish(s, 'Call mum')
		const goal = s.goal('Call mum')
		for (const count of [1, 2, 3, 12])
			for (const id of ['a', 'b', 'c'])
				expect(doneLine({ ...goal, id }, s.state(), count)).not.toMatch(/\d[a-z]|[a-z]\d|#/i)
	})

	it('doesn’t count what was undone', () => {
		const s = session()
		s.dump('call mum\ntext Jo')
		const { id } = s.goal('Call mum')
		s.run({ type: 'agree', goalId: id })
		s.undo(s.run({ type: 'finish', goalId: id, outcome: 'succeeded' }))
		expect(doneToday(s)).toBe(0)
		finish(s, 'Text Jo')
		expect(doneToday(s)).toBe(1)
	})

	it('has nothing to count after midnight, and says something that’s still true', () => {
		const s = session()
		s.dump('call mum')
		finish(s, 'Call mum')
		expect(doneLine(s.goal('Call mum'), s.state(), 0)).toBe('And that counts.')
	})

	it('says how far along something bigger is, and never what’s next', () => {
		const s = session()
		s.dump('sort out my taxes')
		const lines = [1, 2].map(() => finish(s, s.stepOf('Sort out my taxes').title))
		expect(lines).toEqual([
			'That’s the first step of “Sort out my taxes”.',
			'That’s 2 steps of “Sort out my taxes” now.',
		])
	})

	it('says so when the whole of something is done', () => {
		const s = session()
		s.dump('sort out my taxes\nget fit')
		for (const title of ['Sort out my taxes', 'Get fit'])
			s.run({ type: 'complete', goalId: s.goal(title).id })
		const line = (title: string) => doneLine(s.goal(title), s.state(), 2)
		expect(line('Sort out my taxes')).toBe('All of “Sort out my taxes”. The whole thing.')
		expect(line('Get fit')).toBe('You got there: “Get fit”.')
	})

	it('is as kind about stopping', () => {
		expect(enoughLine(0).heading).toBe('No rush.')
		expect(enoughLine(3).heading).toBe('3 done today.')
		expect(allDoneText().filter((words) => !isPlainEnglish(words))).toEqual([])
	})
})

describe('what happened to something on another device', () => {
	const begun = () => {
		const s = session()
		s.dump('call mum\ntext Jo')
		const { id } = s.goal('Call mum')
		s.run({ type: 'agree', goalId: id })
		return { s, id, now: () => whatHappened(id, s.state()) }
	}

	it('says just what it was', () => {
		const done = begun()
		done.s.run({ type: 'finish', goalId: done.id, outcome: 'succeeded' })
		expect(done.now()).toBe('“Call mum” was marked done on another device or tab.')

		const failed = begun()
		failed.s.run({ type: 'finish', goalId: failed.id, outcome: 'failed' })
		expect(failed.now()).toBe('“Call mum” was marked as failed on another device or tab.')

		failed.s.run({ type: 'reflect', goalId: failed.id, reflection: {}, goOn: 'let-go' })
		expect(failed.now()).toBe('“Call mum” was let go on another device or tab.')

		const off = begun()
		off.s.run({ type: 'remove', goalId: off.id })
		expect(off.now()).toBe('“Call mum” came off your list on another device or tab.')

		const back = begun()
		back.s.run({ type: 'putBack', goalId: back.id })
		expect(back.now()).toBe('“Call mum” was put back on another device or tab.')

		const swapped = begun()
		swapped.s.run({ type: 'agree', goalId: swapped.s.goal('Text Jo').id })
		expect(swapped.now()).toBe(
			'“Text Jo” was started on another device or tab, so “Call mum” is back with the rest.',
		)
	})

	it('knows an undo from a change', () => {
		const { s, id, now } = begun()
		const did = s.run({ type: 'finish', goalId: id, outcome: 'succeeded' })
		s.setNow(new Date(NOW.getTime() + 60_000))
		s.undo(did)
		expect(now()).toBe('“Call mum” is back on your list. It was undone on another device or tab.')
	})

	it('says nothing about what this list never had', () => {
		expect(whatHappened('nope', session().state())).toBeNull()
	})
})

it('wonders if that was all of a job only once its steps come round again', () => {
	const s = session()
	s.dump('sort out my taxes\nget fit')
	const doStepOf = (title: string) => {
		const step = s.stepOf(title)
		s.run({ type: 'agree', goalId: step.id })
		s.run({ type: 'finish', goalId: step.id, outcome: 'succeeded' })
		return { step: step.title, wonders: mayBeFinished(s.goal(title)) }
	}
	const seen = new Set<string>()
	for (let steps = 0; steps < 6; steps++) {
		const { step, wonders } = doStepOf('Sort out my taxes')
		expect(wonders).toBe(seen.has(step))
		seen.add(step)
	}
	expect(seen.size).toBeLessThan(6)
	// A long-term goal is meant to come round again.
	for (let steps = 0; steps < 6; steps++) expect(doStepOf('Get fit').wonders).toBe(false)
})
