import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import * as server from '@/server/journal'
import type { appendEvents, loadJournal } from './askServer'

vi.mock('@/server/journal', () => ({ appendEvents: vi.fn(), loadJournal: vi.fn() }))

type Call = { signal: AbortSignal; fetch: typeof fetch }
const calls: Call[] = []

/** Never answers, but stops when told to. */
const hang = async (call: Call) => {
	calls.push(call)
	return new Promise<never>((_, reject) => {
		call.signal.addEventListener('abort', () => reject(new Error('stopped')))
	})
}

/** Starts a save and says whether it's still going, been given up on, or answered. */
let save: typeof appendEvents
let load: typeof loadJournal
let wentQuiet: (error: unknown) => boolean
function start(data: unknown = { afterSeq: 0, events: [] }) {
	const saving = { state: 'going' }
	save({ data } as Parameters<typeof appendEvents>[0]).then(
		() => {
			saving.state = 'answered'
		},
		(error) => {
			saving.state = wentQuiet(error) ? 'given up' : 'failed'
		},
	)
	return saving
}

async function expectGivenUpAfter(ms: number, data?: unknown) {
	const saving = start(data)
	await vi.advanceTimersByTimeAsync(ms - 1)
	expect(saving.state).toBe('going')
	await vi.advanceTimersByTimeAsync(1)
	expect(saving.state).toBe('given up')
}

const SMALL = { afterSeq: 0, events: [] }
const LIMIT = 15_000 + JSON.stringify(SMALL).length / 2

beforeEach(async () => {
	vi.resetModules()
	vi.resetAllMocks()
	vi.useFakeTimers()
	calls.length = 0
	vi.mocked(server.appendEvents).mockImplementation(hang as never)
	const fresh = await import('./askServer')
	save = fresh.appendEvents
	load = fresh.loadJournal
	wentQuiet = fresh.wentQuiet
})

afterEach(() => {
	vi.useRealTimers()
	vi.unstubAllGlobals()
})

it('gives up on a call with no answer, waiting longer each time until there is one, up to 8 times as long', async () => {
	for (const times of [1, 2, 4, 8, 8, 8]) await expectGivenUpAfter(Math.ceil(LIMIT * times))
	vi.mocked(server.appendEvents).mockResolvedValueOnce({ ok: true, seq: 1 } as never)
	const saving = start()
	await vi.advanceTimersByTimeAsync(0)
	expect(saving.state).toBe('answered')
	await expectGivenUpAfter(Math.ceil(LIMIT))
})

it('keeps the longer wait until an answer comes within the normal limit', async () => {
	const answerAfter = (ms: number) =>
		vi
			.mocked(server.appendEvents)
			.mockImplementationOnce((async () => new Promise((done) => setTimeout(done, ms))) as never)
	await expectGivenUpAfter(Math.ceil(LIMIT))
	answerAfter(16_000)
	const slow = start()
	await vi.advanceTimersByTimeAsync(16_000)
	expect(slow.state).toBe('answered')
	await expectGivenUpAfter(Math.ceil(LIMIT * 2))
	answerAfter(14_000)
	const normal = start()
	await vi.advanceTimersByTimeAsync(14_000)
	expect(normal.state).toBe('answered')
	await expectGivenUpAfter(Math.ceil(LIMIT))
})

it('shares the longer wait between loading and saving', async () => {
	vi.mocked(server.loadJournal).mockImplementation(hang as never)
	const loading = load({ data: { afterSeq: 0 } }).catch(wentQuiet)
	await vi.advanceTimersByTimeAsync(16_000)
	expect(await loading).toBe(true)
	await expectGivenUpAfter(Math.ceil(LIMIT * 2))
})

it('passes on any other failure as it is', async () => {
	vi.mocked(server.appendEvents).mockRejectedValueOnce(new Error('offline'))
	const saving = start()
	await vi.advanceTimersByTimeAsync(0)
	expect(saving.state).toBe('failed')
	await expectGivenUpAfter(Math.ceil(LIMIT))
})

/** The next call gets this answer after a while, and fails because of it, as a refusal does. */
function refuseAfter(ms: number, status: number) {
	const refusal = new Response('No', { status })
	vi.stubGlobal('fetch', () => new Promise((done) => setTimeout(() => done(refusal), ms)))
	vi.mocked(server.appendEvents).mockImplementationOnce((async (call: Call) => {
		throw await call.fetch('/')
	}) as never)
	return refusal
}

it.each([401, 503])(
	'ends the longer wait on a quick %i, and passes it on as it is',
	async (status) => {
		await expectGivenUpAfter(Math.ceil(LIMIT))
		const refusal = refuseAfter(1000, status)
		const failure = save({ data: SMALL }).catch((error) => error)
		await vi.advanceTimersByTimeAsync(1000)
		expect(await failure).toBe(refusal)
		await expectGivenUpAfter(Math.ceil(LIMIT))
	},
)

it('keeps the longer wait after a slow refusal, or a failure with no answer', async () => {
	await expectGivenUpAfter(Math.ceil(LIMIT))
	refuseAfter(16_000, 503)
	const slow = start()
	await vi.advanceTimersByTimeAsync(16_000)
	expect(slow.state).toBe('failed')
	vi.mocked(server.appendEvents).mockRejectedValueOnce(new Error('offline'))
	const offline = start()
	await vi.advanceTimersByTimeAsync(0)
	expect(offline.state).toBe('failed')
	await expectGivenUpAfter(Math.ceil(LIMIT * 2))
})

it('leaves a slow phone time to send a big change', async () => {
	const saving = start({ afterSeq: 0, events: ['x'.repeat(100_000)] })
	await vi.advanceTimersByTimeAsync(60_000)
	expect(saving.state).toBe('going')
	await vi.advanceTimersByTimeAsync(10_000)
	expect(saving.state).toBe('given up')
})

it('never gives up on an answer that is still arriving, only on one that stops', async () => {
	let send = (_: string) => {}
	const body = new ReadableStream<Uint8Array>({
		start(stream) {
			send = (text) => stream.enqueue(new TextEncoder().encode(text))
		},
	})
	vi.stubGlobal('fetch', async () => new Response(body))
	const saving = start()
	const answer = await calls[0]?.fetch('/')
	for (let i = 0; i < 10; i++) {
		await vi.advanceTimersByTimeAsync(10_000)
		send('piece')
	}
	await vi.advanceTimersByTimeAsync(10_000)
	expect(saving.state).toBe('going')
	expect(answer?.bodyUsed).toBe(false)
	await vi.advanceTimersByTimeAsync(10_000)
	expect(saving.state).toBe('given up')
})

it('leaves alone a call that brings its own limit', async () => {
	const { signal } = new AbortController()
	const options = { data: { afterSeq: 0, events: [] }, signal }
	void save(options as Parameters<typeof appendEvents>[0])
	expect(server.appendEvents).toHaveBeenCalledWith(options)
})
