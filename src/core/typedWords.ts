import { cleanIdea, thoughtsIn } from './ideas'
import type { Goal } from './types'

/**
 * What someone typed about a goal, before Nudge split it up and gave it a shorter name. "Book the
 * vet to come and put Bella to sleep" is called "Book the vet to come", and the rest still matters.
 */
export interface TypedWords {
	/** What it was in the middle of saying, up to the nearest comma. */
	here: string
	/** The rest of the sentence. All of it, if Nudge can't tell which part is the name. */
	around: string
}

const wordsOf = (text: string) =>
	new Set(
		text
			.toLowerCase()
			.replace(/’/g, "'")
			.match(/[\p{L}\d']+/gu) ?? [],
	)

/** Whichever shares the most words with the name. The first of them, if that's several. */
function nearest(all: string[], name: string): string | undefined {
	const named = wordsOf(name)
	const shared = all.map((each) => [...wordsOf(each)].filter((word) => named.has(word)).length)
	const most = Math.max(...shared)
	return most > 0 ? all[shared.indexOf(most)] : undefined
}

const seen = new WeakMap<object, TypedWords | null>()

export function typedWords({ dumpedAs }: Goal): TypedWords | null {
	if (!dumpedAs?.text) return null
	const before = seen.get(dumpedAs)
	if (before !== undefined) return before
	const { title, text } = dumpedAs
	const sentences = thoughtsIn(text)
	const isIt = (thought: string) => cleanIdea(thought) === title
	const exactly = sentences.find(({ thoughts }) => thoughts.some(isIt))
	const sentence =
		exactly?.sentence ??
		nearest(
			sentences.map(({ sentence }) => sentence),
			title,
		)
	const words = sentence
		? {
				here: nearest(sentence.split(/,\s*/), title) ?? sentence,
				around: exactly
					? exactly.thoughts.filter((thought) => !isIt(thought)).join('\n')
					: sentence,
			}
		: null
	seen.set(dumpedAs, words)
	return words
}
