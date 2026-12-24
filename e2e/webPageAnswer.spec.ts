import { expect, test } from '@playwright/test'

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
	await page.getByRole('textbox', { name: /on your mind/i }).fill('call the bank')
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
