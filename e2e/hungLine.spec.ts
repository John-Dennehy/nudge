import { type BrowserContext, expect, type Page, test } from '@playwright/test'
import { phoneLine } from './phoneLine'
import { add as addNow, box, done, leaveChecking, openBox } from './tipOut'

/**
 * A connection that hangs instead of failing. One unanswered call used to hold up every later save
 * until Nudge was closed. The page's clock is moved on, so that these don't wait for real.
 */

let line: Awaited<ReturnType<typeof phoneLine>>

test.beforeEach(async ({ baseURL }) => {
	line = await phoneLine(Number(new URL(baseURL ?? '').port))
})
test.afterEach(() => line.close())

const status = (page: Page, text: RegExp) => page.getByRole('status').filter({ hasText: text })

const goal = (page: Page, title: string) =>
	page.getByRole('button', { name: new RegExp(`^${title} · `) })

async function openList(context: BrowserContext): Promise<Page> {
	const page = await context.newPage()
	await page.clock.install()
	await page.goto(`${line.url}/today`)
	await expect(status(page, /^Saved$/)).toBeVisible()
	return page
}

/** Adds something, and waits until the save is on its way. Leads to checking it. */
async function send(page: Page, text: string) {
	await openBox(page)
	await box(page).fill(text)
	const sending = page.waitForRequest((request) => request.method() === 'POST')
	await done(page).click()
	await sending
}

async function add(page: Page, text: string) {
	await send(page, text)
	await leaveChecking(page).click()
}

/** What the server holds, seen by a second device with no copy of its own. */
async function expectOnServer(context: BrowserContext, titles: string[]) {
	const page = await context.newPage()
	await page.goto(`${line.url}/progress`)
	await page.getByRole('button', { name: 'Get a linking code' }).click()
	const code = await page.locator('strong.font-mono').textContent()
	const device = await context.browser()?.newContext()
	if (!device) throw new Error('No browser')
	const other = await device.newPage()
	await other.goto(`${line.url}/progress`)
	await other.getByRole('textbox', { name: /code from another device/ }).fill(code ?? '')
	await other.getByRole('button', { name: 'Link this device' }).click()
	for (const title of titles) await expect(goal(other, title)).toHaveCount(1)
	await expect(other.getByRole('heading', { name: `Everything (${titles.length})` })).toBeVisible()
	await device.close()
	await page.close()
}

const HANGS = {
	'before the server gets it': () => {
		line.sendingHangs = true
	},
	'after it saved, with no answer': () => {
		line.answersHangAfter = 0
	},
	'after it saved, with half an answer': () => {
		line.answersHangAfter = 300
	},
}

function backToNormal() {
	line.sendingHangs = false
	line.answersHangAfter = Number.POSITIVE_INFINITY
}

for (const [when, hang] of Object.entries(HANGS)) {
	test(`a save that hangs ${when} is tried again, and lands once`, async ({ context }) => {
		const page = await openList(context)
		await add(page, 'call the bank')
		await expect(status(page, /^Saved$/)).toBeVisible()

		hang()
		await send(page, 'water the plants')
		await page.waitForTimeout(500)
		backToNormal()
		await page.clock.fastForward(14_000)
		await expect(status(page, /^Saving…$/)).toBeVisible()
		await page.clock.fastForward(2_000)
		await expect(status(page, /^Offline/)).toBeVisible()
		await page.clock.fastForward(10_000)
		await expect(status(page, /^Saved$/)).toBeVisible()

		await leaveChecking(page).click()
		await expect(goal(page, 'Water the plants')).toHaveCount(1)
		await expectOnServer(context, ['Call the bank', 'Water the plants'])
	})
}

test('with two tabs open, a hung save that did land is not saved again by either', async ({
	context,
}) => {
	const one = await openList(context)
	const two = await openList(context)
	line.answersHangAfter = 0
	await add(one, 'call the bank')
	await expect(goal(two, 'Call the bank')).toBeVisible()
	await addNow(two, 'water the plants')
	await expect(goal(one, 'Water the plants')).toBeVisible()
	backToNormal()

	// Both tabs share one clock, so the second may be given up on as well, and take another turn.
	await one.clock.fastForward(16_000)
	await expect(async () => {
		await one.clock.fastForward(10_000)
		for (const page of [one, two])
			await expect(status(page, /^Saved$/)).toBeVisible({ timeout: 1000 })
	}).toPass()
	for (const page of [one, two]) {
		await expect(goal(page, 'Call the bank')).toHaveCount(1)
		await expect(goal(page, 'Water the plants')).toHaveCount(1)
	}
	await expectOnServer(context, ['Call the bank', 'Water the plants'])
})

test('a list that hangs while opening is asked for again, and sends what was waiting', async ({
	context,
}) => {
	const before = await openList(context)
	line.sendingHangs = true
	await add(before, 'call the bank')
	await before.close()
	line.sendingHangs = false

	const page = await context.newPage()
	await page.clock.install()
	const asking = page.waitForRequest((request) => {
		if (!request.url().includes('/_serverFn/')) return false
		// Held up from here on: the page itself has already arrived.
		line.sendingHangs = true
		return true
	})
	await page.goto(`${line.url}/today`)
	await asking
	await expect(goal(page, 'Call the bank')).toBeVisible()
	await page.waitForTimeout(500)
	line.sendingHangs = false
	await page.clock.fastForward(16_000)
	await expect(status(page, /^Offline/)).toBeVisible()
	await page.clock.fastForward(10_000)
	await expect(status(page, /^Saved$/)).toBeVisible()
	await expectOnServer(context, ['Call the bank'])
})

test('a list that hangs and then fails while opening is still asked for again', async ({
	context,
}) => {
	const before = await openList(context)
	line.sendingHangs = true
	await add(before, 'call the bank')
	await before.close()
	line.sendingHangs = false

	const page = await context.newPage()
	await page.clock.install()
	let tries = 0
	await page.route('**/_serverFn/**', async (route) => {
		tries++
		// The first never gets an answer, the second fails, then all is well.
		if (tries === 1) return
		if (tries === 2) return route.fulfill({ status: 503, body: 'Busy', contentType: 'text/plain' })
		await route.continue()
	})
	await page.goto(`${line.url}/today`)
	await expect(goal(page, 'Call the bank')).toBeVisible()
	await expect.poll(() => tries).toBe(1)
	await page.clock.fastForward(16_000)
	await expect(status(page, /^Offline/)).toBeVisible()
	await page.clock.fastForward(10_000)
	await expect.poll(() => tries).toBe(2)
	await page.waitForTimeout(500)
	await expect(status(page, /^Offline/)).toBeVisible()
	// It leaves longer each time.
	await page.clock.fastForward(20_000)
	await expect(status(page, /^Saved$/)).toBeVisible()
	await expectOnServer(context, ['Call the bank'])
})
