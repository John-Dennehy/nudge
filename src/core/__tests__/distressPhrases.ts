import { readFileSync } from 'node:fs'

/** The lists are plain text, so that adding an entry to one can't undo another. */
function sectionsOf(file: string): Record<string, string[]> {
	const text = readFileSync(new URL(file, import.meta.url), 'utf8')
	const [, ...sections] = text.split(/^# /m)
	return Object.fromEntries(
		sections.map((section) => {
			const [name = '', ...lines] = section.trim().split('\n')
			return [name, lines]
		}),
	)
}

export const { missed: MISSED = [], ...FOUND } = sectionsOf('./showsThePanel.txt')
export const { ordinary: ORDINARY = [], 'shown anyway': SHOWN_ANYWAY = [] } =
	sectionsOf('./ordinary.txt')
