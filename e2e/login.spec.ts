import { createServer, request as forward } from 'node:http'
import type { AddressInfo } from 'node:net'
import { expect, type Page, test } from '@playwright/test'
import { LOGIN_PORT, PORT, TEST_PASSWORD } from '../playwright.config'
import { expectOneLine, SMALL_PHONE } from './oneLine'

test.use({ baseURL: `http://localhost:${LOGIN_PORT}` })

async function logIn(page: Page, password = TEST_PASSWORD) {
	await page.getByLabel('Password').fill(password)
	await page.getByRole('button', { name: 'Log in' }).click()
	// Going anywhere sooner would call the login off.
	if (password === TEST_PASSWORD) await expect(page).toHaveURL(/:\d+\/$/)
}

async function dump(page: Page, text: string) {
	await page.goto('/')
	await page.getByRole('textbox', { name: /on your mind/i }).fill(text)
	await page.getByRole('button', { name: 'Add', exact: true }).click()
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
	await page.goto('/')
	const headers = { 'x-tsr-serverFn': 'true', 'sec-fetch-site': 'same-origin' }
	const address = (await call).url()
	expect((await request.get(address, { headers })).status()).toBe(401)
	expect((await page.request.get(address, { headers })).status()).toBe(200)
	const crossSite = { ...headers, 'sec-fetch-site': 'cross-site' }
	expect((await page.request.get(address, { headers: crossSite })).status()).toBe(403)
})

test('the login page fits on one line each on a small phone', async ({ page }) => {
	await page.setViewportSize(SMALL_PHONE)
	await page.goto('/login?wrong=1')
	await expectOneLine(page.getByRole('heading', { name: 'Log in to Nudge' }))
	await expectOneLine(page.getByText('Password', { exact: true }))
	await expectOneLine(page.getByRole('alert'))
	await expectOneLine(page.getByRole('button', { name: 'Log in' }))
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
	// An open list goes to the login page by itself, which Playwright would take as a failed opening.
	await page.goto('about:blank')
	await page.goto('/')
	await expect(page).toHaveURL(/\/login$/)
	await logIn(page)
	await expect(page).toHaveURL(/:\d+\/$/)
	await expect(page.getByRole('button', { name: /^Water the plants/ })).toBeVisible()
	expect(await spaceOf(page)).toBe(space)
})

test('a change made as the login runs out is kept and saved', async ({ page, context }) => {
	await page.goto('/')
	await logIn(page)
	await dump(page, 'water the plants today')
	await expect(page.getByText('Saved', { exact: true })).toBeVisible()

	await context.clearCookies({ name: 'nudge_login' })
	await page.getByRole('textbox', { name: /on your mind/i }).fill('post the letter today')
	await page.getByRole('button', { name: 'Add', exact: true }).click()
	await expect(page).toHaveURL(/\/login$/)
	await logIn(page)
	await expect(page).toHaveURL(/:\d+\/$/)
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
	await page.goto('/')
	await expect(page.getByRole('button', { name: /^Water the plants/ })).toBeVisible()
	expect(await spaceOf(page)).toBe(space)
})

test('once the login runs out, no open tab or Back button shows the goals', async ({
	page,
	context,
}) => {
	await page.goto('/')
	await logIn(page)
	await dump(page, 'water the plants today')
	await expect(page.getByText('Saved', { exact: true })).toBeVisible()
	const idle = await context.newPage()
	await idle.goto('/')
	await expect(idle.getByRole('button', { name: /^Water the plants/ })).toBeVisible()
	const away = await context.newPage()
	await away.goto('/')
	await expect(away.getByRole('button', { name: /^Water the plants/ })).toBeVisible()
	await away.goto('about:blank')

	await context.clearCookies({ name: 'nudge_login' })
	// Coming back to an open tab is enough. The other open tab goes too, though nobody touched it.
	await page.evaluate(() => window.dispatchEvent(new Event('focus')))
	for (const tab of [page, idle]) await expect(tab).toHaveURL(/\/login$/)

	// From here on, note any goal that shows, however briefly.
	await context.addInitScript(() => {
		new MutationObserver(() => {
			if (!document.documentElement.hidden && /plants/i.test(document.body?.textContent ?? ''))
				sessionStorage.setItem('seen', 'yes')
		}).observe(document, { childList: true, subtree: true, characterData: true })
	})
	for (const tab of [page, away]) {
		await tab.goBack()
		await expect(tab).toHaveURL(/\/login$/)
		await expect(tab.getByLabel('Password')).toBeVisible()
		await expect(tab.getByText(/plants/i)).toHaveCount(0)
		expect(await tab.evaluate(() => sessionStorage.getItem('seen'))).toBeNull()
	}

	// They're still kept, and show again after logging in.
	await logIn(page)
	await expect(page.getByRole('button', { name: /^Water the plants/ })).toBeVisible()
})

test('a goal waiting in another tab stays hidden, then saves after logging in', async ({
	page,
	context,
}) => {
	await page.goto('/')
	await logIn(page)
	const progress = await context.newPage()
	await progress.goto('/progress')
	await expect(progress.getByRole('heading', { name: 'Progress' })).toBeVisible()
	await context.route(/_serverFn/, (route) => route.abort())
	await dump(page, 'water the plants today')
	await expect(page.getByRole('button', { name: /^Water the plants/ })).toBeVisible()
	await page.close()
	await context.clearCookies({ name: 'nudge_login' })
	await context.unroute(/_serverFn/)

	let downloads = 0
	progress.on('download', () => {
		downloads += 1
	})
	// The tab also tries to save the goal by itself. If that's refused first, there's no button left.
	await Promise.race([
		progress
			.getByRole('button', { name: 'Download everything' })
			.click()
			.catch(() => {}),
		progress.waitForURL(/\/login$/),
	])
	await expect(progress).toHaveURL(/\/login$/)
	await expect(progress.getByText(/plants/i)).toHaveCount(0)
	expect(downloads).toBe(0)
	await logIn(progress)
	await expect(progress.getByRole('button', { name: /^Water the plants/ })).toBeVisible()
	await expect(progress.getByText('Saved', { exact: true })).toBeVisible()
	await progress.evaluate(() => localStorage.clear())
	await progress.reload()
	await expect(progress.getByRole('button', { name: /^Water the plants/ })).toBeVisible()
})

test('a tab open since before there was a password hides the goals once there is one', async ({
	page,
}) => {
	// One address that starts on the copy with no login, then swaps to the one with it, as a
	// redeploy does.
	let port = PORT
	const site = createServer((req, res) => {
		const { url, method, headers } = req
		const onward = forward({ port, host: 'localhost', path: url, method, headers }, (reply) => {
			res.writeHead(reply.statusCode ?? 502, reply.headers)
			reply.pipe(res)
		})
		onward.on('error', () => res.destroy())
		req.pipe(onward)
	})
	await new Promise<void>((resolve) => site.listen(0, resolve))
	try {
		await page.goto(`http://localhost:${(site.address() as AddressInfo).port}/`)
		await page.getByRole('textbox', { name: /on your mind/i }).fill('water the plants today')
		await page.getByRole('button', { name: 'Add', exact: true }).click()
		await expect(page.getByText('Saved', { exact: true })).toBeVisible()
		const comeBack = () => page.evaluate(() => window.dispatchEvent(new Event('focus')))
		const asked = page.waitForResponse(/_serverFn/)
		await comeBack()
		expect((await asked).status()).toBe(200)
		await expect(page.getByRole('button', { name: /^Water the plants/ })).toBeVisible()

		port = LOGIN_PORT
		await comeBack()
		await expect(page).toHaveURL(/\/login$/)
		await expect(page.getByText(/plants/i)).toHaveCount(0)
	} finally {
		await page.close()
		site.closeAllConnections()
		site.close()
	}
})

test('words typed but not added come back after logging in, and not before', async ({
	page,
	context,
}) => {
	const typed = 'ring the vet about\nthe cat'
	const box = page.getByRole('textbox', { name: /on your mind/i })
	const kept = () =>
		page.evaluate(() =>
			Object.keys(localStorage)
				.filter((key) => key.startsWith('nudge_typed_v1:'))
				.map((key) => JSON.parse(localStorage.getItem(key) ?? '').text),
		)
	await page.goto('/')
	await logIn(page)
	// With a goal in this browser's copy, the box shows before the server answers.
	await dump(page, 'water the plants today')
	await expect(page.getByText('Saved', { exact: true })).toBeVisible()
	await box.fill(typed)
	await context.clearCookies({ name: 'nudge_login' })
	await page.evaluate(() => window.dispatchEvent(new Event('focus')))
	await expect(page).toHaveURL(/\/login$/)
	expect(await kept()).toEqual([typed])
	await expect(page.getByLabel('Password')).toBeVisible()
	expect(await page.content()).not.toContain('ring the vet')

	// The login runs out again before the page has heard from the server: still not shown.
	let answer = () => {}
	const held = new Promise<void>((resolve) => {
		answer = resolve
	})
	await context.route(/_serverFn/, async (route) => {
		await held
		await route.continue()
	})
	await logIn(page)
	await expect(box).toBeVisible()
	await expect(box).toHaveValue('')
	expect(await kept()).toEqual([typed])
	await context.clearCookies({ name: 'nudge_login' })
	answer()
	await expect(page).toHaveURL(/\/login$/)
	await context.unroute(/_serverFn/)

	await logIn(page)
	await expect(box).toHaveValue(typed)
	expect(await kept()).toEqual([typed])
	await box.press('Enter')
	await expect(box).toHaveValue('')
	expect(await kept()).toEqual([])
})

test('a change the browser cannot keep holds its tab open, hidden, until it is saved', async ({
	page,
	context,
}) => {
	await page.goto('/')
	await logIn(page)
	await expect(page.getByText('Saved', { exact: true })).toBeVisible()
	await page.evaluate(() => {
		Storage.prototype.setItem = () => {
			throw new DOMException('full', 'QuotaExceededError')
		}
	})
	await context.clearCookies({ name: 'nudge_login' })
	await page.getByRole('textbox', { name: /on your mind/i }).fill('post the letter today')
	await page.getByRole('button', { name: 'Add', exact: true }).click()
	await expect(page.getByRole('alert')).toContainText('Keep this tab open, or it’s lost.')
	await expect(page.getByRole('button', { name: /^Post the letter/ })).toBeHidden()
	await expect(page.getByRole('navigation')).toBeHidden()

	const size = page.viewportSize()
	await page.setViewportSize(SMALL_PHONE)
	const newTab = page.getByRole('link', { name: 'Log in, in a new tab' })
	await expectOneLine(page.getByRole('heading', { name: 'Not saved yet' }))
	await expectOneLine(page.getByText('Keep this tab open, or it’s lost.'))
	await expectOneLine(page.getByText('Log in, then come back here.'))
	await expectOneLine(newTab)
	if (size) await page.setViewportSize(size)

	// A Wi-Fi sign-in page answers every call. That's not Nudge saying they're logged in.
	await page.route(/_serverFn/, (route) =>
		route.fulfill({ contentType: 'text/html', body: '<h1>Sign in to the Wi-Fi</h1>' }),
	)
	const answered = page.waitForResponse(/_serverFn/)
	await page.evaluate(() => window.dispatchEvent(new Event('focus')))
	await answered
	await page.waitForTimeout(500)
	await expect(page.getByRole('heading', { name: 'Not saved yet' })).toBeVisible()
	await expect(page.getByRole('button', { name: /^Post the letter/ })).toBeHidden()
	await page.unroute(/_serverFn/)

	const opening = context.waitForEvent('page')
	await newTab.click()
	const other = await opening
	await logIn(other)
	await page.evaluate(() => window.dispatchEvent(new Event('focus')))
	await expect(page.getByRole('button', { name: /^Post the letter/ })).toBeVisible()
	await expect(page.getByText('Saved', { exact: true })).toBeVisible({ timeout: 15_000 })
	await other.reload()
	await expect(other.getByRole('button', { name: /^Post the letter/ })).toBeVisible()
})
