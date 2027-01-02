/** Small letters with no punctuation: "I can't go on!" is "i cant go on". */
export const inPlainLetters = (words: string) =>
	words
		.toLowerCase()
		.replace(/['’‘`´ʼ′]/g, '')
		.replace(/[^a-z0-9]+/g, ' ')
		// "dieee" and "pleaseee"
		.replace(/([a-z])\1{2,}/g, '$1')
		.replace(/\b(?:wnat|watn|wnt)\b/g, 'want')
		.trim()

/** What's short for what, with the apostrophe gone or left as a gap: "ill" and "i ll" are "I'll". */
const SHORT_FOR: [RegExp, string][] = [
	[/\bi ?m\b/g, 'i am'],
	[/\bi ?ve\b/g, 'i have'],
	[/\b(?:id|i d)\b/g, 'i would'],
	// "When I'm ill" and "I feel ill" are about being poorly.
	[
		/(?<!\b(?:am|is|are|was|been|being|be|feel|feels|feeling|get|gets|getting|got|too|so|very|really|not|mentally|seriously|fall|a|an) )\bill\b|\bi ll\b/g,
		'i will',
	],
	[/\b(?:cannot|cant|can t)\b/g, 'can not'],
	[/\b(?:wont|won t)\b/g, 'will not'],
	[/\b(?:aint|ain t)\b/g, 'is not'],
	[/\b(do|does|did|is|are|was|were|have|has|had|would|could|should)n ?t\b/g, '$1 not'],
	[/\b(he|she|it|that|what|there|who)s\b/g, '$1 is'],
	[/ s\b/g, ' is'],
	[/\b(they|you|we) ?re\b/g, '$1 are'],
	[/\b(they|you) ?ll\b/g, '$1 will'],
	[/\b(?:hell|he ll)\b/g, 'he will'],
	[/\b(?:shell|she ll)\b/g, 'she will'],
	[/\b(they|you|we) ?ve\b/g, '$1 have'],
	[/\bwanna\b/g, 'want to'],
	[/\bgonna\b/g, 'going to'],
	[/\banymore\b/g, 'any more'],
	[/\b(?:cos|coz|cuz|cus|bc|cause)\b/g, 'because'],
	[/\bincase\b/g, 'in case'],
	[/\b(?:till|til)\b/g, 'until'],
]
/** Plain letters with nothing shortened, so that a list only has to have "I will" in it. */
export const inFull = (plain: string) =>
	SHORT_FOR.reduce((left, [short, full]) => left.replace(short, full), plain)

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
