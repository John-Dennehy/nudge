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

/** Holds each call to Nudge until told how it ends. */
async function holdCalls(page: Page) {
	const calls: Route[] = []
	await page.route('**/_serverFn/**', async (route) => {
		if (route.request().method() === 'GET') await route.continue()
		else calls.push(route)
	})
	/** A second try may wait up to ten seconds for the first one. */
	const sent = (count: number) => expect.poll(() => calls.length, { timeout: 15_000 }).toBe(count)
	return { calls, sent }
}

const linkingCode = (page: Page) => page.locator('strong.font-mono')
const sorry = (page: Page) => page.getByRole('alert').filter({ hasText: FAILED })

test('pressing "Get a linking code" twice asks once, and trying again after a failure works', async ({
	page,
}) => {
	await page.goto('/progress')
	const getCode = page.getByRole('button', { name: 'Get a linking code' })
	await expect(getCode).toBeVisible()
	const { calls, sent } = await holdCalls(page)
	await getCode.dblclick()
	await sent(1)
	await calls[0]?.abort()
	await expect(sorry(page)).toBeVisible()
	expect(calls).toHaveLength(1)

	await getCode.dblclick()
	await sent(2)
	await calls[1]?.continue()
	await expect(linkingCode(page)).toHaveText(/\w+-\w+-\d+/)
	await expect(sorry(page)).toHaveCount(0)
	expect(calls).toHaveLength(2)
})

/** Checks that the code on screen moves another device over to this list. */
async function expectLinks(page: Page, goal: RegExp) {
	const code = (await linkingCode(page).textContent()) ?? ''
	const device = await page.context().browser()?.newContext()
	if (!device) throw new Error('No browser')
	const other = await device.newPage()
	await other.goto(`${new URL(page.url()).origin}/progress`)
	await other.getByRole('textbox', { name: /code from another device/ }).fill(code)
	await other.getByRole('button', { name: 'Link this device' }).click()
	await expect(other).not.toHaveURL(/\/progress$/)
	await expect(other.getByRole('button', { name: goal })).toHaveCount(1)
	await device.close()
}

/** How a try can go. Nudge keeps only the last code it made, even if its reply is lost. */
const TRIES = {
	works: async (route: Route) => {
		const response = await route.fetch()
		return () => route.fulfill({ response })
	},
	'never reaches Nudge': async (route: Route) => () => route.abort(),
	'loses its reply': async (route: Route) => {
		await route.fetch()
		return () => route.abort()
	},
}

for (const [first, second] of [
	['works', 'works'],
	['works', 'never reaches Nudge'],
	['works', 'loses its reply'],
	['never reaches Nudge', 'works'],
	['loses its reply', 'works'],
] as const) {
	for (const endsFirst of ['first', 'second']) {
		test(`only the newest press for a code counts: the first ${first}, the second ${second}, the ${endsFirst} ends first`, async ({
			page,
		}) => {
			await page.clock.install()
			await page.goto('/today')
			await page.getByRole('textbox', { name: /on your mind/i }).fill('call the bank')
			await page.getByRole('button', { name: /^(Untangle it|Add)$/ }).click()
			await expect(page.getByRole('button', { name: /^Call the bank · / })).toHaveCount(1)
			await expect(page.getByRole('status').filter({ hasText: /^Saved$/ })).toBeVisible()
			await page.goto('/progress')
			const getCode = page.getByRole('button', { name: 'Get a linking code' })
			await expect(getCode).toBeVisible()
			const { calls, sent } = await holdCalls(page)
			await getCode.click()
			await sent(1)
			const endFirst = await TRIES[first](calls[0] as Route)
			// The first try has gone quiet, so another is let through.
			await page.clock.fastForward(16_000)
			await getCode.click()
			await sent(2)
			const endSecond = await TRIES[second](calls[1] as Route)

			const expectSecondShown = async () => {
				await expect(linkingCode(page)).toHaveCount(second === 'works' ? 1 : 0)
				await expect(sorry(page)).toHaveCount(second === 'works' ? 0 : 1)
			}
			if (endsFirst === 'first') {
				await endFirst()
				await page.waitForTimeout(300)
				await expect(linkingCode(page)).toHaveCount(0)
				await expect(sorry(page)).toHaveCount(0)
				await endSecond()
				await expectSecondShown()
			} else {
				await endSecond()
				await expectSecondShown()
				const shown = await page.locator('main').innerText()
				await endFirst()
				await page.waitForTimeout(300)
				expect(await page.locator('main').innerText()).toBe(shown)
				await expectSecondShown()
			}

			if (second !== 'works') {
				await page.unroute('**/_serverFn/**')
				await getCode.click()
				await expect(linkingCode(page)).toHaveText(/\w+-\w+-\d+/)
				await expect(sorry(page)).toHaveCount(0)
			}
			await expectLinks(page, /^Call the bank · /)
		})
	}
}

for (const works of ['first', 'second']) {
	test(`deleting never says it failed once it has worked: two tries, the ${works} works`, async ({
		page,
	}) => {
		await page.clock.install()
		await page.goto('/progress')
		await page.getByRole('button', { name: 'Delete everything' }).click()
		const yes = page.getByRole('button', { name: 'Yes, delete it all' })
		const { calls, sent } = await holdCalls(page)
		// The front page never comes, so this one stays up after the delete has worked.
		await page.evaluate(() => {
			const { navigation } = window as unknown as { navigation: EventTarget }
			navigation.addEventListener('navigate', (leaving) => {
				leaving.preventDefault()
				document.title = 'Leaving'
			})
		})
		await yes.dblclick()
		await sent(1)
		await page.waitForTimeout(300)
		expect(calls).toHaveLength(1)
		await page.clock.fastForward(16_000)
		await yes.click()
		await sent(2)

		if (works === 'first') {
			await calls[0]?.continue()
			await expect(page).toHaveTitle('Leaving')
			await calls[1]?.abort()
		} else {
			await calls[0]?.abort()
			await calls[1]?.continue()
			await expect(page).toHaveTitle('Leaving')
		}
		await page.waitForTimeout(300)
		await expect(sorry(page)).toHaveCount(0)
		// Nor does pressing again while the page is on its way.
		await yes.click()
		await page.waitForTimeout(300)
		expect(calls).toHaveLength(2)
		await expect(sorry(page)).toHaveCount(0)
	})
}
