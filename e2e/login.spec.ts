import { expect, type Page, test } from '@playwright/test'
import { LOGIN_PORT, TEST_PASSWORD } from '../playwright.config'

test.use({ baseURL: `http://localhost:${LOGIN_PORT}` })

async function logIn(page: Page, password = TEST_PASSWORD) {
	await page.getByLabel('Password').fill(password)
	await page.getByRole('button', { name: 'Log in' }).click()
}

async function dump(page: Page, text: string) {
	await page.goto('/today')
	await page.getByRole('textbox', { name: /on your mind/ }).fill(text)
	await page.getByRole('button', { name: 'Untangle it' }).click()
}

const spaceOf = async (page: Page) =>
	(await page.context().cookies()).find((c) => c.name === 'nudge_space')?.value

test('nothing opens without the password', async ({ page, request }) => {
	for (const address of ['/', '/today', '/progress']) {
		await page.goto(address)
		await expect(page).toHaveURL(/\/login$/)
	}
	expect(await spaceOf(page)).toBeUndefined()

	await logIn(page, 'not it')
	await expect(page.getByRole('alert')).toContainText('didn’t work')
	await logIn(page)
	await expect(page).toHaveURL(/:\d+\/$/)

	// The server's own calls are shut too, not just the pages.
	const call = page.waitForRequest(/_serverFn/)
	await page.goto('/today')
	const headers = { 'x-tsr-serverFn': 'true', 'sec-fetch-site': 'same-origin' }
	const address = (await call).url()
	expect((await request.get(address, { headers })).status()).toBe(401)
	expect((await page.request.get(address, { headers })).status()).toBe(200)
	const crossSite = { ...headers, 'sec-fetch-site': 'cross-site' }
	expect((await page.request.get(address, { headers: crossSite })).status()).toBe(403)
})

test('a list from before the login is still there after it', async ({ page, context }) => {
	await page.goto('/')
	await logIn(page)
	await dump(page, 'water the plants today')
	await expect(page.getByText('Saved', { exact: true })).toBeVisible()
	const space = await spaceOf(page)
	expect(space).toBeTruthy()

	// A browser from before the login: it has its space, but has never logged in. The copy in
	// the browser goes too, to prove the list comes back from the server.
	await context.clearCookies({ name: 'nudge_login' })
	await page.evaluate(() => localStorage.clear())
	await page.goto('/today')
	await expect(page).toHaveURL(/\/login$/)
	await logIn(page)
	await expect(page).toHaveURL(/:\d+\/$/)
	await page.goto('/today')
	await expect(page.getByRole('button', { name: /^Water the plants/ })).toBeVisible()
	expect(await spaceOf(page)).toBe(space)
})

test('a change made as the login runs out is kept and saved', async ({ page, context }) => {
	await page.goto('/')
	await logIn(page)
	await dump(page, 'water the plants today')
	await expect(page.getByText('Saved', { exact: true })).toBeVisible()

	await context.clearCookies({ name: 'nudge_login' })
	await page.getByRole('textbox', { name: /on your mind/ }).fill('post the letter today')
	await page.getByRole('button', { name: 'Untangle it' }).click()
	await expect(page).toHaveURL(/\/login$/)
	await logIn(page)
	await expect(page).toHaveURL(/:\d+\/$/)
	await page.goto('/today')
	await expect(page.getByText('Saved', { exact: true })).toBeVisible()
	await page.evaluate(() => localStorage.clear())
	await page.reload()
	await expect(page.getByRole('button', { name: /^Post the letter/ })).toBeVisible()
	await expect(page.getByRole('button', { name: /^Water the plants/ })).toBeVisible()
})

test('the Progress buttons go to the login page once the login runs out', async ({
	page,
	context,
}) => {
	await page.goto('/')
	await logIn(page)
	await dump(page, 'water the plants today')
	await expect(page.getByText('Saved', { exact: true })).toBeVisible()
	const space = await spaceOf(page)

	const presses = [
		() => page.getByRole('button', { name: 'Get a linking code' }).click(),
		async () => {
			await page.getByRole('textbox', { name: /code from another device/ }).fill('fox-owl-42')
			await page.getByRole('button', { name: 'Link this device' }).click()
		},
		async () => {
			await page.getByRole('button', { name: 'Delete everything' }).click()
			await page.getByRole('button', { name: 'Yes, delete it all' }).click()
		},
	]
	for (const press of presses) {
		// Wait for this page's own first call, so only the press can be what's refused.
		const loaded = page.waitForResponse(
			(r) =>
				r.url().includes('_serverFn') && !!r.request().headers().referer?.endsWith('/progress'),
		)
		await page.goto('/progress')
		await loaded
		await context.clearCookies({ name: 'nudge_login' })
		await press()
		await expect(page).toHaveURL(/\/login$/)
		await logIn(page)
		await expect(page).toHaveURL(/:\d+\/$/)
	}

	// The delete was refused, so nothing went: not on the server, and not in this browser.
	expect(await page.evaluate(() => localStorage.getItem('nudge_journal_v2'))).toContain('plants')
	await page.evaluate(() => localStorage.clear())
	await page.goto('/today')
	await expect(page.getByRole('button', { name: /^Water the plants/ })).toBeVisible()
	expect(await spaceOf(page)).toBe(space)
})
