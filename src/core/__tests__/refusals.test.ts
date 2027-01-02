import { expect, it } from 'vitest'
import { acceptBatch, MAX_EVENTS, saveSchema } from '@/server/accept'
import { MAX_SAVE_BYTES } from '../limits'
import { failedChecks, isWhyRefused } from '../refusals'
import type { NudgeEvent } from '../types'
import { NOW, session } from './helpers'

const dumped = (text: string, now = NOW) => {
	const s = session(now)
	s.dump(text)
	return s.events
}
/** What the browser makes of the server's own error. */
const checked = (events: unknown[]) => {
	try {
		saveSchema.parse({ afterSeq: 0, events })
	} catch (error) {
		return [...failedChecks(error)]
	}
	return []
}

it('says which change is wrong and why, with those before it fine', () => {
	const [fine] = dumped('call mum') as [NudgeEvent]
	const finish = { id: 'x', at: fine.at, type: 'finished', goalId: 'nowhere', outcome: 'failed' }
	expect(acceptBatch([], [fine, finish as NudgeEvent], NOW)).toMatchObject({
		ok: false,
		why: 'doesNotFit',
		at: 1,
	})
	const [early] = dumped('call mum', new Date(NOW.getTime() + 86_400_000)) as [NudgeEvent]
	const ahead = { ...early, id: 'ahead' }
	expect(acceptBatch([], [fine, ahead], NOW)).toMatchObject({ why: 'clockAhead', at: 1 })
})

it('says the list is full, from the first change that doesn’t fit', () => {
	const [fine] = dumped('call mum') as [NudgeEvent]
	const almost = Array.from({ length: MAX_EVENTS - 1 }, () => fine)
	const two = [
		{ ...fine, id: 'a' },
		{ ...fine, id: 'b' },
	]
	expect(acceptBatch(almost, two, NOW)).toMatchObject({ why: 'full', at: 1 })
})

it('finds the change that’s too big, and the one this server doesn’t know', () => {
	const [fine] = dumped('call mum') as [NudgeEvent]
	expect(checked([fine, { ...fine, text: 'a'.repeat(6000) }])).toEqual([[1, 'tooBig']])
	expect(checked([{ ...fine, type: 'sung' }, fine])).toEqual([[0, 'doesNotFit']])
	expect(checked([{ ...fine, text: 'a'.repeat(MAX_SAVE_BYTES + 1) }])).toEqual([[0, 'tooBig']])
})

it('makes nothing of other trouble, or of a server that gives no reason', () => {
	for (const error of [new Error('Failed to fetch'), new Response('Busy'), null, undefined])
		expect(failedChecks(error).size).toBe(0)
	expect(isWhyRefused('full')).toBe(true)
	for (const why of [undefined, null, 'No', 3]) expect(isWhyRefused(why)).toBe(false)
})
