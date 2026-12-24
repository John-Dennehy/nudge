import type { AddressInfo } from 'node:net'
import { connect, createServer, type Socket } from 'node:net'

/**
 * A line between the browser and Nudge that can hang without dropping, as a phone's does when the
 * signal goes. What's sent down a hung connection is never heard of again, even once it's back.
 */
export async function phoneLine(port: number) {
	const line = {
		/** Nothing more reaches Nudge. */
		sendingHangs: false,
		/** Nudge gets everything, but no more than this many bytes of an answer come back. */
		answersHangAfter: Number.POSITIVE_INFINITY,
		/** Bytes a second, each way. */
		sendsAt: Number.POSITIVE_INFINITY,
		answersAt: Number.POSITIVE_INFINITY,
		url: '',
		close: () => {},
	}
	const open = new Set<Socket>()

	/** Passes on pieces in order, no faster than the line allows. */
	function pass(from: Socket, to: Socket, rate: () => number, room: (size: number) => number) {
		let queue = Promise.resolve()
		let hung = false
		from.on('data', (data) => {
			queue = queue.then(async () => {
				for (let at = 0; at < data.length && !hung; ) {
					const size = Math.min(data.length - at, Math.max(1, Math.ceil(rate() / 10)))
					const allowed = room(size)
					if (allowed < size) hung = true
					if (to.writable && allowed > 0) to.write(data.subarray(at, at + allowed))
					at += size
					if (Number.isFinite(rate())) await new Promise((resolve) => setTimeout(resolve, 100))
				}
			})
		})
		from.on('close', () => void queue.then(() => hung || to.end()))
		from.on('error', () => {})
	}

	const server = createServer((browser) => {
		const nudge = connect(port, 'localhost')
		for (const socket of [browser, nudge]) {
			open.add(socket)
			socket.on('close', () => open.delete(socket))
		}
		pass(
			browser,
			nudge,
			() => line.sendsAt,
			(size) => (line.sendingHangs ? 0 : size),
		)
		let answered = 0
		browser.on('data', () => {
			answered = 0
		})
		pass(
			nudge,
			browser,
			() => line.answersAt,
			(size) => {
				const allowed = Math.max(0, Math.min(size, line.answersHangAfter - answered))
				answered += size
				return allowed
			},
		)
	})
	await new Promise<void>((resolve) => server.listen(0, 'localhost', resolve))
	line.url = `http://localhost:${(server.address() as AddressInfo).port}`
	line.close = () => {
		server.close()
		for (const socket of open) socket.destroy()
	}
	return line
}
