import { readdirSync } from 'node:fs'
import { createServer, request as forward, type ServerResponse } from 'node:http'
import type { AddressInfo } from 'node:net'
import { type BrowserContext, test as base, expect, type Page } from '@playwright/test'
import { LOGIN_PORT, OLDER_PORT, PORT, TEST_PASSWORD } from '../playwright.config'
import { expectOneLine, SMALL_PHONE } from './oneLine'

/**
 * One address in front of the test copies of the site. It can move to another version, as putting
 * one live does, and stop answering, as losing the connection does. Unlike Playwright's own
 * offline switch, that stops the service worker's calls too.
 */
interface Site {
	url: string
	port: number
	connection: 'on' | 'off' | 'stuck' | 'broken'
	/** How long each reply takes, on top of the usual. */
	delay: number
	/** How many pages have been asked for. */
	opened: number
	/** Whether to send sw.js with its switch turned off. */
	switchedOff: boolean
	/** Loses the connection as soon as one reply has said to log in. */
	offOnceRefused: boolean
	/** What a Wi-Fi sign-in page answers everything with instead of Nudge, if there is one. */
	signIn: null | 'redirect' | 'refusal' | 'page'
}

const test = base.extend<{ site: Site }>({
	viewport: async ({ isMobile }, use) =>
		use(isMobile ? { width: 390, height: 844 } : { width: 1366, height: 768 }),
	// biome-ignore lint/correctness/noEmptyPattern: Playwright needs the braces
	site: async ({}, use) => {
		const stuck = new Set<ServerResponse>()
		const server = createServer(async (req, res) => {
			// Only opening a page asks for one like this, whether or not the service worker passes it on.
			if (req.headers.accept?.startsWith('text/html')) site.opened++
			if (site.connection === 'off') return void res.destroy()
			if (site.connection === 'stuck') return void stuck.add(res)
			if (site.connection === 'broken') return void res.writeHead(503).end('Made-up failure')
			if (site.signIn) {
				const send = site.signIn === 'redirect' && req.url !== '/sign-in'
				const status = send ? 302 : site.signIn === 'refusal' ? 401 : 200
				res.writeHead(status, {
					'content-type': 'text/html',
					...(send && { location: '/sign-in' }),
				})
				return void res.end('<h1>Sign in to the Wi-Fi</h1>')
			}
			if (site.delay) await new Promise((resolve) => setTimeout(resolve, site.delay))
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
				const refused = reply.statusCode === 401 || reply.headers.location === '/login'
				if (site.offOnceRefused && refused) site.connection = 'off'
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
			delay: 0,
			opened: 0,
			switchedOff: false,
			offOnceRefused: false,
			signIn: null,
		}
		await use(site)
		for (const res of stuck) res.destroy()
		server.closeAllConnections()
		server.close()
	},
})

const box = (page: Page) => page.getByRole('textbox', { name: /on your mind/i })
const goal = (page: Page, title: string) =>
	page.getByRole('button', { name: new RegExp(`^${title} · `) })
const saved = (page: Page) => page.getByText('Saved', { exact: true })
/** Playwright's pages always say they can be seen, so this says it for them. */
const turn = (page: Page, seen: DocumentVisibilityState) =>
	page.evaluate((seen) => {
		Object.defineProperty(document, 'visibilityState', { configurable: true, value: seen })
		// A moment later, as it may send the page to the login before this call could answer.
		setTimeout(() => {
			document.dispatchEvent(new Event('visibilitychange'))
			if (seen === 'visible') window.dispatchEvent(new Event('focus'))
		})
	}, seen)
const goAway = (page: Page) => turn(page, 'hidden')
const comeBack = (page: Page) => turn(page, 'visible')
const versionOf = (page: Page) =>
	page.evaluate(() => document.querySelector<HTMLScriptElement>('script[src*="/index-"]')?.src)

/** Checks the page asks which version is live, and stays on this one all the same. */
async function stays(page: Page, version: string | undefined, act: () => Promise<void>) {
	const asked = page.waitForResponse(/_serverFn/)
	await act()
	await asked
	await page.waitForTimeout(500)
	expect(await versionOf(page)).toBe(version)
}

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

	// Coming back never moves it, only going out of sight does, once the words are added.
	site.port = PORT
	for (const away of [goAway, comeBack]) {
		await stays(typing, older, () => away(typing))
		await expect(box(typing)).toHaveValue('ring the vet')
	}
	await box(typing).press('Enter')
	await expect(goal(typing, 'Ring the vet')).toBeVisible()
	await expect(saved(typing)).toBeVisible()
	await goAway(typing)
	await expect.poll(() => versionOf(typing).catch(() => older)).not.toBe(older)
	const newer = await versionOf(typing)
	await expect(goal(typing, 'Water the plants')).toHaveCount(1)

	// Half-written changes to a goal aren't kept anywhere, so this tab waits.
	await stays(editing, older, () => goAway(editing))
	await expect(title).toHaveValue('Water the ferns')
	await comeBack(editing)
	await editing.getByRole('button', { name: 'Save' }).click()
	await expect(goal(typing, 'Water the ferns')).toHaveCount(1)
	await expect(saved(editing)).toBeVisible()
	await goAway(editing)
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

const LONG = 'ring the vet about the cat and post the letter to Sam'

test('typing straight after coming back is never interrupted by a new version', async ({
	context,
	site,
}) => {
	site.port = OLDER_PORT
	const page = await openReady(context, site)
	const older = await versionOf(page)
	site.port = PORT
	site.delay = 800
	await comeBack(page)
	await page.waitForTimeout(400)
	await box(page).click()
	await page.keyboard.type(LONG, { delay: 60 })
	await expect(box(page)).toHaveValue(LONG)
	await expect(box(page)).toBeFocused()
	expect(await versionOf(page)).toBe(older)
})

test('a Wi-Fi sign-in page is not taken as a new version', async ({ context, site }) => {
	const page = await openReady(context, site)
	const pagesOpened = site.opened
	await page.route(/_serverFn/, (route) =>
		route.fulfill({ contentType: 'text/html', body: '<h1>Sign in to the Wi-Fi</h1>' }),
	)
	await stays(page, await versionOf(page), () => goAway(page))
	expect(site.opened).toBe(pagesOpened)
})

test('coming back while the new version is on its way stops it', async ({ context, site }) => {
	site.port = OLDER_PORT
	const page = await openReady(context, site)
	const older = await versionOf(page)
	site.port = PORT
	site.delay = 1500
	const { opened } = site
	// Playwright can't talk to a page that's on its way out, so the page is told beforehand.
	await page.evaluate(() => {
		const back = () => {
			Object.defineProperty(document, 'visibilityState', { configurable: true, value: 'visible' })
			document.dispatchEvent(new Event('visibilitychange'))
			window.dispatchEvent(new Event('focus'))
			document.title = 'Back'
		}
		window.addEventListener('beforeunload', () => setTimeout(back, 500), { once: true })
	})
	await goAway(page)
	await expect(page).toHaveTitle('Back')
	expect(site.opened).toBe(opened + 1)
	await box(page).click()
	await page.keyboard.type(LONG, { delay: 60 })
	await expect(box(page)).toHaveValue(LONG)
	await expect(box(page)).toBeFocused()
	expect(await versionOf(page)).toBe(older)

	// Not stuck: it goes the next time.
	await box(page).press('Enter')
	await expect(goal(page, 'Post the letter to Sam')).toBeVisible()
	await expect(saved(page)).toBeVisible({ timeout: 25_000 })
	await goAway(page)
	await expect.poll(() => versionOf(page).catch(() => older), { timeout: 15_000 }).not.toBe(older)
})

test('answers and a linking code stay put when a new version is live', async ({
	context,
	site,
}) => {
	site.port = OLDER_PORT
	const page = await openReady(context, site)
	const older = await versionOf(page)
	await add(page, 'water the plants')
	await page.getByRole('button', { name: 'Do this' }).first().click()
	await page.getByRole('button', { name: 'Failed' }).click()
	const again = page.getByRole('checkbox', { name: /^Try again/ })
	const no = page.getByRole('group', { name: /reasonable goal/ }).getByText('No')
	await expect(saved(page)).toBeVisible()

	site.port = PORT
	await again.uncheck()
	await stays(page, older, () => goAway(page))
	await comeBack(page)
	await expect(again).not.toBeChecked()
	await again.check()
	await no.click()
	await stays(page, older, () => goAway(page))
	await comeBack(page)
	await expect(page.getByRole('radio', { name: 'No' }).first()).toBeChecked()
	await again.uncheck()
	await page.getByRole('button', { name: 'Save' }).click()
	await expect(page.getByTestId('feedback')).toHaveCount(0)
	await expect(page.getByRole('heading', { name: /^Everything/ })).toHaveCount(0)

	await page.getByRole('link', { name: 'Progress', exact: true }).click()
	await page.getByRole('button', { name: 'Get a linking code' }).click()
	await expect(page.getByText(/It works once/)).toBeVisible()
	const here = await versionOf(page)
	site.port = here === older ? PORT : OLDER_PORT
	await stays(page, here, () => goAway(page))
	await expect(page.getByText(/It works once/)).toBeVisible()
})

test('when the server is broken, it opens the kept list, but never with a login run out', async ({
	context,
	site,
}) => {
	const page = await openReady(context, site)
	await add(page, 'water the plants')
	await expect(saved(page)).toBeVisible()
	site.connection = 'broken'
	await page.goto(site.url)
	await expect(goal(page, 'Water the plants')).toBeVisible()
	await page.goto(`${site.url}progress`)
	await expect(goal(page, 'Water the plants')).toBeVisible()
	await page.evaluate(async () => {
		const cache = await caches.open((await caches.keys())[0] ?? '')
		const kept = await cache.match('/', { ignoreVary: true })
		const headers = { 'content-type': 'text/html', 'x-nudge-login-until': '1' }
		await cache.put('/', new Response(await kept?.text(), { headers }))
	})
	await page.goto(site.url)
	await expect(page.getByText('Made-up failure')).toBeVisible()
	await expect(page.getByText(/plants/i)).toHaveCount(0)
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

	await page.setViewportSize(SMALL_PHONE)
	// This page uses the device's own lettering. Arial is about as wide as a phone's, while a test
	// machine may only have something much wider.
	await page.addStyleTag({ content: 'body { font-family: Arial, "Liberation Sans" }' })
	await expectOneLine(page.getByRole('heading', { name: 'No connection' }))
	await expectOneLine(page.getByText('Go online. Nothing is deleted.'))
	await expectOneLine(page.getByRole('link', { name: 'Try again' }))

	// With text at 200%, the heading takes two lines, but nothing runs off the side.
	const browser = await context.newCDPSession(page)
	await browser.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
	const large = await page.evaluate(() => {
		const words = document.createRange()
		words.selectNodeContents(document.body)
		return {
			text: getComputedStyle(document.body).fontSize,
			right: Math.max(...[...words.getClientRects()].map((r) => r.right)),
			page: document.documentElement.scrollWidth,
		}
	})
	expect(large.text).toBe('36px')
	expect(large.right).toBeLessThanOrEqual(SMALL_PHONE.width)
	expect(large.page).toBe(SMALL_PHONE.width)
})

/** Two open tabs with a goal in them, logged in and ready for offline. */
async function openTwo(context: BrowserContext, site: Site) {
	site.port = LOGIN_PORT
	const page = await context.newPage()
	await page.goto(site.url)
	await logIn(page)
	await add(page, 'water the plants')
	await expect(saved(page)).toBeVisible()
	await readyForOffline(page)
	const other = await context.newPage()
	await other.goto(site.url)
	await expect(goal(other, 'Water the plants')).toBeVisible()
	await expect(saved(other)).toBeVisible()
	return [page, other] as const
}

/** The login was refused and then the connection went: no goals, here or opened again. */
async function noGoalsAnywhere(context: BrowserContext, site: Site, tabs: readonly Page[]) {
	await expect.poll(() => site.connection).toBe('off')
	for (const tab of tabs) {
		await expect(tab.getByRole('heading', { name: 'No connection' })).toBeVisible()
		await expect(tab.getByText(/plants/i)).toHaveCount(0)
	}
	const offline = await context.newPage()
	for (const connection of ['off', 'broken'] as const) {
		site.connection = connection
		await offline.goto(site.url)
		const says = connection === 'off' ? 'No connection' : 'Made-up failure'
		await expect(offline.getByText(says)).toBeVisible()
		await expect(offline.getByText(/plants/i)).toHaveCount(0)
	}
}

const press = (page: Page, name: string) => page.getByRole('button', { name, exact: true }).click()
/** Everything in an open page that calls the server, apart from asking the AI (untangleDump.test.ts). */
const calls: { what: string; from?: 'progress'; act: (page: Page) => Promise<unknown> }[] = [
	{ what: 'going out of sight', act: goAway },
	{ what: 'coming back', act: comeBack },
	{ what: 'saving', act: (page) => add(page, 'call the bank') },
	{
		what: 'loading the list',
		act: (page) => page.getByRole('link', { name: 'Progress', exact: true }).click(),
	},
	{
		what: 'getting a linking code',
		from: 'progress',
		act: (page) => press(page, 'Get a linking code'),
	},
	{
		what: 'linking this device',
		from: 'progress',
		act: async (page) => {
			await page.getByRole('textbox', { name: /code from another device/ }).fill('fox-owl-42')
			await press(page, 'Link this device')
		},
	},
	{
		what: 'downloading',
		from: 'progress',
		act: (page) => press(page, 'Download everything'),
	},
	{
		what: 'deleting',
		from: 'progress',
		act: async (page) => {
			await press(page, 'Delete everything')
			await press(page, 'Yes, delete it all')
		},
	},
]
for (const { what, from, act } of calls) {
	test(`refused while ${what}, then offline: no goals in any tab or opened again`, async ({
		context,
		site,
	}) => {
		const [page, other] = await openTwo(context, site)
		if (from) {
			const loaded = page.waitForResponse(/_serverFn/)
			await page.goto(site.url + from)
			await loaded
			await expect(page.getByText('1 thought untangled')).toBeVisible()
			await readyForOffline(page)
		}
		await context.clearCookies({ name: 'nudge_login' })
		site.offOnceRefused = true
		await act(page)
		await noGoalsAnywhere(context, site, [page, other])
	})
}

for (const address of ['', 'progress', 'today']) {
	test(`refused while opening /${address}, then offline: no goals in any tab or opened again`, async ({
		context,
		site,
	}) => {
		const tabs = await openTwo(context, site)
		await context.clearCookies({ name: 'nudge_login' })
		site.offOnceRefused = true
		const opened = await context.newPage()
		await opened.goto(site.url + address)
		await noGoalsAnywhere(context, site, [opened, ...tabs])
	})
}

test('refused at an address Nudge does not have, it throws away what is kept', async ({
	context,
	site,
}) => {
	const [page, other] = await openTwo(context, site)
	for (const tab of [page, other]) await tab.close()
	await context.clearCookies({ name: 'nudge_login' })
	site.offOnceRefused = true
	const opened = await context.newPage()
	await opened.goto(`${site.url}nowhere`)
	await noGoalsAnywhere(context, site, [opened])
})

for (const signIn of ['redirect', 'refusal', 'page'] as const) {
	test(`a Wi-Fi sign-in ${signIn} leaves open tabs and what is kept alone`, async ({
		context,
		site,
	}) => {
		const [page, other] = await openTwo(context, site)
		const { paths } = await readKept(page)
		site.signIn = signIn
		const opened = await context.newPage()
		for (const address of ['', 'progress', 'login', 'nowhere']) {
			await opened.goto(site.url + address)
			await expect(opened.getByRole('heading', { name: 'Sign in to the Wi-Fi' })).toBeVisible()
		}
		// Time for word to reach the other tabs, if any was sent.
		await page.waitForTimeout(500)
		for (const tab of [page, other]) {
			await expect(goal(tab, 'Water the plants')).toBeVisible()
			await expect(tab).toHaveURL(site.url)
		}
		expect((await readKept(page)).paths).toEqual(paths)

		site.signIn = null
		site.connection = 'off'
		await opened.goto(site.url)
		await expect(goal(opened, 'Water the plants')).toBeVisible()
		site.connection = 'on'
		await opened.reload()
		await expect(goal(opened, 'Water the plants')).toBeVisible()
		await expect(saved(opened)).toBeVisible()
	})
}

test('the old address opens the list, and keeps it for offline', async ({ context, site }) => {
	const [page] = await openTwo(context, site)
	await page.goto(`${site.url}today`)
	await expect(goal(page, 'Water the plants')).toBeVisible()
	expect(page.url()).toBe(site.url)
	await expect(saved(page)).toBeVisible()
	site.connection = 'off'
	await page.goto(`${site.url}today`)
	await expect(goal(page, 'Water the plants')).toBeVisible()
})

test('going out of sight on the login page leaves the password being typed', async ({
	context,
	site,
}) => {
	site.port = LOGIN_PORT
	const page = await context.newPage()
	await page.goto(site.url)
	await page.waitForLoadState('networkidle')
	const { opened } = site
	await page.getByLabel('Password').fill('half a pass')
	await goAway(page)
	await page.waitForTimeout(500)
	await expect(page.getByLabel('Password')).toHaveValue('half a pass')
	expect(site.opened).toBe(opened)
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
