/** A hidden page isn't painted at all, and work mustn't wait for that. */
const LONGEST_MS = 100

/** Waits until what was just changed is on the screen, so that a long piece of work can't hide it. */
export const nextPaint = () =>
	new Promise<void>((resolve) => {
		requestAnimationFrame(() => setTimeout(resolve))
		setTimeout(resolve, LONGEST_MS)
	})
