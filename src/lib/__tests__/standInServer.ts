import { vi } from 'vitest'
import type { WhyRefused } from '@/core/refusals'
import type { NudgeEvent } from '@/core/types'
import { acceptBatch, saveSchema } from '@/server/accept'
import { appendEvents, loadJournal } from '@/server/journal'

/** The server's own checks, on a list in memory. The test has to mock '@/server/journal'. */
export function startServer(list: NudgeEvent[] = []) {
	const server = {
		list,
		asked: 0,
		isDown: false,
		/** Calls are never answered, until the browser gives up on them. */
		hangs: false,
		/** It saves, but the answer never arrives. */
		losesAnswers: false,
		/** It won't take anything with these words in it. */
		refuses: null as string | null,
		why: 'doesNotFit' as WhyRefused,
		/** How far this device's clock is ahead of it. */
		ahead: 0,
	}
	const now = () => new Date(Date.now() - server.ahead)
	const answer = async (work: () => unknown, signal?: AbortSignal) => {
		server.asked++
		// A save sent again for ever ends the test instead of hanging it.
		if (server.asked > 1000) throw new Error('Asked again and again')
		if (server.hangs)
			await new Promise((_, fail) => {
				signal?.addEventListener('abort', () => fail(signal.reason))
			})
		if (server.isDown) throw new Error('offline')
		const result = work()
		if (server.losesAnswers) throw new Error('offline')
		return JSON.parse(JSON.stringify(result))
	}
	vi.mocked(loadJournal).mockImplementation((({ signal }: { signal?: AbortSignal }) =>
		answer(() => ({ events: server.list, seq: server.list.length, ai: false }), signal)) as never)
	vi.mocked(appendEvents).mockImplementation(((call: { data: unknown; signal?: AbortSignal }) =>
		answer(() => {
			const { afterSeq, events } = saveSchema.parse(JSON.parse(JSON.stringify(call.data)))
			const seq = server.list.length
			if (afterSeq !== seq) return { ok: false, conflict: true, seq }
			const { refuses, why } = server
			const at = events.findIndex((e) => refuses && JSON.stringify(e).includes(refuses))
			if (at >= 0) return { ok: false, conflict: false, reason: 'No', why, at }
			const verdict = acceptBatch(server.list, events, now())
			if (!verdict.ok) return { ...verdict, conflict: false }
			server.list = [...server.list, ...events]
			return { ok: true, seq: server.list.length }
		}, call.signal)) as never)
	return server
}
