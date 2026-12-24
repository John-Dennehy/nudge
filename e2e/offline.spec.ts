import { readdirSync } from 'node:fs'
import { createServer, request as forward, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { type BrowserContext, test as base, expect, type Page } from '@playwright/test'
import { LOGIN_PORT, OLDER_PORT, PORT, TEST_PASSWORD } from '../playwright.config'

/**
 * One address in front of the test copies of the site. It can move to another version, as putting
 * one live does, and stop answering, as losing the connection does. Unlike Playwright's own
 * offline switch, that stops the service worker's calls too.
 */
interface Site {
	url: string
	port: number
	connection: 'on' | 'off' | 'stuck'
	/** Whether to send sw.js with its switch turned off. */
	switchedOff: boolean
}

const test = base.extend<{ site: Site }>({
	viewport: async ({ isMobile }, use) =>
		use(isMobile ? { width: 390, height: 844 } : { width: 1366, height: 768 }),
	// biome-ignore lint/correctness/noEmptyPattern: Playwright needs the braces
	site: async ({}, use) => {
		const stuck = new Set<ServerResponse>()
		const server = createServer((req, res) => {
			if (site.connection === 'off') return void res.destroy()
			if (site.connection === 'stuck') return void stuck.add(res)
			const { url, method, headers } = req
			// Always the whole file, so it can be changed on the way.
			if (url === '/sw.js') delete headers['if-none-match']
			if (url === '/sw.js') delete headers['if-modified-since']
			const path = { port: site.port, host: 'localhost', path: url, method, headers }
			const onward = forward(path, (reply) => {
				if (url === '/sw.js' && site.switchedOff) {
					const parts: Buffer[] = []
					reply.on('data', (part) => parts.push(part))
					reply.on('end', () => {
						const code = Buffer.concat(parts).toString()
						expect(code).toContain('const ON = true')
						res.writeHead(200, { 'content-type': 'text/javascript' })
						res.end(code.replace('const ON = true', 'const ON = false'))
					})
					return
				}
				res.writeHead(reply.statusCode ?? 502, reply.headers)
				reply.pipe(res)
			})
			onward.on('error', () => res.destroy())
			req.pipe(onward)
		})
		await new Promise<void>((resolve) => server.listen(0, resolve))
		const site: Site = {
			url: `http://localhost:${(server.address() as AddressInfo).port}/`,
			port: PORT,
			connection: 'on',
			switchedOff: false,
		}
		await use(site)
		for (const res of stuck) res.destroy()
		server.closeAllConnections()
		server.close()
	},
})

const box = (page: Page) => page.getByRole('textbox', { name: /on your mind/ })
const goal = (page: Page, title: string) =>
	page.getByRole('button', { name: new RegExp(`^${title} · `) })
const saved = (page: Page) => page.getByText('Saved', { exact: true })
// A moment later, as it may send the page to the login before this call could answer.
const comeBack = (page: Page) =>
	page.evaluate(() => {
		setTimeout(() => window.dispatchEvent(new Event('focus')))
	})
const versionOf = (page: Page) =>
	page.evaluate(() => document.querySelector<HTMLScriptElement>('script[src*="/index-"]')?.src)

async function add(page: Page, text: string) {
	await box(page).fill(text)
	await box(page).press('Enter')
}

async function logIn(page: Page) {
	await page.getByLabel('Password').fill(TEST_PASSWORD)
	await page.getByRole('button', { name: 'Log in' }).click()
	await expect(page).toHaveURL(/:\d+\/$/)
}

/** Every address kept for opening offline, and all their words together. */
const readKept = (page: Page) =>
	page.evaluate(async () => {
		const paths: string[] = []
		let text = ''
		for (const name of await caches.keys()) {
			const cache = await caches.open(name)
			for (const request of await cache.keys()) {
				paths.push(new URL(request.url).pathname)
				text += await (await cache.match(request, { ignoreVary: true }))?.text()
			}
		}
		return { paths: paths.sort(), text }
	})

async function readyForOffline(page: Page) {
	await expect(async () => {
		expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true)
		expect((await readKept(page)).paths).toContain('/')
	}).toPass()
}

async function openReady(context: BrowserContext, site: Site) {
	const page = await context.newPage()
	await page.goto(site.url)
	await expect(saved(page)).toBeVisible()
	await readyForOffline(page)
	return page
}

test('the browser is happy to install it', async ({ context, site }) => {
	const page = await openReady(context, site)
	const chrome = await context.newCDPSession(page)
	expect((await chrome.send('Page.getAppManifest')).errors).toEqual([])
	const { installabilityErrors } = await chrome.send('Page.getInstallabilityErrors')
	// Playwright's windows are private ones, which can't install anything.
	expect(installabilityErrors.filter((e) => e.errorId !== 'in-incognito')).toEqual([])
	const apple = await page.locator('link[rel="apple-touch-icon"]').getAttribute('href')
	expect((await page.request.get(new URL(apple ?? '', site.url).href)).ok()).toBe(true)
})

test('it keeps every built file and one page, and no goals or typed words', async ({
	context,
	site,
}) => {
	const page = await openReady(context, site)
	await add(page, 'water the plants')
	await expect(saved(page)).toBeVisible()
	await box(page).fill('ring the vet')
	await page.reload()
	await expect(box(page)).toHaveValue('ring the vet')
	const built = readdirSync('.output/public/assets').map((file) => `/assets/${file}`)
	const { paths, text } = await readKept(page)
	expect(paths).toEqual(['/', '/favicon.svg', ...built].sort())
	expect(text).not.toMatch(/water the plants|ring the vet/i)
})

test('it opens offline, and what is added there is saved once when back online', async ({
	context,
	site,
}) => {
	const first = await openReady(context, site)
	await add(first, 'water the plants')
	await expect(goal(first, 'Water the plants')).toBeVisible()
	await expect(saved(first)).toBeVisible()
	await box(first).fill('ring the vet')
	await first.close()

	site.connection = 'off'
	const page = await context.newPage()
	const errors: string[] = []
	page.on('pageerror', (error) => errors.push(error.message))
	await page.goto(site.url)
	await expect(goal(page, 'Water the plants')).toBeVisible()
	await expect(page.getByText(/^Offline/)).toBeVisible()
	// Only shown once the server has answered, as after a login (#39).
	await expect(box(page)).toHaveValue('')
	await add(page, 'call the bank')
	await expect(goal(page, 'Call the bank')).toBeVisible()
	await page.getByRole('link', { name: 'Progress', exact: true }).click()
	await expect(page.getByRole('heading', { name: 'Progress', exact: true })).toBeVisible()
	await page.reload()
	await expect(goal(page, 'Call the bank')).toHaveCount(1)
	await page.close()

	const again = await context.newPage()
	await again.goto(`${site.url}today`)
	await expect(goal(again, 'Call the bank')).toHaveCount(1)
	const other = await context.newPage()
	await other.goto(site.url)
	await add(other, 'post the letter')
	await expect(goal(again, 'Post the letter')).toHaveCount(1)

	site.connection = 'on'
	for (const tab of [again, other]) await expect(saved(tab)).toBeVisible({ timeout: 25_000 })
	await other.close()
	await again.evaluate(() => {
		for (const key of Object.keys(localStorage))
			if (!key.startsWith('nudge_typed')) localStorage.removeItem(key)
	})
	await again.reload()
	for (const title of ['Water the plants', 'Call the bank', 'Post the letter'])
		await expect(goal(again, title)).toHaveCount(1)
	await expect(again.getByRole('heading', { name: 'Everything (3)' })).toBeVisible()
	await expect(box(again)).toHaveValue('ring the vet')
	expect(errors).toEqual([])
})

test('opened offline with nothing to save, it catches up by itself', async ({ context, site }) => {
	const first = await openReady(context, site)
	await add(first, 'water the plants')
	await expect(saved(first)).toBeVisible()
	await box(first).fill('ring the vet')
	await first.close()
	site.connection = 'off'
	const page = await context.newPage()
	await page.goto(site.url)
	await expect(page.getByText(/^Offline/)).toBeVisible()
	site.connection = 'on'
	await expect(saved(page)).toBeVisible({ timeout: 15_000 })
	await expect(box(page)).toHaveValue('ring the vet')
})

test('a connection that never answers does not stop it opening', async ({ context, site }) => {
	const first = await openReady(context, site)
	await add(first, 'water the plants')
	await expect(saved(first)).toBeVisible()
	await first.close()
	site.connection = 'stuck'
	const page = await context.newPage()
	await page.goto(site.url, { waitUntil: 'commit' })
	await expect(goal(page, 'Water the plants')).toBeVisible({ timeout: 12_000 })
})

test('a new version takes over in two open tabs, and nothing typed is lost', async ({
	context,
	site,
}) => {
	site.port = OLDER_PORT
	const typing = await openReady(context, site)
	await add(typing, 'water the plants')
	await expect(saved(typing)).toBeVisible()
	const editing = await openReady(context, site)
	const older = await versionOf(typing)
	await box(typing).fill('ring the vet')
	await goal(editing, 'Water the plants').click()
	const title = editing.getByRole('form', { name: 'Change this goal' }).locator('input').first()
	await title.fill('Water the ferns')

	site.port = PORT
	await comeBack(typing)
	await expect.poll(() => versionOf(typing).catch(() => older)).not.toBe(older)
	const newer = await versionOf(typing)
	await expect(box(typing)).toHaveValue('ring the vet')
	await expect(goal(typing, 'Water the plants')).toHaveCount(1)

	// Half-written changes to a goal aren't kept anywhere, so this tab waits.
	const asked = editing.waitForResponse(/_serverFn/)
	await comeBack(editing)
	await asked
	await editing.waitForTimeout(500)
	expect(await versionOf(editing)).toBe(older)
	await expect(title).toHaveValue('Water the ferns')
	await editing.getByRole('button', { name: 'Save' }).click()
	await expect(goal(typing, 'Water the ferns')).toHaveCount(1)
	await expect(saved(editing)).toBeVisible()
	await comeBack(editing)
	await expect.poll(() => versionOf(editing).catch(() => older)).toBe(newer)

	// Offline opens the new one too, and the old one's files go.
	await editing.reload()
	const built = readdirSync('.output/public/assets').map((file) => `/assets/${file}`)
	await expect
		.poll(async () => (await readKept(editing)).paths)
		.toEqual(['/', '/favicon.svg', ...built].sort())
	site.connection = 'off'
	const offline = await context.newPage()
	await offline.goto(site.url)
	await expect(goal(offline, 'Water the ferns')).toHaveCount(1)
	expect(await versionOf(offline)).toBe(newer)
})

test('once the login is refused, it does not open offline until logged in again', async ({
	context,
	site,
}) => {
	site.port = LOGIN_PORT
	const page = await context.newPage()
	await page.goto(site.url)
	await expect(page).toHaveURL(/\/login$/)
	await logIn(page)
	await add(page, 'water the plants')
	await expect(saved(page)).toBeVisible()
	await readyForOffline(page)
	const other = await context.newPage()
	await other.goto(site.url)
	await expect(goal(other, 'Water the plants')).toBeVisible()

	// Refused, and the connection goes before even the login page can open.
	await context.route(/\/login$/, (route) => route.abort())
	await context.route(/_serverFn/, async (route) => {
		const reply = await route.fetch()
		if (reply.status() === 401) site.connection = 'off'
		await route.fulfill({ response: reply })
	})
	await context.clearCookies({ name: 'nudge_login' })
	// Either tab may have asked by itself already, and be on its way.
	await comeBack(page).catch(() => {})
	await expect.poll(() => site.connection).toBe('off')
	await context.unroute(/\/login$/)
	await context.unroute(/_serverFn/)
	const offline = await context.newPage()
	for (const address of ['', 'progress', 'today', 'login']) {
		await expect(async () => {
			await offline.goto(site.url + address)
			await expect(offline.getByRole('heading', { name: 'No connection' })).toBeVisible()
		}).toPass()
		expect(await offline.content()).not.toMatch(/plants/i)
	}

	site.connection = 'on'
	await offline.goto(site.url)
	await expect(offline).toHaveURL(/\/login$/)
	await logIn(offline)
	await expect(goal(offline, 'Water the plants')).toBeVisible()
	await readyForOffline(offline)
	site.connection = 'off'
	await offline.reload()
	await expect(goal(offline, 'Water the plants')).toBeVisible()
})

test('a page asked to log in throws away what is kept, even with no page of Nudge open', async ({
	context,
	site,
}) => {
	site.port = LOGIN_PORT
	const page = await context.newPage()
	await page.goto(site.url)
	await logIn(page)
	await add(page, 'water the plants')
	await expect(saved(page)).toBeVisible()
	await readyForOffline(page)
	await page.goto('about:blank')
	await context.clearCookies({ name: 'nudge_login' })
	await page.goto(site.url)
	await expect(page).toHaveURL(/\/login$/)
	await expect.poll(async () => (await readKept(page)).paths).toEqual([])
	site.connection = 'off'
	await page.goto(site.url)
	await expect(page.getByRole('heading', { name: 'No connection' })).toBeVisible()
	await expect(page.getByText(/plants/i)).toHaveCount(0)
})

test('it does not open offline after its login has run out', async ({ context, site }) => {
	site.port = LOGIN_PORT
	const page = await context.newPage()
	await page.goto(site.url)
	await logIn(page)
	await add(page, 'water the plants')
	await expect(saved(page)).toBeVisible()
	await readyForOffline(page)
	const setUntil = (until: number | null) =>
		page.evaluate(async (until) => {
			const cache = await caches.open((await caches.keys())[0] ?? '')
			const kept = await cache.match('/', { ignoreVary: true })
			const was = Number(kept?.headers.get('x-nudge-login-until'))
			if (until && kept) {
				const headers = { ...Object.fromEntries(kept.headers), 'x-nudge-login-until': `${until}` }
				await cache.put('/', new Response(await kept.text(), { headers }))
			}
			return was
		}, until)
	const login = (await context.cookies()).find((c) => c.name === 'nudge_login')
	expect(await setUntil(null)).toBe(Number(login?.value.split('.')[0]))

	site.connection = 'off'
	const now = Math.floor(Date.now() / 1000)
	await setUntil(now + 600)
	await page.reload()
	await expect(goal(page, 'Water the plants')).toBeVisible()
	await setUntil(now - 1)
	await page.reload()
	await expect(page.getByRole('heading', { name: 'No connection' })).toBeVisible()
	await expect(page.getByText(/plants/i)).toHaveCount(0)
})

test('opened offline after the password changed, the goals go once the server refuses', async ({
	context,
	site,
}) => {
	site.port = LOGIN_PORT
	const page = await context.newPage()
	await page.goto(site.url)
	await logIn(page)
	await add(page, 'water the plants')
	await expect(saved(page)).toBeVisible()
	await readyForOffline(page)
	site.connection = 'off'
	await context.clearCookies({ name: 'nudge_login' })
	await page.reload()
	await add(page, 'call the bank')
	await expect(goal(page, 'Call the bank')).toBeVisible()
	site.connection = 'on'
	await expect(page).toHaveURL(/\/login$/, { timeout: 15_000 })
	await expect(page.getByText(/plants|bank/i)).toHaveCount(0)
	await logIn(page)
	await expect(goal(page, 'Call the bank')).toHaveCount(1)
	await expect(saved(page)).toBeVisible()
})

test('switched off, it throws away what it kept and leaves the goals', async ({
	context,
	site,
}) => {
	const page = await openReady(context, site)
	await add(page, 'water the plants')
	await expect(saved(page)).toBeVisible()
	site.switchedOff = true
	await page.reload()
	await expect.poll(async () => (await readKept(page)).paths).toEqual([])
	await page.reload()
	await expect(goal(page, 'Water the plants')).toHaveCount(1)
	await expect(saved(page)).toBeVisible()
	expect(await page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(false)
	site.connection = 'off'
	await expect(page.goto(site.url)).rejects.toThrow()
})
