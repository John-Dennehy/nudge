import { expect, type Locator } from '@playwright/test'

/** The narrowest phone in use. New words have to fit on one line at this width. */
export const SMALL_PHONE = { width: 320, height: 640 }

/** Checks that words show in full on one line, where they really are on the page. */
export async function expectOneLine(words: Locator) {
	await expect(words).toBeVisible()
	const shown = await words.evaluate(async (element) => {
		await document.fonts.ready
		const range = document.createRange()
		range.selectNodeContents(element)
		const tops = [...range.getClientRects()].filter((r) => r.width).map((r) => Math.round(r.top))
		return { lines: new Set(tops).size, tooWide: element.scrollWidth > element.clientWidth }
	})
	expect(shown, (await words.textContent()) ?? '').toEqual({ lines: 1, tooWide: false })
}
