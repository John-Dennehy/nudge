import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'

/** Words about danger, abuse or grief never become a goal, and are never saved or sent anywhere. */

const box = (page: Page) => page.getByRole('textbox', { name: /on your mind/ })
const list = (page: Page) => page.getByRole('region', { name: /^Everything/ })
const panel = (page: Page) =>
	page.getByRole('region', { name: /not one for a list|a lot to carry/ })

async function write(page: Page, text: string) {
	await box(page).fill(text)
	await page.getByRole('button', { name: 'Untangle it' }).click()
}

/** Everything the page sends or keeps, to look for words that should be in neither. */
async function watch(page: Page) {
	const sent: string[] = []
	page.on('request', (request) => sent.push(`${request.url()} ${request.postData() ?? ''}`))
	page.on('console', (message) => sent.push(message.text()))
	await page.goto('/')
	return async () => {
		const kept = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
		return `${sent.join('\n')}\n${kept}`
	}
}

test('danger brings up someone to talk to, keeps the rest, and saves none of it', async ({
	page,
}) => {
	const everything = await watch(page)
	await write(page, 'I want to die. ring the dentist')
	await expect(panel(page)).toBeFocused()
	await expect(panel(page).getByRole('link', { name: 'Call 116 123' })).toHaveAttribute(
		'href',
		'tel:116123',
	)
	await expect(panel(page)).toContainText('Everything else you wrote is on your list.')
	await expect(list(page).getByRole('listitem')).toHaveCount(1)
	await expect(list(page)).toContainText('Ring the dentist')
	await expect(box(page)).toHaveValue('')
	await expect.poll(everything).toContain('ing the dentist')
	expect(await everything()).not.toMatch(/want to die/i)

	// It stays through anything else, until it's closed.
	await write(page, 'call mum')
	await expect(list(page).getByRole('listitem')).toHaveCount(2)
	await expect(panel(page)).toBeVisible()
	await panel(page).getByRole('button', { name: 'Close this' }).click()
	await expect(panel(page)).toHaveCount(0)
	await expect(box(page)).toBeFocused()
	expect(await everything()).not.toMatch(/want to die/i)
})

test('words Nudge took the wrong way go back in the box', async ({ page }) => {
	await page.goto('/')
	await write(page, 'my dad died')
	await expect(panel(page)).toContainText('It doesn’t have to be a job.')
	await panel(page).getByRole('button', { name: 'That’s not what I meant' }).click()
	await expect(panel(page)).toHaveCount(0)
	await expect(box(page)).toHaveValue('my dad died')
	await expect(box(page)).toBeFocused()
	await expect(list(page)).toHaveCount(0)
})

test('changing a goal’s name to something like that isn’t saved either', async ({ page }) => {
	const everything = await watch(page)
	await write(page, 'call mum')
	await list(page)
		.getByRole('button', { name: /^Call mum/ })
		.click()
	const name = page.getByLabel('What it is')
	await name.fill('he hit me again last night')
	await page.getByRole('button', { name: 'Save' }).click()
	await expect(panel(page).getByRole('link', { name: 'Call 0808 2000 247' })).toBeVisible()
	await panel(page).getByRole('button', { name: 'That’s not what I meant' }).click()
	await expect(name).toHaveValue('he hit me again last night')
	expect(await everything()).not.toMatch(/hit me/)
})

test('a note on how something went is kept without it', async ({ page }) => {
	const everything = await watch(page)
	await write(page, 'call mum')
	await page.getByRole('list', { name: 'Suggestions' }).getByRole('button').first().click()
	await page.getByTestId('agreed').getByRole('button', { name: 'Failed' }).click()
	const feedback = page.getByTestId('feedback')
	await feedback.getByRole('textbox').fill('the line was busy. I want to kill myself')
	await feedback.getByRole('button', { name: 'Save' }).click()
	await expect(panel(page)).toBeFocused()
	await expect.poll(everything).toContain('the line was busy')
	expect(await everything()).not.toMatch(/kill myself/)
})

for (const width of [320, 390, 1366]) {
	for (const colorScheme of ['light', 'dark'] as const) {
		test(`every panel fits and is accessible at ${width} wide in ${colorScheme}`, async ({
			page,
		}) => {
			await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
			await page.setViewportSize({ width, height: 780 })
			await page.goto('/')
			await write(page, 'call mum')
			for (const words of ['I want to die', 'my husband hits me', 'my dad died']) {
				await write(page, words)
				await expect(panel(page)).toBeFocused()
				expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
					width,
				)
				const { violations } = await new AxeBuilder({ page }).analyze()
				expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([])
			}
		})
	}
}
