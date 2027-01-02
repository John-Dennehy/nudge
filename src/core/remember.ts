/**
 * Remembers what some words were found to mean. Reading them is slow on a phone, and every change
 * makes all the goals afresh, so anything remembered by goal would be read again after every tap.
 * The key has to hold everything the answer goes by, and the same key must always mean the same.
 */
export function remembering<Answer>(most = 1000) {
	const known = new Map<string, Answer>()
	return (key: string, workOut: () => Answer): Answer => {
		if (known.has(key)) return known.get(key) as Answer
		const answer = workOut()
		// The oldest goes first, so that it never grows for as long as the page is open.
		if (known.size >= most) known.delete(known.keys().next().value as string)
		known.set(key, answer)
		return answer
	}
}
