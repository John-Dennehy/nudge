import { readFileSync } from 'node:fs'
import { createServer, request as forward } from 'node:http'
import type { AddressInfo } from 'node:net'
import { type BrowserContext, expect, type Page, test } from '@playwright/test'
import { PORT } from '../playwright.config'

/**
 * Two tabs of one browser share its saved copy. Each test here lost goals, or brought deleted
 * ones back, before that copy was shared safely (#40).
 */

const SERVER_CALLS = '**/_serverFn/**'

async function openToday(context: BrowserContext): Promise<Page> {
	const page = await context.newPage()
	await page.goto('/')
	await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
	return page
}

async function add(page: Page, text: string) {
	await page.getByRole('textbox', { name: /on your mind/i }).fill(text)
	await page.getByRole('button', { name: 'Add', exact: true }).click()
}

const goal = (page: Page, title: string) =>
	page.getByRole('button', { name: new RegExp(`^${title} · `) })

const saved = (page: Page) => page.getByRole('status').filter({ hasText: /^Saved$/ })

/** Makes saving fail in every tab, as if offline, until it's called off. */
async function goOffline(context: BrowserContext) {
	await context.route(SERVER_CALLS, (route) => route.abort())
	return () => context.unroute(SERVER_CALLS)
}

/** What the server holds, seen by a second device with no copy of its own. */
async function expectOnServer(context: BrowserContext, titles: string[]) {
	const page = await context.newPage()
	await page.goto('/progress')
	await page.getByRole('button', { name: 'Get a linking code' }).click()
	const code = await page.locator('strong.font-mono').textContent()
	const device = await context.browser()?.newContext()
	if (!device) throw new Error('No browser')
	const other = await device.newPage()
	await other.goto(`${new URL(page.url()).origin}/progress`)
	await other.getByRole('textbox', { name: /code from another device/ }).fill(code ?? '')
	await other.getByRole('button', { name: 'Link this device' }).click()
	await expect(other).toHaveURL(/:\d+\/$/)
	for (const title of titles) await expect(goal(other, title)).toHaveCount(1)
	await expect(other.getByRole('heading', { name: `Everything (${titles.length})` })).toBeVisible()
	await device.close()
	await page.close()
}

test('a change in one tab keeps a goal another tab could not save', async ({ context }) => {
	const older = await openToday(context)
	const newer = await openToday(context)
	const backOnline = await goOffline(context)

	await add(newer, 'call the bank')
	await expect(goal(newer, 'Call the bank')).toBeVisible()
	await newer.close()
	await add(older, 'water the plants')
	await expect(goal(older, 'Water the plants')).toBeVisible()
	await expect(goal(older, 'Call the bank')).toBeVisible()
	await older.close()

	await backOnline()
	const again = await openToday(context)
	await expect(goal(again, 'Call the bank')).toHaveCount(1)
	await expect(goal(again, 'Water the plants')).toHaveCount(1)
	await expectOnServer(context, ['Call the bank', 'Water the plants'])
})

test('both tabs adding goals at the same moment keeps them all', async ({ context }) => {
	const one = await openToday(context)
	const two = await openToday(context)
	const backOnline = await goOffline(context)
	const titles: string[] = []
	for (const n of ['one', 'two', 'three', 'four']) {
		await one.getByRole('textbox', { name: /on your mind/i }).fill(`post letter ${n}`)
		await two.getByRole('textbox', { name: /on your mind/i }).fill(`wash shirt ${n}`)
		await Promise.all(
			[one, two].map((page) => page.getByRole('button', { name: 'Add', exact: true }).click()),
		)
		titles.push(`Post letter ${n}`, `Wash shirt ${n}`)
		await expect(goal(one, `Post letter ${n}`)).toBeVisible()
		await expect(goal(two, `Wash shirt ${n}`)).toBeVisible()
	}
	await Promise.all([one.close(), two.close()])

	await backOnline()
	const again = await openToday(context)
	for (const title of titles) await expect(goal(again, title)).toHaveCount(1)
	await expectOnServer(context, titles)
})

test('both tabs saving online at the same moment keeps them all, once each', async ({
	context,
}) => {
	const one = await openToday(context)
	const two = await openToday(context)
	await one.getByRole('textbox', { name: /on your mind/i }).fill('call the bank')
	await two.getByRole('textbox', { name: /on your mind/i }).fill('water the plants')
	await Promise.all(
		[one, two].map((page) => page.getByRole('button', { name: 'Add', exact: true }).click()),
	)
	for (const page of [one, two]) {
		await expect(goal(page, 'Call the bank')).toHaveCount(1)
		await expect(goal(page, 'Water the plants')).toHaveCount(1)
		await expect(saved(page)).toBeVisible()
	}
	await expectOnServer(context, ['Call the bank', 'Water the plants'])
})

for (const reached of [false, true]) {
	test(`a tab closed mid-save, ${reached ? 'after' : 'before'} the server got it, loses and doubles nothing`, async ({
		context,
	}) => {
		const older = await openToday(context)
		const newer = await openToday(context)
		let sent = () => {}
		const sending = new Promise<void>((resolve) => {
			sent = resolve
		})
		// Otherwise the older tab may save the goal first, which is right but not what's tested here.
		await older.route(SERVER_CALLS, (route) => route.abort())
		// The reply never comes back to this tab.
		await newer.route(SERVER_CALLS, async (route) => {
			if (reached) await route.fetch()
			await route.abort()
			sent()
		})
		await add(newer, 'call the bank')
		await sending
		await newer.close()
		await older.unroute(SERVER_CALLS)

		await add(older, 'water the plants')
		await expect(goal(older, 'Call the bank')).toHaveCount(1)
		await expect(saved(older)).toBeVisible()
		await expectOnServer(context, ['Call the bank', 'Water the plants'])
	})
}

for (const problem of ['full', 'blocked'] as const) {
	test(`with storage ${problem}, goals still save and another tab's stay`, async ({ context }) => {
		const older = await openToday(context)
		const newer = await openToday(context)
		const backOnline = await goOffline(context)
		await add(newer, 'call the bank')
		await expect(goal(newer, 'Call the bank')).toBeVisible()
		await newer.close()

		await older.evaluate((how) => {
			const refuse = () => {
				throw new DOMException('No', how === 'full' ? 'QuotaExceededError' : 'SecurityError')
			}
			Storage.prototype.setItem = refuse
			if (how === 'blocked') Object.defineProperty(window, 'localStorage', { get: refuse })
		}, problem)
		await add(older, 'water the plants')
		await expect(goal(older, 'Water the plants')).toBeVisible()
		await backOnline()
		await add(older, 'post the letter')
		await expect(saved(older)).toBeVisible({ timeout: 15_000 })
		await older.close()

		await openToday(context)
		await expectOnServer(context, ['Call the bank', 'Water the plants', 'Post the letter'])
	})
}

test('delete everything stays deleted when another tab is open', async ({ context }) => {
	const older = await openToday(context)
	await add(older, 'call the bank')
	await expect(saved(older)).toBeVisible()
	// One more that never reaches the server.
	const backOnline = await goOffline(context)
	await add(older, 'water the plants')
	await expect(older.getByText(/^Offline/)).toBeVisible()
	await backOnline()
	const box = older.getByRole('textbox', { name: /on your mind/i })
	await box.fill('half typed')

	const newer = await context.newPage()
	await newer.goto('/progress')
	await newer.getByRole('button', { name: 'Delete everything' }).click()
	await newer.getByRole('button', { name: 'Yes, delete it all' }).click()
	await expect(newer).toHaveURL(/:\d+\/$/)

	// The other tab lets go of them too, and what's added there afterwards is all there is.
	await expect(goal(older, 'Call the bank')).toHaveCount(0)
	await expect(saved(older)).toBeVisible()
	await expect(box).toHaveValue('half typed')
	await add(older, 'post the letter')
	await expect(goal(older, 'Post the letter')).toBeVisible()
	await expect(saved(older)).toBeVisible()
	await older.reload()
	await expect(goal(older, 'Post the letter')).toBeVisible()
	await expect(older.getByRole('heading', { name: 'Everything (1)' })).toBeVisible()
	const kept = await older.evaluate(() => JSON.stringify(localStorage))
	expect(kept).not.toMatch(/call the bank|water the plants/i)
	await expectOnServer(context, ['Post the letter'])
})

test('linking to another list moves an open tab over to it', async ({ context, browser }) => {
	const older = await openToday(context)
	await add(older, 'call the bank')
	await expect(saved(older)).toBeVisible()

	const device = await browser.newContext()
	const other = await openToday(device)
	await add(other, 'water the plants')
	await expect(saved(other)).toBeVisible()
	await other.goto('/progress')
	await other.getByRole('button', { name: 'Get a linking code' }).click()
	const code = await other.locator('strong.font-mono').textContent()

	const box = older.getByRole('textbox', { name: /on your mind/i })
	await box.fill('half typed')
	const newer = await context.newPage()
	await newer.goto('/progress')
	await newer.getByRole('textbox', { name: /code from another device/ }).fill(code ?? '')
	await newer.getByRole('button', { name: 'Link this device' }).click()
	await expect(newer).toHaveURL(/:\d+\/$/)

	await expect(goal(older, 'Water the plants')).toBeVisible()
	await expect(goal(older, 'Call the bank')).toHaveCount(0)
	await expect(box).toHaveValue('half typed')
	await add(older, 'post the letter')
	await expect(saved(older)).toBeVisible()
	await expectOnServer(context, ['Water the plants', 'Post the letter'])
	await device.close()
})

for (const [first, second] of [
	['link', 'link'],
	['delete', 'link'],
	['link', 'delete'],
] as const) {
	test(`${first} then ${second}: a tab on the version before this one brings nothing back`, async ({
		context,
		browser,
	}) => {
		const start = await openToday(context)
		await add(start, 'call the bank')
		await expect(saved(start)).toBeVisible()
		// What a tab on that version still holds: the whole list together, with no sign of this version.
		const old = await start.evaluate(() => {
			const { by, ...copy } = JSON.parse(localStorage.getItem('nudge_journal_v2') ?? '{}')
			return copy
		})
		expect(old.confirmed.length).toBeGreaterThan(0)
		await start.close()

		const page = await context.newPage()
		const leave = async (how: 'link' | 'delete', text: string) => {
			await page.goto('/progress')
			if (how === 'delete') {
				await page.getByRole('button', { name: 'Delete everything' }).click()
				await page.getByRole('button', { name: 'Yes, delete it all' }).click()
				await expect(page).toHaveURL(/:\d+\/$/)
				await page.goto('/')
			} else {
				const device = await browser.newContext()
				const other = await openToday(device)
				await add(other, text)
				await expect(saved(other)).toBeVisible()
				await other.goto('/progress')
				await other.getByRole('button', { name: 'Get a linking code' }).click()
				const code = await other.locator('strong.font-mono').textContent()
				await device.close()
				await page.getByRole('textbox', { name: /code from another device/ }).fill(code ?? '')
				await page.getByRole('button', { name: 'Link this device' }).click()
				await expect(page).toHaveURL(/:\d+\/$/)
				await expect(goal(page, text)).toBeVisible()
			}
			await expect(saved(page)).toBeVisible()
		}
		await leave(first, 'Post letter')
		await leave(second, 'Wash shirt')

		// That tab writes its copy over the top, while this one is open.
		const writer = await context.newPage()
		await writer.goto('/favicon.svg')
		await writer.evaluate(
			(copy) => localStorage.setItem('nudge_journal_v2', JSON.stringify(copy)),
			old,
		)
		await add(page, 'water the plants')
		await expect(goal(page, 'Water the plants')).toBeVisible()
		await expect(saved(page)).toBeVisible()
		await expect(goal(page, 'Call the bank')).toHaveCount(0)
		await expectOnServer(
			context,
			second === 'link' ? ['Wash shirt', 'Water the plants'] : ['Water the plants'],
		)
	})
}

for (const open of [true, false]) {
	test(`a tab on the version before this one writes a shorter list, then cookies are cleared with ${open ? 'this version open' : 'no tab open'}`, async ({
		context,
	}) => {
		const page = await openToday(context)
		for (const text of ['call the bank', 'water the plants']) await add(page, text)
		await expect(goal(page, 'Water the plants')).toBeVisible()
		await expect(saved(page)).toBeVisible()
		if (!open) await page.close()
		// That tab only ever got the first goal.
		const writer = await context.newPage()
		await writer.goto('/favicon.svg')
		await writer.evaluate(() => {
			const { confirmed } = JSON.parse(localStorage.getItem('nudge_journal_v2') ?? '{}')
			const copy = { seq: 1, confirmed: confirmed.slice(0, 1), pending: [] }
			localStorage.setItem('nudge_journal_v2', JSON.stringify(copy))
		})
		await context.clearCookies()
		if (open) await page.close()
		const again = await openToday(context)
		await expect(goal(again, 'Water the plants')).toBeVisible()
		await expectOnServer(context, ['Call the bank', 'Water the plants'])
	})
}

test('clearing cookies with two tabs open puts the whole list back', async ({ context }) => {
	const older = await openToday(context)
	await add(older, 'call the bank')
	await expect(saved(older)).toBeVisible()
	const newer = await openToday(context)
	await expect(goal(newer, 'Call the bank')).toBeVisible()

	await context.clearCookies()
	await add(older, 'water the plants')
	await add(newer, 'post the letter')
	const all = ['Call the bank', 'Water the plants', 'Post the letter']
	for (const page of [older, newer]) {
		for (const title of all) await expect(goal(page, title)).toHaveCount(1)
		await expect(saved(page)).toBeVisible()
	}
	await expectOnServer(context, all)
})

test('delete everything waits for a save under way in another tab', async ({ context }) => {
	const older = await openToday(context)
	const newer = await context.newPage()
	await newer.goto('/progress')
	await newer.getByRole('button', { name: 'Delete everything' }).click()

	let sent = () => {}
	const sending = new Promise<void>((resolve) => {
		sent = resolve
	})
	let letGo = () => {}
	const held = new Promise<void>((resolve) => {
		letGo = resolve
	})
	await older.route(SERVER_CALLS, async (route) => {
		sent()
		await held
		await route.continue()
	})
	// Only the older tab may save, so its save is the one under way.
	await newer.route(SERVER_CALLS, async (route) => {
		if (route.request().postData()?.includes('dumped')) await route.abort()
		else await route.continue()
	})
	await add(older, 'call the bank')
	await sending
	await newer.getByRole('button', { name: 'Yes, delete it all' }).click()
	// Long enough for a delete that didn't wait to have gone through.
	await newer.waitForTimeout(1000)
	letGo()

	await expect(newer).toHaveURL(/:\d+\/$/)
	await expect(goal(older, 'Call the bank')).toHaveCount(0)
	const again = await openToday(context)
	await expect(goal(again, 'Call the bank')).toHaveCount(0)
	await add(again, 'post the letter')
	await expect(saved(again)).toBeVisible()
	await expectOnServer(context, ['Post the letter'])
})

test('the download has a goal another tab could not save, online or not', async ({ context }) => {
	const first = await openToday(context)
	await add(first, 'water the plants')
	await expect(saved(first)).toBeVisible()
	const progress = await context.newPage()
	await progress.goto('/progress')
	const backOnline = await goOffline(context)
	await add(first, 'call the bank')
	await expect(goal(first, 'Call the bank')).toBeVisible()
	await first.close()

	const downloaded = async () => {
		const [download] = await Promise.all([
			progress.waitForEvent('download'),
			progress.getByRole('button', { name: 'Download everything' }).click(),
		])
		const file = JSON.parse(readFileSync(await download.path(), 'utf8'))
		return file.goals.map((g: { title: string }) => g.title).sort()
	}
	expect(await downloaded()).toEqual(['Call the bank', 'Water the plants'])
	await expect(progress.getByText('Might not be all. Don’t delete yet.')).toBeVisible()
	await backOnline()
	expect(await downloaded()).toEqual(['Call the bank', 'Water the plants'])
	await expect(progress.getByText(/Might not be all/)).toHaveCount(0)
})

test('a linking code asked for during the very first save is for the same list', async ({
	context,
	browser,
}) => {
	let sent = () => {}
	const sending = new Promise<void>((resolve) => {
		sent = resolve
	})
	let letGo = () => {}
	const held = new Promise<void>((resolve) => {
		letGo = resolve
	})
	// The server has made the list, but this browser hasn't heard yet. Playwright's own way of
	// holding up an answer gives the browser its cookie at once, so this stands in between and
	// holds back all of it. Only the save's: a code asked for too soon would be for another list,
	// and this browser would then go back to the first one.
	let saving = false
	const site = createServer((req, res) => {
		const { url, method, headers } = req
		const onward = forward(
			{ port: PORT, host: 'localhost', path: url, method, headers },
			async (reply) => {
				if (method !== 'GET' && !saving) {
					saving = true
					sent()
					await held
				}
				res.writeHead(reply.statusCode ?? 502, reply.headers)
				reply.pipe(res)
			},
		)
		onward.on('error', () => res.destroy())
		req.pipe(onward)
	})
	await new Promise<void>((resolve) => site.listen(0, resolve))
	const url = `http://localhost:${(site.address() as AddressInfo).port}`
	const device = await browser.newContext()
	try {
		const first = await context.newPage()
		await first.goto(url)
		await expect(saved(first)).toBeVisible()
		const progress = await context.newPage()
		await progress.goto(`${url}/progress`)
		const getCode = progress.getByRole('button', { name: 'Get a linking code' })
		await expect(getCode).toBeVisible()
		expect(await context.cookies()).toEqual([])
		await add(first, 'call the bank')
		await sending
		expect(await context.cookies()).toEqual([])
		await getCode.click()
		// Long enough for a code that didn't wait its turn to be asked for with no list to name.
		await progress.waitForTimeout(1000)
		letGo()
		const code = await progress.locator('strong.font-mono').textContent()

		const other = await device.newPage()
		await other.goto('/progress')
		await other.getByRole('textbox', { name: /code from another device/ }).fill(code ?? '')
		await other.getByRole('button', { name: 'Link this device' }).click()
		await expect(other).toHaveURL(/:\d+\/$/)
		await expect(goal(other, 'Call the bank')).toBeVisible()
	} finally {
		await device.close()
		await context.close()
		site.closeAllConnections()
		site.close()
	}
})
