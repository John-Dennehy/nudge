/**
 * Real browsers let one tab at a time talk to the server (browserCopy.ts). The one in the tests has
 * no such lock, so here's a stand-in: whoever asks for a name waits for everyone who asked before.
 */
export function standInLocks() {
	const last = new Map<string, Promise<unknown>>()
	return {
		request(name: string, options: LockOptions, work: () => Promise<unknown>) {
			const turn = (last.get(name) ?? Promise.resolve()).then(() => {
				options.signal?.throwIfAborted()
				return work()
			})
			last.set(
				name,
				turn.catch(() => {}),
			)
			return turn
		},
	}
}
