/** Small letters with no punctuation: "I can't go on!" is "i cant go on". */
export const inPlainLetters = (words: string) =>
	words
		.toLowerCase()
		.replace(/['’`]/g, '')
		.replace(/[^a-z0-9]+/g, ' ')
		// "dieee" and "pleaseee"
		.replace(/([a-z])\1{2,}/g, '$1')
		.replace(/\b(?:wnat|watn|wnt)\b/g, 'want')
		.trim()

/** Real words that are one slip away from one that gets mended. */
const REAL_WORDS = new Set(
	'table tables tablet pill each teach reac ills bade lade lades lads trow here were blade razor medicine painkiller trust rope ropes'.split(
		' ',
	),
)

/** The ways one slip of a finger could change a word: letters swapped, left out or typed twice. */
function slipsIn(word: string): string[] {
	const places = [...word].map((_, at) => at)
	const swapped = places
		.slice(1)
		.map((at) => word.slice(0, at - 1) + word.charAt(at) + word.charAt(at - 1) + word.slice(at + 1))
	// In a short word, a letter less is too often another word: "can" from "cant".
	if (word.length < 5) return swapped
	const less = places.map((at) => word.slice(0, at) + word.slice(at + 1))
	const twice = places.map((at) => word.slice(0, at) + word.charAt(at) + word.slice(at))
	return [...swapped, ...less, ...twice]
}

/** Puts right a slip in any of these words. Getting ready takes a moment, so it waits to be asked. */
export function mending(words: string[], others: Record<string, string> = {}) {
	let slips: Map<string, string> | undefined
	const getReady = () => {
		const all = new Map(Object.entries(others))
		for (const word of words)
			for (const slip of slipsIn(word))
				if (!REAL_WORDS.has(slip) && !words.includes(slip)) all.set(slip, word)
		return all
	}
	return (plain: string) => {
		slips ??= getReady()
		const known = slips
		return plain
			.split(' ')
			.map((word) => known.get(word) ?? word)
			.join(' ')
	}
}
