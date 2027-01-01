/**
 * Writes out things a pattern matches, so that tests can try every way of saying a day that the app
 * reads, straight from its own rules. Each choice in the pattern turns up at least once.
 */
export function sayings(pattern: RegExp): string[] {
	const { source } = pattern
	let at = 0
	const eat = (what: RegExp) => {
		const [found] = new RegExp(what.source, 'y').exec(source.slice(at)) ?? []
		at += found?.length ?? 0
		return found
	}

	/** Every choice once, with the first choice everywhere else. */
	const inARow = (parts: string[][]) => {
		const firsts = parts.map(([first = '']) => first)
		const others = parts.flatMap((choices, i) =>
			choices
				.slice(1)
				.map((choice) => [...firsts.slice(0, i), choice, ...firsts.slice(i + 1)].join('')),
		)
		return [firsts.join(''), ...others]
	}

	const readOne = (): string[] => {
		const look = eat(/\(\?<?[=!]/)
		if (look) {
			readChoices()
			return ['']
		}
		if (eat(/\((?:\?:|\?<\w+>)?/)) return readChoices()
		if (eat(/\\b/)) return ['']
		if (eat(/\\s/)) return [' ']
		if (eat(/\\d/)) return ['1', '2']
		const set = eat(/\[[^\]]*\]/)
		if (set) return [...set.slice(1, -1).replaceAll('\\', '')].slice(0, 2)
		return [(eat(/\\?./) ?? '').slice(-1)]
	}

	const readChoices = (): string[] => {
		const all: string[] = []
		let row: string[][] = []
		while (at < source.length && !eat(/\)/)) {
			if (eat(/\|/)) {
				all.push(...inARow(row))
				row = []
				continue
			}
			const one = readOne()
			if (eat(/[?*]/)) row.push(['', ...one])
			else {
				eat(/\+|\{[\d,]+\}/)
				row.push(one)
			}
		}
		return [...all, ...inARow(row)]
	}

	const whole = new RegExp(source, 'i')
	return [...new Set(readChoices())].filter((said) => whole.exec(said)?.[0] === said && said.trim())
}
