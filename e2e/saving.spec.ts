import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { type Browser, type BrowserContext, expect, type Page, test } from '@playwright/test'
import { add, box, tipOut } from './tipOut'

/**
 * What someone sees when saving doesn't go to plan (#77). Waiting is done by moving the page's own
 * clock on. With SHOTS set to a folder, it also takes a picture of everything at three widths.
 */

const SERVER_CALLS = '**/_serverFn/**'
const DAY = 24 * 60 * 60_000

const list = (page: Page) => page.getByRole('region', { name: /^Everything/ })
const status = (page: Page, text: RegExp) => page.getByRole('status').filter({ hasText: text })
const saved = (page: Page) => status(page, /^Saved$/)
const left = (page: Page) => page.getByTestId('left-out')
const row = (page: Page, title: string) =>
	list(page).getByRole('button', { name: new RegExp(`^${title}`) })

async function expectAccessible(page: Page) {
	const { violations } = await new AxeBuilder({ page })
		.disableRules(['page-has-heading-one'])
		.analyze()
	expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)])).toEqual([])
}

/** Nothing may stick out at the side, however narrow the screen. */
async function lookAt(page: Page, name: string) {
	const before = page.viewportSize()
	for (const [width, height] of [
		[320, 640],
		[390, 844],
		[1366, 768],
	] as const) {
		await page.setViewportSize({ width, height })
		const { wide, all } = await page.evaluate(() => ({
			wide: document.documentElement.clientWidth,
			all: document.documentElement.scrollWidth,
		}))
		expect(all, `${name} at ${width}`).toBeLessThanOrEqual(wide)
		if (process.env.SHOTS)
			await page.screenshot({ path: `${process.env.SHOTS}/${name}-${width}.png`, fullPage: true })
	}
	if (before) await page.setViewportSize(before)
}

/** The same list on another device. */
async function linked(page: Page, browser: Browser): Promise<Page> {
	await page.goto('/progress')
	await page.getByRole('button', { name: 'Get a linking code' }).click()
	const code = (await page.locator('strong').textContent()) ?? ''
	const other = await (await browser.newContext()).newPage()
	await other.goto('/progress')
	await other.getByLabel('Have a code from another device?').fill(code)
	await other.getByRole('button', { name: 'Link this device' }).click()
	await expect(list(other)).toBeVisible()
	await page.goto('/')
	await expect(list(page)).toBeVisible()
	return other
}

const fail = (context: BrowserContext) =>
	context.route(SERVER_CALLS, (route) =>
		route.fulfill({ status: 503, body: 'Busy', contentType: 'text/plain' }),
	)

test('opened while the server is failing, it all saves by itself once that’s back', async ({
	context,
	page,
}) => {
	await page.clock.install()
	await fail(context)
	await page.goto('/')
	await add(page, 'call the bank')
	await expect(status(page, /^Offline\. Changes are kept/)).toBeVisible()
	await expect(row(page, 'Call the bank')).toBeVisible()
	await lookAt(page, 'offline')

	await context.unroute(SERVER_CALLS)
	await page.clock.fastForward(2 * 60_000)
	await expect(saved(page)).toBeVisible()
	await expect(status(page, /^Offline/)).toHaveCount(0)
	// It's really there: another browser's copy has it too.
	await page.evaluate(() => localStorage.clear())
	await page.reload()
	await expect(row(page, 'Call the bank')).toBeVisible()
})

/** Leaves this device with no room for anything more. */
const fillStorage = (page: Page) =>
	page.evaluate(() => {
		let words = 'x'.repeat(1_000_000)
		for (let n = 0; words; n++)
			try {
				localStorage.setItem(`filler${n}`, words)
			} catch {
				words = words.slice(0, words.length >> 1)
			}
	})

for (const [why, name] of [
	['offline', 'full-offline'],
	['with the server failing', 'full-failing'],
] as const)
	test(`${why} and storage full, it asks for the page to be kept open, then saves`, async ({
		context,
		page,
	}) => {
		await page.goto('/')
		await add(page, 'call the bank')
		await expect(saved(page)).toBeVisible()
		await page.clock.install()
		await fillStorage(page)
		if (name === 'full-offline') await context.setOffline(true)
		else await fail(context)
		await add(page, 'buy milk')
		await expect(status(page, /^Offline\. Please keep this page open/)).toBeVisible()
		await expect(page.getByText(/kept on this device/)).toHaveCount(0)
		await expectAccessible(page)
		await lookAt(page, name)

		await context.setOffline(false)
		await context.unroute(SERVER_CALLS)
		await page.clock.fastForward(2 * 60_000)
		await expect(saved(page)).toBeVisible()
		await page.evaluate(() => localStorage.clear())
		await page.reload()
		await expect(row(page, 'Buy milk')).toBeVisible()
	})

test('a change from a clock that’s ahead says so, and saves by itself in time', async ({
	page,
}) => {
	const now = Date.now()
	await page.clock.install({ time: now + DAY })
	await page.goto('/')
	await expect(saved(page)).toBeAttached()
	await add(page, 'call the bank next month')
	await expect(status(page, /^“Call the bank” can’t be saved yet\.$/)).toBeVisible()
	await expect(
		page.getByText(/clock was ahead.*save it by itself when that time comes/),
	).toBeVisible()
	await expectAccessible(page)
	await lookAt(page, 'clock-ahead')
	await page.getByRole('button', { name: 'OK, got it' }).click()
	await expect(status(page, /will save by itself once its date comes/)).toBeVisible()
	await lookAt(page, 'clock-ahead-quiet')
})

test('a move made while the clock was days ahead saves, and so does the next', async ({ page }) => {
	await page.goto('/')
	await tipOut(page, 'buy milk next month\ncall mum next month\npost the letter next month')
	await page.getByRole('button', { name: /^Leave/ }).click()
	await expect(saved(page)).toBeAttached()
	await page.clock.install({ time: Date.now() + 3 * DAY })
	await page.reload()
	await expect(saved(page)).toBeAttached()
	const names = () =>
		page.getByRole('list', { name: 'Suggestions' }).getByTestId('note-heading').allTextContents()
	const [first, second] = await names()
	const saving = page.waitForResponse(
		(answer) => answer.request().method() === 'POST' && answer.url().includes('_serverFn'),
	)
	await page.getByRole('button', { name: 'Change the order' }).click()
	await page.keyboard.press('ArrowDown')
	await saving
	await expect(saved(page)).toBeAttached()
	await expect(status(page, /be saved/)).toHaveCount(0)
	// It's what the server has, not only this browser.
	await page.evaluate(() => localStorage.clear())
	await page.reload()
	await expect.poll(async () => (await names()).slice(0, 2)).toEqual([second, first])
})

test('the box lists only what was typed here, and “Add it again” in two tabs adds it once', async ({
	context,
	page,
	browser,
}) => {
	await page.goto('/')
	await add(page, 'call the plumber')
	const open = async () => {
		await row(page, 'Call the plumber').click()
		return page.getByRole('form', { name: 'Change this goal' })
	}
	const form = await open()
	await form.getByLabel('Why it matters').fill('The ceiling is dripping')
	await form.getByRole('button', { name: 'Save' }).click()
	await expect(saved(page)).toBeAttached()
	const phone = await linked(page, browser)
	await list(phone)
		.getByRole('button', { name: /^Remove/ })
		.click()
	await expect(list(phone)).toHaveCount(0)
	await expect(saved(phone)).toBeAttached()

	await open()
	await form.getByLabel('Done when').fill('It’s dry by the weekend')
	await form.getByRole('button', { name: 'Save' }).click()
	await expect(left(page)).toContainText('It’s dry by the weekend')
	await expect(left(page)).not.toContainText('The ceiling is dripping')
	await expect(left(page)).toContainText('everything else you’d said about it comes back too')
	await expectAccessible(page)
	await lookAt(page, 'left-out')

	const two = await context.newPage()
	await two.goto('/')
	const again = (tab: Page) => left(tab).getByRole('button', { name: 'Add it again' })
	await expect(again(two)).toBeVisible()
	// Taps wait for a moment after it shows. Both are pressed from inside their own page, at once.
	await two.waitForTimeout(700)
	await Promise.all(
		[page, two].map((tab) => again(tab).evaluate((button: HTMLElement) => button.click())),
	)
	for (const tab of [page, two]) {
		await expect(row(tab, 'Call the plumber')).toHaveCount(1)
		await expect(again(tab)).toHaveCount(0)
	}
	await phone.reload()
	await expect(row(phone, 'Call the plumber')).toHaveCount(1)
	await row(phone, 'Call the plumber').click()
	await expect(phone.getByLabel('Why it matters')).toHaveValue('The ceiling is dripping')
})

test('“Add it again” says it’s a second one, and leaves the one they’ve added themselves alone', async ({
	page,
	browser,
}) => {
	await page.goto('/')
	await add(page, 'call the plumber')
	const form = page.getByRole('form', { name: 'Change this goal' })
	const sayDoneWhen = async (words: string) => {
		await row(page, 'Call the plumber').click()
		await form.getByLabel('Done when').fill(words)
		await form.getByRole('button', { name: 'Save' }).click()
	}
	await expect(saved(page)).toBeAttached()
	const phone = await linked(page, browser)
	await list(phone)
		.getByRole('button', { name: /^Remove/ })
		.click()
	await expect(list(phone)).toHaveCount(0)
	await expect(saved(phone)).toBeAttached()

	await sayDoneWhen('The tap is dry')
	await expect(left(page)).toContainText('The tap is dry')
	await expect(left(page)).not.toContainText('a second one')
	await add(page, 'call the plumber')
	await sayDoneWhen('They have a date to come')
	await expect(left(page)).toContainText('The tap is dry')
	await expect(left(page)).toContainText('already one called that on your list')
	await expectAccessible(page)
	await lookAt(page, 'second-copy')

	await left(page).getByRole('button', { name: 'Add it again' }).click()
	const both = row(page, 'Call the plumber')
	await expect(both).toHaveCount(2)
	const said: string[] = []
	for (const at of [0, 1]) {
		await both.nth(at).click()
		said.push(await form.getByLabel('Done when').inputValue())
		await form.getByRole('button', { name: 'Cancel' }).click()
	}
	expect(said.sort()).toEqual(['The tap is dry', 'They have a date to come'])
})

test('linking says which unsaved changes would go first, and clears them from every tab', async ({
	page,
	context,
	browser,
}) => {
	test.slow()
	await page.goto('/')
	await add(page, 'call the bank')
	await expect(saved(page)).toBeAttached()

	const phone = await (await browser.newContext()).newPage()
	await phone.goto('/')
	await add(phone, 'paint the fence')
	await expect(saved(phone)).toBeAttached()
	await phone.goto('/progress')
	await phone.getByRole('button', { name: 'Get a linking code' }).click()
	const code = (await phone.locator('strong').textContent()) ?? ''

	await page.clock.install({ time: Date.now() + DAY })
	await page.reload()
	await row(page, 'Call the bank').click()
	await page.getByLabel('Why it matters').fill('The card was charged twice')
	await page.getByRole('button', { name: 'Save' }).click()
	await expect(status(page, /can’t be saved yet/)).toBeVisible()

	const progress = await context.newPage()
	await progress.goto('/progress')
	await progress.getByLabel('Have a code from another device?').fill(code)
	const link = progress.getByRole('button', { name: 'Link this device' })
	await link.click()
	const told = progress.getByRole('alert')
	await expect(told).toContainText('Linking would lose some changes you’ve made here')
	await expect(told.getByRole('listitem')).toHaveText(['Call the bank'])
	await expectAccessible(progress)
	await lookAt(progress, 'linking-unsaved')
	const stored = () => progress.evaluate(() => JSON.stringify(localStorage))
	await told.getByRole('button', { name: 'Not now' }).click()
	await expect(told).toHaveCount(0)
	await expect(link).toBeFocused()
	expect(await stored()).toContain('charged twice')

	const codeBox = progress.getByLabel('Have a code from another device?')
	await codeBox.fill('wrong-code-11')
	await link.click()
	await told.getByRole('button', { name: 'Link anyway' }).click()
	await expect(told).toContainText('That code didn’t work')
	await expect(codeBox).toBeFocused()
	expect(await stored()).toContain('charged twice')

	await codeBox.fill(code)
	await link.click()
	await told.getByRole('button', { name: 'Link anyway' }).click()
	for (const tab of [progress, page]) {
		await expect(list(tab)).toContainText('Paint the fence')
		await expect(list(tab)).not.toContainText('Call the bank')
		await expect(left(tab).getByRole('button')).toHaveCount(0)
	}
	expect(await stored()).not.toContain('charged twice')
})

test('“Download everything” has the words in the box, which linking would clear', async ({
	page,
	browser,
}) => {
	test.slow()
	await page.goto('/')
	await add(page, 'call the bank')
	await add(page, 'buy milk')
	await expect(saved(page)).toBeAttached()
	const other = await linked(page, browser)
	await list(other)
		.getByRole('button', { name: /^Remove “?Call the bank/ })
		.click()
	await expect(saved(other)).toBeAttached()
	await row(page, 'Call the bank').click()
	await page.getByLabel('Why it matters').fill('The card was charged twice')
	await page.getByRole('button', { name: 'Save' }).click()
	await expect(left(page)).toContainText('The card was charged twice')

	await page.goto('/progress')
	await page.getByLabel('Have a code from another device?').fill('maple-otter-42')
	await page.getByRole('button', { name: 'Link this device' }).click()
	await expect(page.getByRole('alert').getByRole('listitem')).toHaveText(['Call the bank'])
	await expect(page.getByRole('alert')).not.toContainText('saved')
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		page.getByRole('button', { name: 'Download everything' }).click(),
	])
	const file = JSON.parse(readFileSync(await download.path(), 'utf8'))
	expect(file.notOnTheList).toMatchObject([
		{ about: 'Call the bank', typed: { 'Why it matters': 'The card was charged twice' } },
	])
	expect(file.goals.map(({ title }: { title: string }) => title)).toEqual(['Buy milk'])
})

test('the question about linking goes once everything has saved', async ({ page, context }) => {
	await page.goto('/')
	await add(page, 'call the bank')
	await expect(saved(page)).toBeAttached()
	await fail(context)
	await row(page, 'Call the bank').click()
	await page.getByLabel('Why it matters').fill('The card was charged twice')
	await page.getByRole('button', { name: 'Save' }).click()
	await expect(status(page, /^Offline/)).toBeVisible()
	await page.goto('/progress')
	await page.getByLabel('Have a code from another device?').fill('maple-otter-42')
	const link = page.getByRole('button', { name: 'Link this device' })
	await link.click()
	const told = page.getByRole('alert')
	await expect(told.getByRole('listitem')).toHaveText(['Call the bank'])
	await told.getByRole('button', { name: 'Not now' }).focus()

	await context.unroute(SERVER_CALLS)
	await page.evaluate(() => window.dispatchEvent(new Event('online')))
	await expect(told).toContainText('Nothing would be lost')
	await expect(told.getByRole('listitem')).toHaveCount(0)
	await expect(link).toBeFocused()
	await lookAt(page, 'linking-sorted')
})

test('“Undo” after “Forget this one” is still there after a reload', async ({ page }) => {
	await page.goto('/')
	await tipOut(page, 'call mum\nbathroom')
	const named = (name: string) => page.getByRole('heading', { level: 2, name })
	await expect(named('Bathroom')).toBeVisible()
	await page.waitForTimeout(700)
	await page.getByRole('button', { name: 'Not quite' }).click()
	await page.waitForTimeout(700)
	await page.getByRole('button', { name: 'Forget this one' }).click()
	await expect(named('Call mum')).toBeVisible()
	await page.reload()
	await expect(named('Call mum')).toBeVisible()
	await lookAt(page, 'undo-after-reload')
	await page.getByRole('button', { name: 'Undo' }).click()
	await expect(named('Bathroom')).toBeVisible()
	await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0)
})

test('without Web Locks, what a closed tab left half typed is in the next one', async ({
	context,
}) => {
	await context.addInitScript(() => {
		Object.defineProperty(Navigator.prototype, 'locks', { value: undefined })
	})
	const first = await context.newPage()
	await first.goto('/')
	expect(await first.evaluate(() => navigator.locks)).toBeUndefined()
	await box(first).fill('ring Jo about the')
	// Playwright's own way of closing one doesn't tell the page.
	await first.goto('about:blank')
	await first.close()
	const next = await context.newPage()
	await next.goto('/')
	await expect(box(next)).toHaveValue('ring Jo about the')
})
