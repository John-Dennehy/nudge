import AxeBuilder from '@axe-core/playwright'
import { type Browser, type BrowserContext, expect, type Page, test } from '@playwright/test'
import { add } from './tipOut'

/** Starting something, doing it, and what comes after, with one undo for a slip (ADR 13). */

const DAY = 24 * 60 * 60_000
const list = (page: Page) => page.getByRole('region', { name: /^Everything/ })
const notes = (page: Page) => page.getByRole('list', { name: 'Suggestions' }).getByRole('button')
const doing = (page: Page) => page.getByTestId('agreed')
const done = (page: Page) => page.getByTestId('done')
const button = (page: Page, name: string | RegExp) =>
	page.getByRole('button', { name, exact: typeof name === 'string' })
const undo = (page: Page) => button(page, 'Undo')
const saved = (page: Page) => expect(page.getByText('Saved', { exact: true })).toBeAttached()
/** Taps wait for a moment after the screen changes. */
const aMoment = (page: Page) => page.waitForTimeout(600)
const note = (page: Page, name: string) => notes(page).filter({ hasText: name })
const row = (page: Page, name: string) =>
	list(page)
		.getByRole('listitem')
		.filter({ has: button(page, `Remove “${name}”`) })
		.last()

async function open(page: Page, words: string) {
	await page.goto('/')
	await add(page, words)
	await expect(notes(page).first()).toBeVisible()
	await aMoment(page)
}

async function start(page: Page, name: string) {
	await note(page, name).click()
	await expect(doing(page).getByRole('heading', { name })).toBeFocused()
	await aMoment(page)
}

async function finish(page: Page, name: string) {
	await start(page, name)
	await button(page, 'Done').click()
	await expect(done(page)).toContainText('Done.')
	await aMoment(page)
}

/** Another tab on the same list, looking at the notes. */
async function anotherTab(context: BrowserContext) {
	const other = await context.newPage()
	await other.goto('/')
	await saved(other)
	return other
}

/** The same list on a second device. */
async function anotherDevice(page: Page, browser: Browser) {
	await saved(page)
	await page.goto('/progress')
	await button(page, 'Get a linking code').click()
	const code = (await page.locator('strong.font-mono').textContent()) ?? ''
	const other = await (await browser.newContext()).newPage()
	await other.goto('/progress')
	await other.getByLabel('Have a code from another device?').fill(code)
	await button(other, 'Link this device').click()
	await expect(notes(other).first()).toBeVisible()
	await page.goto('/')
	return other
}

test.describe('doing', () => {
	test('shows how to begin and when to stop, in the colour of its note, and no clock', async ({
		page,
	}) => {
		await open(page, 'call the dentist about my tooth')
		const colour = await notes(page)
			.first()
			.evaluate((each) => getComputedStyle(each).backgroundColor)
		await start(page, 'Call the dentist')
		await expect(page.locator('body')).toHaveCSS('background-color', colour)
		await expect(doing(page)).toContainText('Bring up their number.')
		await expect(doing(page)).toContainText('“Hi. I’m calling about my tooth.”')
		await expect(doing(page)).toContainText('Done when the call is made.')
		await expect(doing(page)).not.toContainText(/minute|today|tomorrow|maybe/i)
		await expect(button(page, 'Talk to someone')).toBeAttached()
	})

	test('has a number, an address or a page they typed one tap away', async ({ page }) => {
		await open(
			page,
			'ring the garage on 0113 496 0123\nemail jo@example.co.uk about the car\nlook at https://example.com/menu',
		)
		for (const [name, words, href] of [
			['Ring the garage', 'Call 0113 496 0123', 'tel:01134960123'],
			['Email jo@example.co.uk', 'Email jo@example.co.uk', 'mailto:jo@example.co.uk'],
			['Look at https', 'Open example.com', 'https://example.com/menu'],
		] as const) {
			await list(page)
				.getByRole('listitem')
				.filter({ hasText: name })
				.getByRole('button', { name: 'Do this' })
				.click()
			await expect(doing(page).getByRole('link', { name: words })).toHaveAttribute('href', href)
			await aMoment(page)
			await button(page, 'Not this time').click()
			await aMoment(page)
		}
	})

	test('“Not this time” puts it back, with nothing said to have failed', async ({ page }) => {
		await open(page, 'call mum\ntidy the desk')
		await start(page, 'Call mum')
		await button(page, 'Not this time').click()
		await expect(page.getByRole('heading', { name: 'Fancy one of these?' })).toBeFocused()
		await expect(note(page, 'Call mum')).toBeVisible()
		const hasText = 'That’s back with the rest. No harm done.'
		await expect(page.locator('p:not([role=status])', { hasText })).toBeVisible()
		// Said once to screen readers, however it's shown.
		await expect(page.locator('[role=status]', { hasText })).toHaveCount(1)
		await expect(page.getByTestId('failed-line')).toHaveCount(0)
		await expect(page.getByRole('main')).not.toContainText(/fail|lesson|miss/i)
	})

	test('from far down the full list, the notes still start at the top', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 600 })
		await open(page, 'call mum\ntidy the desk\nwater the plants\ntext Jo\nbuy milk')
		// Something done to the list from down there moves where the browser was, too.
		await button(page, 'Remove “Text Jo”').click()
		for (const way of [['Not this time'], ['It failed', 'Let it go']]) {
			await row(page, 'Buy milk').getByRole('button', { name: 'Do this' }).click()
			for (const press of way) {
				await aMoment(page)
				await button(page, press).click()
			}
			await aMoment(page)
			expect(await page.evaluate(() => window.scrollY)).toBe(0)
		}
	})

	test('the words move without being stretched, and the next screen can be used at once', async ({
		page,
	}) => {
		await open(page, 'call mum\ntidy the desk')
		const stretched = await note(page, 'Call mum').evaluate(async (each) => {
			;(each as HTMLElement).click()
			const layer = document.querySelector('[data-leaving]')
			const words = layer?.querySelector(':scope > [data-grows]')
			if (!layer || !words?.textContent?.includes('Call mum')) return 'nothing moved'
			let most = 0
			while (layer.isConnected) {
				const { a, d } = new DOMMatrix(getComputedStyle(words).transform)
				most = Math.max(most, Math.abs(a - d))
				await new Promise(requestAnimationFrame)
			}
			return most
		})
		expect(stretched).toBeLessThan(0.001)
		await expect(doing(page).getByRole('heading', { name: 'Call mum' })).toBeFocused()
	})

	test('Back goes to the notes, and it’s still being done', async ({ page }) => {
		await open(page, 'call mum\ntidy the desk')
		await start(page, 'Call mum')
		await page.goBack()
		await expect(page.getByRole('main')).toContainText('You’re in the middle of “Call mum”.')
		await expect(note(page, 'Tidy the desk')).toBeVisible()
		await expect(note(page, 'Call mum')).toHaveCount(0)
		await page.goForward()
		await expect(doing(page)).toBeVisible()
		await page.goBack()
		await aMoment(page)
		await button(page, 'Carry on with it').click()
		await expect(doing(page).getByRole('heading', { name: 'Call mum' })).toBeFocused()
	})

	test('a reload and a look at Progress both come back to it', async ({ page }) => {
		await open(page, 'call mum\ntidy the desk')
		await start(page, 'Tidy the desk')
		const colour = await page
			.locator('body')
			.evaluate((body) => getComputedStyle(body).backgroundColor)
		await page.reload()
		await expect(doing(page)).toContainText('Doing now')
		await expect(page.locator('body')).toHaveCSS('background-color', colour)
		await page.getByRole('link', { name: 'Progress', exact: true }).click()
		await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible()
		await expect(page.locator('body')).not.toHaveCSS('background-color', colour)
		await page.getByRole('link', { name: 'Today' }).click()
		await expect(doing(page)).toBeVisible()
		await page.goBack()
		await expect(notes(page).first()).toBeVisible()
	})

	test('days later it opens there again, and hasn’t failed', async ({ context }) => {
		const page = await context.newPage()
		const now = Date.now()
		await page.clock.setSystemTime(now - 4 * DAY)
		await open(page, 'call mum today\ntidy the desk')
		await start(page, 'Call mum')
		await saved(page)
		await page.close()

		const later = await context.newPage()
		await later.clock.setSystemTime(now)
		await later.goto('/')
		await expect(doing(later).getByRole('heading', { name: 'Call mum' })).toBeVisible()
		await expect(doing(later)).toContainText('You’d started this. Still fancy it?')
		await expect(doing(later)).not.toContainText('Doing now')
		await aMoment(later)
		await button(later, 'Not this time').click()
		// It gets a new day, so it doesn't fail the moment it's put down.
		await expect(row(later, 'Call mum')).toBeVisible()
		await expect(later.getByTestId('failed-line')).toHaveCount(0)
	})

	test('something half typed comes first when Nudge opens', async ({ page }) => {
		await open(page, 'call mum\ntidy the desk')
		await start(page, 'Call mum')
		await page.goBack()
		await aMoment(page)
		await button(page, 'Add something').click()
		const box = page.getByRole('textbox', { name: 'What’s in your head?' })
		await box.fill('buy milk')
		await page.reload()
		await expect(box).toHaveValue('buy milk')
	})
})

test.describe('done', () => {
	test('lands with something true, offers another, and lets them stop', async ({ page }) => {
		await open(page, 'call mum\ntext Jo\ntidy the desk')
		await finish(page, 'Call mum')
		await expect(done(page).getByRole('heading')).toBeFocused()
		await button(page, 'Another little one?').click()
		await expect(page.getByRole('heading', { name: 'Fancy one of these?' })).toBeFocused()
		await aMoment(page)
		await finish(page, 'Text Jo')
		await expect(done(page)).toContainText(/two/i)
		await button(page, 'That’ll do for now').click()
		await expect(page.getByRole('heading', { name: '2 done today.' })).toBeFocused()
		await aMoment(page)
		await page.goBack()
		await expect(page.getByRole('heading', { name: 'Fancy this one?' })).toBeVisible()
	})

	test('a double tap on Done presses nothing else', async ({ page }) => {
		await open(page, 'call mum\ntext Jo\ntidy the desk')
		await start(page, 'Call mum')
		const at = await button(page, 'Done').boundingBox()
		if (!at) throw new Error('No Done')
		const [x, y] = [at.x + at.width / 2, at.y + at.height / 2]
		await page.mouse.click(x, y)
		await page.waitForTimeout(150)
		await page.mouse.click(x, y)
		await page.mouse.click(x, y + 60)
		await aMoment(page)
		await expect(done(page)).toBeVisible()
	})

	test('nor does a run of quick taps', async ({ page }) => {
		await open(page, 'call mum\ntext Jo\ntidy the desk')
		await start(page, 'Call mum')
		const at = await button(page, 'Done').boundingBox()
		if (!at) throw new Error('No Done')
		for (let taps = 0; taps < 6; taps++) {
			await page.mouse.click(at.x + at.width / 2, at.y + at.height / 2)
			await page.waitForTimeout(200)
		}
		await aMoment(page)
		await expect(done(page)).toBeVisible()
		await button(page, 'Another little one?').click()
		await expect(notes(page).first()).toBeVisible()
	})

	test('the stamp spills over the margins, and the page never scrolls sideways', async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 780 })
		await open(page, 'call mum\ntidy the desk')
		await start(page, 'Call mum')
		await button(page, 'Done').evaluate((press: HTMLElement) => press.click())
		// As big as it gets, just as it begins to land.
		const landing = await page.evaluate(() => {
			for (const each of document.getAnimations()) {
				each.pause()
				each.currentTime = 200
			}
			const stamp = document.querySelector<HTMLElement>('.stamp')
			if (!stamp) throw new Error('No stamp')
			const cutBy = []
			for (let up = stamp.parentElement; up && up !== document.body; up = up.parentElement)
				if (getComputedStyle(up).overflowX !== 'visible') cutBy.push(up.tagName)
			window.scrollTo(50, 0)
			const old = [...document.querySelectorAll<HTMLElement>('[data-leaving] h1')]
			return {
				cutBy,
				isWider: stamp.getBoundingClientRect().width > window.innerWidth,
				scrolled: window.scrollX,
				width: document.documentElement.scrollWidth,
				oldName: old.map((each) => Number(getComputedStyle(each.parentElement ?? each).opacity)),
			}
		})
		expect(landing).toMatchObject({ cutBy: [], isWider: true, scrolled: 0, width: 390 })
		for (const opacity of landing.oldName) expect(opacity).toBeLessThan(0.05)
	})

	test('a step says how far along the whole thing is, and never pushes the next', async ({
		page,
	}) => {
		await open(page, 'sort out my taxes')
		await finish(page, 'Find where the paperwork')
		await expect(done(page)).toContainText('That’s the first step of “Sort out my taxes”.')
		await expect(done(page)).not.toContainText(/next/i)
	})

	test('with nothing else to do, it offers nothing', async ({ page }) => {
		await open(page, 'call mum')
		await finish(page, 'Call mum')
		await expect(done(page).getByRole('button')).toHaveText(['Undo', 'That’ll do for now'])
	})

	test('stays right over midnight', async ({ page }) => {
		const midnight = new Date()
		midnight.setHours(24, 0, 0, 0)
		// A day back, as the server takes nothing from the future.
		await page.clock.install({ time: midnight.getTime() - DAY - 2 * 60_000 })
		await open(page, 'call mum\ntext Jo\ntidy the desk')
		await finish(page, 'Call mum')
		await button(page, 'Another little one?').click()
		await aMoment(page)
		await finish(page, 'Text Jo')
		await expect(done(page)).toContainText(/two/i)
		await page.clock.runFor(5 * 60_000)
		await expect(done(page)).toContainText('And that counts.')
		await button(page, 'That’ll do for now').click()
		await expect(page.getByRole('heading', { name: 'No rush.' })).toBeVisible()
	})
})

test.describe('undo', () => {
	test('goes straight back to doing it, and nothing counts as done', async ({ page }) => {
		await open(page, 'call mum\ntidy the desk')
		await finish(page, 'Call mum')
		await undo(page).click()
		await expect(doing(page).getByRole('heading', { name: 'Call mum' })).toBeFocused()
		await expect(undo(page)).toHaveCount(0)
		await page.goBack()
		await expect(page.getByRole('complementary')).not.toContainText('done')
		// Once is all there is to undo, and Forward doesn't bring "Done." back.
		await expect(undo(page)).toHaveCount(0)
		await page.goForward()
		await expect(doing(page)).toBeVisible()
	})

	test('is still there from the notes and after a reload, but not once they move on', async ({
		page,
	}) => {
		await open(page, 'call mum\ntext Jo\ntidy the desk')
		await finish(page, 'Call mum')
		await page.reload()
		await expect(done(page)).toBeVisible()
		await expect(undo(page)).toBeVisible()
		await button(page, 'Another little one?').click()
		await expect(page.getByText('“Call mum” is done.')).toBeVisible()
		await expect(undo(page)).toBeVisible()
		await aMoment(page)
		await start(page, 'Text Jo')
		await page.goBack()
		await expect(notes(page).first()).toBeVisible()
		await expect(undo(page)).toHaveCount(0)
	})

	test('lasts for an hour', async ({ page }) => {
		await page.clock.install({ time: Date.now() - DAY })
		await open(page, 'call mum\ntidy the desk')
		await finish(page, 'Call mum')
		await page.clock.runFor(58 * 60_000)
		await expect(undo(page)).toBeVisible()
		await page.clock.runFor(3 * 60_000)
		await expect(undo(page)).toHaveCount(0)
	})

	test('takes back “It failed”', async ({ page }) => {
		await open(page, 'call mum\ntidy the desk')
		await start(page, 'Call mum')
		await button(page, 'It failed').click()
		await aMoment(page)
		await button(page, 'It was something else').click()
		await aMoment(page)
		await button(page, 'Say it in my own words').click()
		await page.getByLabel('In your own words').fill('The line was busy')
		await page.goBack()
		await aMoment(page)
		await undo(page).click()
		await expect(doing(page).getByRole('heading', { name: 'Call mum' })).toBeFocused()
		await expect(page.getByTestId('left-out').getByRole('button')).toHaveCount(0)
		// What they'd written is there again if it does fail.
		await aMoment(page)
		await button(page, 'It failed').click()
		await aMoment(page)
		await button(page, 'It was something else').click()
		await expect(page.getByLabel('In your own words')).toHaveValue('The line was busy')
	})

	test('puts back what was taken off, where it was, with what was half typed', async ({ page }) => {
		await open(page, 'call mum\ntidy the desk\nsort out my taxes')
		const before = await list(page).innerHTML()
		await list(page)
			.getByRole('button', { name: /^Tidy the desk/ })
			.click()
		await page.getByLabel('Why it matters').fill('So I can think')
		await row(page, 'Tidy the desk')
			.getByRole('button', { name: /^Remove/ })
			.click()
		await expect(list(page)).toContainText('“Tidy the desk” is off your list.')
		await undo(page).click()
		await expect(page.getByLabel('Why it matters')).toHaveValue('So I can think')
		await button(page, 'Cancel').click()
		const same = (html: string) => html.replace(/goal-[\w-]+/g, 'goal').replace(/_r_\w+_/g, '')
		await expect.poll(async () => same(await list(page).innerHTML())).toBe(same(before))
	})

	test('puts back a whole job with its steps', async ({ page }) => {
		await open(page, 'call mum\nsort out my taxes')
		const before = await list(page).getByRole('listitem').allTextContents()
		for (const name of ['All done: “Sort out my taxes”', 'Remove “Sort out my taxes”']) {
			await button(page, name).click()
			await expect(page.getByText('Find where the paperwork for my taxes is')).toHaveCount(0)
			await aMoment(page)
			await undo(page).click()
			await expect.poll(() => list(page).getByRole('listitem').allTextContents()).toEqual(before)
			await expect(list(page).getByRole('button', { name: /^Sort out my taxes/ })).toBeFocused()
			await aMoment(page)
		}
	})

	test('gives back the steps of something made into a quick task', async ({ page }) => {
		await open(page, 'call mum\nsort out my taxes')
		const before = await list(page).getByRole('listitem').allTextContents()
		await list(page)
			.getByRole('button', { name: /^Sort out my taxes/ })
			.click()
		await page.getByRole('form').getByText('A quick task', { exact: true }).click()
		await page.getByRole('form').getByRole('button', { name: 'Save' }).click()
		await expect(list(page)).toContainText('is a quick task now, so its steps have gone.')
		await undo(page).click()
		await expect.poll(() => list(page).getByRole('listitem').allTextContents()).toEqual(before)
		await expect(page.getByRole('form')).toHaveCount(0)
	})

	test('works offline, and is saved once there’s a connection', async ({ page, context }) => {
		await open(page, 'call mum\ntidy the desk')
		await saved(page)
		await context.setOffline(true)
		await finish(page, 'Call mum')
		await expect(page.getByText(/^Offline\./)).toBeVisible()
		await undo(page).click()
		await expect(doing(page)).toBeVisible()
		await context.setOffline(false)
		await expect(page.getByText(/^Offline\./)).toHaveCount(0, { timeout: 15_000 })
		await page.reload()
		await expect(doing(page).getByRole('heading', { name: 'Call mum' })).toBeVisible()
	})

	test('never takes another tab’s newer change with it', async ({ page, context }) => {
		await open(page, 'call mum\ntidy the desk')
		await finish(page, 'Call mum')
		const other = await anotherTab(context)
		await other.getByRole('button', { name: 'How did “Call mum” go?' }).click()
		await aMoment(other)
		await other.getByText('About right').click()
		await button(other, 'Save').click()
		await saved(other)
		await undo(page).click()
		await expect(done(page)).toContainText(
			'“Call mum” has changed on another device or tab since, so Nudge left it as it is.',
		)
		await expect(undo(page)).toHaveCount(0)
	})

	test('made offline too late says so, and keeps what the other device did', async ({
		page,
		browser,
		browserName,
	}) => {
		// What links two devices is a secure cookie, and WebKit only keeps those over https.
		test.skip(browserName === 'webkit', 'devices can’t be linked on localhost')
		await open(page, 'call mum\ntidy the desk')
		const other = await anotherDevice(page, browser)
		await aMoment(page)
		await finish(page, 'Call mum')
		await saved(page)
		await page.context().setOffline(true)
		await other.reload()
		await aMoment(other)
		await other.getByRole('button', { name: 'How did “Call mum” go?' }).click()
		await aMoment(other)
		await other.getByText('About right').click()
		await button(other, 'Save').click()
		await saved(other)
		await undo(page).click()
		await expect(doing(page)).toBeVisible()
		await page.context().setOffline(false)
		await expect(page.getByRole('main')).toContainText(
			'“Call mum” has changed on another device or tab since, so Nudge left it as it is.',
			{ timeout: 15_000 },
		)
		await expect(doing(page)).toHaveCount(0)
	})

	test('made offline too late offers a job again, with what they’d said about it', async ({
		page,
		browser,
		browserName,
	}) => {
		test.skip(browserName === 'webkit', 'devices can’t be linked on localhost')
		await open(page, 'sort the garage\ntidy the desk')
		const job = (where: Page) => list(where).getByRole('button', { name: /^Sort the garage/ })
		await job(page).click()
		await page.getByLabel('Why it matters').fill('The bikes are stuck in there')
		await page.getByRole('form').getByRole('button', { name: 'Save' }).click()
		await expect(page.getByRole('form')).toHaveCount(0)
		const other = await anotherDevice(page, browser)
		await aMoment(page)
		await page.context().setOffline(true)
		await button(page, 'Remove “Sort the garage”').click()
		await aMoment(page)
		await undo(page).click()
		await expect(job(page)).toBeVisible()

		await aMoment(other)
		await notes(other).filter({ hasText: 'Sort the garage' }).click()
		await aMoment(other)
		await button(other, 'Done').click()
		await expect(done(other)).toBeVisible()
		await saved(other)
		await page.context().setOffline(false)
		await expect(page.getByRole('main')).toContainText(
			'“Sort the garage” has changed on another device or tab since, so it’s still off your list.',
			{ timeout: 15_000 },
		)
		const box = page.getByTestId('left-out')
		const offer = '“Sort the garage” can go back on your list, with this:'
		await expect(box).toContainText(offer)
		await expect(box).toContainText('The bikes are stuck in there')
		await expect(job(page)).toHaveCount(0)
		await saved(page)
		await page.reload()
		await expect(box).toContainText(offer)
		await expect(box).toContainText('The bikes are stuck in there')

		await button(page, 'Add it again').click()
		await expect(box).toBeEmpty()
		await job(page).click()
		await expect(page.getByLabel('Why it matters')).toHaveValue('The bikes are stuck in there')
		await saved(page)
		// The step they did on the other device is still one thing done, not two.
		await page.goto('/progress')
		await expect(page.getByRole('main')).toContainText('1 thing done')
	})

	test('never reopens a step of a job the other device has finished', async ({
		page,
		browser,
		browserName,
	}) => {
		test.skip(browserName === 'webkit', 'devices can’t be linked on localhost')
		await open(page, 'sort the garage\ntidy the desk')
		const other = await anotherDevice(page, browser)
		await aMoment(page)
		await notes(page).filter({ hasText: 'Sort the garage' }).click()
		await aMoment(page)
		await button(page, 'Done').click()
		await expect(done(page)).toBeVisible()
		await saved(page)
		await page.context().setOffline(true)
		await other.reload()
		await aMoment(other)
		await list(other).getByRole('button', { name: 'All done' }).click()
		await expect(done(other)).toBeVisible()
		await saved(other)
		await undo(page).click()
		await expect(doing(page)).toBeVisible()
		await page.context().setOffline(false)
		await expect(page.getByRole('main')).toContainText(
			/“Sort the garage” was marked done on another device or tab\. So Nudge left “.+” as it is\./,
			{ timeout: 15_000 },
		)
		await expect(doing(page)).toHaveCount(0)
		await expect(page.getByText('You’re in the middle of')).toHaveCount(0)
		await expect(list(page).getByRole('listitem')).toHaveCount(1)
	})
})

test.describe('with another tab or device', () => {
	test('what’s started on one is offered calmly on the other', async ({ page, context }) => {
		await open(page, 'call mum\ntidy the desk')
		const other = await anotherTab(context)
		await start(page, 'Call mum')
		// It never takes the screen from someone who's looking at it.
		await expect(other.getByRole('main')).toContainText('You’re in the middle of “Call mum”.')
		await expect(notes(other).first()).toBeVisible()
	})

	for (const [what, press, words] of [
		['finished', 'Done', '“Call mum” was marked done on another device or tab.'],
		['put back', 'Not this time', '“Call mum” was put back on another device or tab.'],
	] as const)
		test(`what’s ${what} on one says so on the other`, async ({ page, context }) => {
			await open(page, 'call mum\ntidy the desk')
			await start(page, 'Call mum')
			const other = await anotherTab(context)
			await expect(doing(other)).toBeVisible()
			await aMoment(other)
			await button(other, press).click()
			await expect(page.getByRole('main')).toContainText(words)
			await expect(doing(page)).toHaveCount(0)
			await expect.poll(() => page.evaluate(() => document.activeElement?.id)).toBe('pick')
			await aMoment(page)
			await start(page, 'Tidy the desk')
			await expect(page.getByText(words)).toHaveCount(0)
		})

	test('news of it goes once it’s undone there and being done again', async ({ page, context }) => {
		await open(page, 'call mum\ntidy the desk')
		await start(page, 'Call mum')
		const other = await anotherTab(context)
		await aMoment(other)
		await button(page, 'Done').click()
		await aMoment(page)
		await expect(other.getByRole('main')).toContainText('was marked done on another device or tab')
		await undo(page).click()
		await expect(other.getByRole('main')).toContainText('You’re in the middle of “Call mum”.')
		await expect(other.getByRole('main')).not.toContainText('was marked done')
	})

	test('starting another one there says which', async ({ page, context }) => {
		await open(page, 'call mum\ntidy the desk')
		await start(page, 'Call mum')
		const other = await anotherTab(context)
		await other.goBack()
		await aMoment(other)
		await note(other, 'Tidy the desk').click()
		await expect(page.getByRole('main')).toContainText(
			'“Tidy the desk” was started on another device or tab, so “Call mum” is back with the rest.',
		)
		await expect(page.getByRole('main')).toContainText('You’re in the middle of “Tidy the desk”.')
	})
})

test('only they can say if that was all of it, and never as an interruption', async ({ page }) => {
	test.slow()
	await open(page, 'call mum\nsort out my taxes')
	const question = 'Is that all of “Sort out my taxes”?'
	const step = list(page).getByRole('listitem').getByRole('listitem')
	const nextStep = async () => {
		await step.getByRole('button', { name: 'Do this' }).click()
		await aMoment(page)
		await button(page, 'Done').click()
		await expect(done(page)).toBeVisible()
		await aMoment(page)
	}
	for (let steps = 1; steps <= 4; steps++) {
		await nextStep()
		await expect(button(page, question)).toHaveCount(0)
		await page.goBack()
		await aMoment(page)
	}
	// From here it's the same step again, so it may well be finished.
	await nextStep()
	await button(page, question).click()
	await expect(page.getByRole('heading', { name: 'Is that all of it?' })).toBeFocused()
	await aMoment(page)
	await button(page, 'Not sure yet').click()
	await expect(notes(page).first()).toBeVisible()
	await aMoment(page)
	await nextStep()
	await button(page, question).click()
	await aMoment(page)
	await button(page, 'Yes, that’s all of it').click()
	await expect(done(page)).toContainText('All of “Sort out my taxes”. The whole thing.')
	await aMoment(page)
	await undo(page).click()
	await expect(list(page)).toContainText('Sort out my taxes')
	await expect(step).toHaveCount(1)
})

/** Text at 200%, as set in the browser. */
async function doubleText(page: Page) {
	const browser = await page.context().newCDPSession(page)
	await browser.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
}

for (const [name, width, height, isBigText] of [
	['the smallest phone', 320, 480, false],
	['a phone with text at 200%', 390, 780, true],
	['a computer', 1366, 768, false],
] as const)
	for (const colorScheme of ['light', 'dark'] as const)
		test(`every screen fits and is accessible on ${name} in ${colorScheme}`, async ({
			page,
			browserName,
		}) => {
			test.skip(isBigText && browserName !== 'chromium', 'Only Chromium can set the text size')
			await page.setViewportSize({ width, height })
			await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
			if (isBigText) await doubleText(page)
			const check = async () => {
				const scrollWidth = await page.evaluate(() => document.documentElement.scrollWidth)
				expect(scrollWidth).toBeLessThanOrEqual(width)
				const { violations } = await new AxeBuilder({ page }).analyze()
				expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([])
			}
			await open(
				page,
				'ring the garage about the extraordinarily squeaky brakes on 0113 496 0123\ntext Jo\nsort out my taxes\ntidy the desk\nwater the plants',
			)
			for (let place = 0; place < (await notes(page).count()); place++) {
				await notes(page).nth(place).click()
				await aMoment(page)
				await check()
				if (place === 0 && !isBigText)
					await expect(button(page, 'Done')).toBeInViewport({ ratio: 1 })
				await page.goBack()
				await aMoment(page)
			}
			await notes(page).first().click()
			await aMoment(page)
			await button(page, 'Done').click()
			await aMoment(page)
			await check()
			await button(page, 'That’ll do for now').click()
			await aMoment(page)
			await check()
		})

for (const [width, height] of [
	[320, 568],
	[390, 780],
	[768, 1024],
	[1366, 768],
] as const)
	test(`offline at ${width}x${height}, every way on is still on the screen`, async ({
		page,
		context,
	}) => {
		await page.setViewportSize({ width, height })
		await open(page, 'call mum\ntext Jo\ntidy the desk')
		const left = (name: string | RegExp) =>
			page
				.getByText(name)
				.last()
				.evaluate((each) => {
					const words = document.createRange()
					words.selectNodeContents(each)
					return Math.round(words.getBoundingClientRect().left)
				})
		await saved(page)
		await context.setOffline(true)
		await start(page, 'Call mum')
		await expect(page.getByText(/^Offline\./)).toBeVisible()
		await expect(button(page, 'Not this time')).toBeInViewport({ ratio: 1 })
		await expect(button(page, 'It failed')).toBeInViewport({ ratio: 1 })
		expect(await left(/^Offline\./)).toBe(await left('Doing now'))
		await button(page, 'Done').click()
		await aMoment(page)
		await expect(button(page, 'That’ll do for now')).toBeInViewport({ ratio: 1 })
		// A link lines up with the words above it, for all the room around it to tap.
		expect(await left('Undo')).toBe(await left(/^Offline\./))
		expect((await undo(page).boundingBox())?.height).toBeGreaterThan(47)
	})

test('there’s room between “Saved” and the top of every screen', async ({ page }) => {
	for (const [width, height] of [
		[320, 568],
		[390, 780],
		[1366, 768],
	] as const) {
		await page.setViewportSize({ width, height })
		await page.goto('/')
		const room = async () => {
			const [note, top] = await page.evaluate(() => {
				const first = document.querySelector('[data-testid="agreed"] p, main h1')
				return [
					document.querySelector('header [role=status]')?.getBoundingClientRect().bottom ?? 0,
					first?.getBoundingClientRect().top ?? 0,
				]
			})
			return Math.round(Number(top) - Number(note))
		}
		if (width === 320) {
			await add(page, 'call mum\ntext Jo\ntidy the desk\nbuy milk\nwater the plants')
			await aMoment(page)
		}
		await expect(notes(page).first()).toBeVisible()
		expect(await room()).toBeGreaterThanOrEqual(12)
		if (width === 390)
			await expect(notes(page).nth(2).locator('[data-grows]')).toBeInViewport({ ratio: 1 })
		await notes(page).first().click()
		await aMoment(page)
		expect(await room()).toBeGreaterThanOrEqual(12)
		await button(page, 'Done').click()
		await aMoment(page)
		expect(await room()).toBeGreaterThanOrEqual(12)
		await button(page, 'That’ll do for now').click()
		await aMoment(page)
		expect(await room()).toBeGreaterThanOrEqual(12)
		await button(page, 'Back to my notes').click()
		await aMoment(page)
		await page.goto('/progress')
		await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible()
		expect(await room()).toBeGreaterThanOrEqual(12)
	}
})

test('the keyboard is enough for all of it', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' })
	await open(page, 'call mum\ntidy the desk')
	await note(page, 'Call mum').press('Enter')
	await expect(doing(page).getByRole('heading')).toBeFocused()
	await page.keyboard.press('Tab')
	await expect(button(page, 'Done')).toBeFocused()
	await page.keyboard.press('Enter')
	await expect(done(page).getByRole('heading')).toBeFocused()
	await page.keyboard.press('Tab')
	await expect(undo(page)).toBeFocused()
	await page.keyboard.press('Enter')
	await expect(doing(page).getByRole('heading')).toBeFocused()
	expect(await page.evaluate(() => document.querySelectorAll('[data-leaving]').length)).toBe(0)
})
