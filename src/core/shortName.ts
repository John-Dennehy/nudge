/** Longer than this, and a name would make a short line too long to take in. */
const SHORT = 40

/** A name can stop just before one of these and still make sense. */
const NEW_PART =
	/^(?:and|or|but|so|because|about|whether|if|that|which|who|where|when|while|before|after|until|for|from|with|into|at|by)$/i

/** Cuts at a whole word, unless most of it is one long word, such as a web address. */
export function shorten(name: string, most: number): string {
	if (name.length <= most) return name
	const start = name.slice(0, most)
	const wholeWords = /\s/.test(name.charAt(most)) ? start : start.replace(/\s+\S*$/, '')
	const kept = wholeWords.length >= most / 2 ? wholeWords : start
	return `${kept.trimEnd().replace(/[,;:.]+$/, '')}…`
}

/**
 * A goal's name for use inside a sentence: all of it if it's short, or else as much as makes sense
 * by itself, such as "Ask the neighbours…", or as many whole words as fit.
 */
export function shortName(title: string): string {
	if (title.length <= SHORT) return title
	const words = title.slice(0, SHORT + 1).split(/\s+/)
	// The last word may have been cut through, but one that starts a new part is only a place to stop.
	for (let end = words.length - 1; end >= 2; end--) {
		if (NEW_PART.test(words[end] ?? '') && !NEW_PART.test(words[end - 1] ?? ''))
			return `${words
				.slice(0, end)
				.join(' ')
				.replace(/[,;:.]+$/, '')}…`
	}
	return shorten(title, SHORT)
}
