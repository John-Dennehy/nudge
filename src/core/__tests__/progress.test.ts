import { expect, it } from 'vitest'
import { howItWent } from '../progress'
import { NOW, session } from './helpers'

it('only says time ran out when the day had gone by', () => {
	const s = session()
	s.dump('ring the garage today\nbuy milk today')
	const garage = s.goal('Ring the garage').id
	s.run({ type: 'agree', goalId: garage })
	s.run({ type: 'finish', goalId: garage, outcome: 'failed' })
	s.setNow(new Date(NOW.getTime() + 2 * 24 * 60 * 60_000))
	s.run({ type: 'expire' })
	expect(howItWent(s.goal('Ring the garage'))).toBe('Failed: you gave it a go')
	expect(howItWent(s.goal('Buy milk'))).toBe('Failed: never started')
	const { finishedAt } = s.goal('Buy milk')
	expect(howItWent({ ...s.goal('Ring the garage'), finishedAt })).toBe('Failed: ran out of time')
})
