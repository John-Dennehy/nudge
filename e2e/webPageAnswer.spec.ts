import { expect, type Locator, type Page, type Route, test } from '@playwright/test'

/** A Wi-Fi sign-in page answers every call. It used to be taken as a save, and sent again at once. */
test('a save answered by a web page waits before it is sent again, and lands once', async ({
	page,
}) => {
	const status = (text: RegExp) => page.getByRole('status').filter({ hasText: text })
	const goal = page.getByRole('button', { name: /^Call the bank · / })
	await page.clock.install()
	await page.goto('/today')
	await expect(status(/^Saved$/)).toBeVisible()

	let calls = 0
	await page.route('**/_serverFn/**', (route) => {
		calls++
		return route.fulfill({ contentType: 'text/html', body: '<h1>Sign in to the Wi-Fi</h1>' })
	})
	await page.getByRole('textbox', { name: /on your mind/ }).fill('call the bank')
	await page.getByRole('button', { name: /^(Untangle it|Add)$/ }).click()
	await expect(status(/^Offline/)).toBeVisible()
	await expect(goal).toHaveCount(1)
	const before = calls
	await page.waitForTimeout(1000)
	expect(calls).toBe(before)

	await page.unroute('**/_serverFn/**')
	await page.clock.fastForward(10_000)
	await expect(status(/^Saved$/)).toBeVisible()
	await page.evaluate(() => localStorage.clear())
	await page.reload()
	await expect(status(/^Saved$/)).toBeVisible()
	await expect(goal).toHaveCount(1)
})

const FAILED = 'That didn’t work. Try again.'

/** Stands in for a Wi-Fi sign-in page, or for no connection at all. */
const INSTEAD = {
	'a web page answers': (route: Route) =>
		route.fulfill({ contentType: 'text/html', body: '<h1>Sign in to the Wi-Fi</h1>' }),
	'there is no connection': (route: Route) => route.abort(),
}

/** Checks that words show in full on one line at 320 wide. */
async function expectOneLine(page: Page, words: Locator) {
	const before = page.viewportSize()
	await page.setViewportSize({ width: 320, height: 640 })
	const lines = await words.evaluate(async (element) => {
		await document.fonts.ready
		const range = document.createRange()
		range.selectNodeContents(element)
		return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size
	})
	expect(lines).toBe(1)
	if (before) await page.setViewportSize(before)
}

for (const [when, answer] of Object.entries(INSTEAD)) {
	test(`"Delete everything" says it did not work when ${when}, and keeps the goals`, async ({
		page,
	}) => {
		const goal = page.getByRole('button', { name: /^Call the bank · / })
		const saved = page.getByRole('status').filter({ hasText: /^Saved$/ })
		await page.goto('/today')
		await page.getByRole('textbox', { name: /on your mind/i }).fill('call the bank')
		await page.getByRole('button', { name: /^(Untangle it|Add)$/ }).click()
		await expect(goal).toHaveCount(1)
		await expect(saved).toBeVisible()
		await page.goto('/progress')
		await page.getByRole('button', { name: 'Delete everything' }).click()

		await page.route('**/_serverFn/**', answer)
		await page.getByRole('button', { name: 'Yes, delete it all' }).click()
		const sorry = page.getByRole('alert').filter({ hasText: FAILED })
		await expect(sorry).toBeVisible()
		await expect(page).toHaveURL(/\/progress$/)
		await expectOneLine(page, sorry)

		// The goals are still here, and the next try works.
		await page.unroute('**/_serverFn/**')
		const look = await page.context().newPage()
		await look.goto('/today')
		await expect(look.getByRole('button', { name: /^Call the bank · / })).toHaveCount(1)
		await look.close()
		await page.getByRole('button', { name: 'Yes, delete it all' }).click()
		await expect(page).not.toHaveURL(/\/progress$/)
		await page.goto('/today')
		await expect(page.getByRole('textbox', { name: /on your mind/i })).toBeVisible()
		await expect(goal).toHaveCount(0)
	})

	test(`"Get a linking code" and "Link this device" say so when ${when}`, async ({ page }) => {
		await page.goto('/progress')
		const getCode = page.getByRole('button', { name: 'Get a linking code' })
		await expect(getCode).toBeVisible()
		const sorry = page.getByRole('alert').filter({ hasText: FAILED })
		await page.route('**/_serverFn/**', answer)
		await getCode.click()
		await expect(sorry).toHaveCount(1)
		await expectOneLine(page, sorry)
		await expect(getCode).toBeVisible()
		await expect(page.getByText(/On the other device, open Progress/)).toHaveCount(0)

		await page.getByRole('textbox', { name: /code from another device/ }).fill('maple-otter-42')
		await page.getByRole('button', { name: 'Link this device' }).click()
		await expect(sorry).toHaveCount(2)
		await expect(page).toHaveURL(/\/progress$/)

		await page.unroute('**/_serverFn/**')
		await getCode.click()
		await expect(page.locator('strong.font-mono')).toHaveText(/\w+-\w+-\d+/)
	})
}
