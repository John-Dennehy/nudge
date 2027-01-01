import { readdirSync, readFileSync } from 'node:fs'
import { join } from 'node:path'
import { expect, it } from 'vitest'

/** From docs/design/README.md: imports only go down a layer, and no layer knows how goals are kept. */
const NOT_ALLOWED = {
	atoms: /molecules|organisms|core|lib|server|routes/,
	molecules: /organisms|core\/(?!dates)|lib|server|routes/,
	organisms: /core\/(?!dates)|lib|server|routes/,
}

const RAW_COLOUR = /#[0-9a-f]{3,8}\b|\b(?:rgb|hsl|oklch)a?\(/i

for (const [layer, notAllowed] of Object.entries(NOT_ALLOWED)) {
	it(`${layer} only use what is below them, and colours by name`, () => {
		const folder = join('src/components', layer)
		const files = readdirSync(folder).filter((file) => /(?<!\.test)\.tsx?$/.test(file))
		expect(files.length).toBeGreaterThan(0)
		for (const file of files) {
			const source = readFileSync(join(folder, file), 'utf8')
			const imported = [...source.matchAll(/from '(@\/|\.)([^']*)'/g)].map(
				(match) => match[2] ?? '',
			)
			expect(imported.filter((path) => notAllowed.test(path))).toEqual([])
			expect(source).not.toMatch(RAW_COLOUR)
		}
	})
}
