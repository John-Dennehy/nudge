import AxeBuilder from '@axe-core/playwright'
import { type BrowserContext, expect, type Page, test } from '@playwright/test'
import { add, box, done, leaveChecking, openBox, tipOut } from './tipOut'

/** Typing whatever's in your head, then checking what Nudge understood, one thing at a time. */

const MANY = 'call mum\nbathroom\nbuy milk\npost the letter\nwater the plants'
const list = (page: Page) => page.getByRole('region', { name: /^Everything/ })
const yes = (page: Page) => page.getByRole('button', { name: /^Yes/ })
const question = (page: Page) => page.getByRole('heading', { level: 1 })
const named = (page: Page, name: string) => page.getByRole('heading', { level: 2, name })
const fancy = (page: Page) => page.getByRole('heading', { name: /^Fancy/ })
const saved = (page: Page) => expect(page.getByText('Saved', { exact: true })).toBeAttached()
/** Taps wait for a moment after each screen shows. Typing is stored after a pause. */
const aMoment = (page: Page) => page.waitForTimeout(700)
const stored = (page: Page) => page.evaluate(() => JSON.stringify({ ...localStorage }))
const halfTyped = (page: Page) =>
	page.evaluate(() => Object.keys(localStorage).filter((key) => key.startsWith('nudge_half_typed')))

test.describe('typing', () => {
	for (const isPressedEarly of [false, true])
		test(`the box is there before Nudge has loaded, and keeps what’s typed${isPressedEarly ? ', even with “I’m done” pressed' : ''}`, async ({
			browser,
			page,
		}) => {
			const noScript = await browser.newContext({ javaScriptEnabled: false })
			const plain = await noScript.newPage()
			await plain.goto('/')
			await expect(box(plain)).toBeVisible()
			await expect(done(plain)).toBeVisible()
			await noScript.close()

			let go = () => {}
			const held = new Promise<void>((resolve) => {
				go = resolve
			})
			await page.route(/\.js(\?|$)/, async (route) => {
				await held
				await route.continue()
			})
			await page.goto('/', { waitUntil: 'commit' })
			await box(page).fill('call mum')
			// Pressed too soon, it's done as soon as it can be.
			if (isPressedEarly) await done(page).click()
			go()
			if (!isPressedEarly) {
				await saved(page)
				await expect(box(page)).toHaveValue('call mum')
				await done(page).click()
			}
			await expect(named(page, 'Call mum')).toBeVisible()
		})

	test('nothing on the screen changes however long the pause', async ({ page }) => {
		await page.clock.install()
		await page.goto('/')
		await saved(page)
		await box(page).fill('call mum by friday\nI want to die')
		const main = page.getByRole('main')
		const before = await main.innerHTML()
		await page.clock.runFor(20 * 60_000)
		expect(await main.innerHTML()).toBe(before)
	})

	test('“I’m done” with nothing there says so kindly', async ({ page }) => {
		await page.goto('/')
		await done(page).click()
		await expect(page.getByText('Nothing there yet. No rush.')).toBeVisible()
		await box(page).fill('c')
		await expect(page.getByText('Nothing there yet. No rush.')).toHaveCount(0)
	})

	test('a half-typed thought lasts through other pages, a reload and closing', async ({
		context,
	}) => {
		const page = await context.newPage()
		await page.goto('/')
		await add(page, 'buy milk')
		await openBox(page)
		await box(page).fill('ring the den')
		await page.getByRole('link', { name: 'Progress', exact: true }).click()
		await page.getByRole('link', { name: 'Today' }).click()
		await expect(box(page)).toHaveValue('ring the den')
		await page.reload()
		await expect(box(page)).toHaveValue('ring the den')
		await aMoment(page)
		await page.close()

		const again = await context.newPage()
		await again.goto('/')
		await expect(box(again)).toHaveValue('ring the den')
		// Going back to the notes keeps it too.
		await again.getByRole('button', { name: 'Back' }).click()
		await again.getByRole('button', { name: 'Carry on typing' }).click()
		await expect(box(again)).toHaveValue('ring the den')
		await done(again).click()
		await leaveChecking(again).click()
		await again.reload()
		await expect(again.getByRole('button', { name: 'Add something' })).toBeVisible()
		expect(await halfTyped(again)).toEqual([])
	})

	test('two tabs keep their own half-typed thoughts', async ({ context }) => {
		const [one, two] = [await context.newPage(), await context.newPage()]
		for (const page of [one, two]) await page.goto('/')
		await box(one).fill('ring Jo')
		await box(two).fill('buy milk')
		await aMoment(two)
		for (const page of [one, two]) await page.reload()
		await expect(box(one)).toHaveValue('ring Jo')
		await expect(box(two)).toHaveValue('buy milk')
	})

	test('a tab that’s slow to reload keeps its words to itself', async ({ context }) => {
		const [one, two] = [await context.newPage(), await context.newPage()]
		await two.goto('/')
		await box(two).fill('buy milk')
		await aMoment(two)
		// This one is still loading when the other starts to reload, and is ready long before it.
		let goOne = () => {}
		let goTwo = () => {}
		const heldOne = new Promise<void>((resolve) => {
			goOne = resolve
		})
		const heldTwo = new Promise<void>((resolve) => {
			goTwo = resolve
		})
		const hold = (page: Page, held: Promise<void>) =>
			page.route(/\.js(\?|$)/, async (route) => {
				await held
				await route.continue()
			})
		await hold(one, heldOne)
		await hold(two, heldTwo)
		await one.goto('/', { waitUntil: 'commit' })
		await two.reload({ waitUntil: 'commit' })
		goOne()
		await saved(one)
		await one.waitForTimeout(2000)
		await expect(box(one)).toHaveValue('')
		goTwo()
		await expect(box(two)).toHaveValue('buy milk')
	})

	test('words that aren’t for a list are never stored while they’re half typed', async ({
		page,
	}) => {
		await page.goto('/')
		await box(page).fill('buy milk\nI want to die')
		await aMoment(page)
		expect(await stored(page)).toContain('buy milk')
		expect(await stored(page)).not.toContain('want to die')
		await page.reload()
		await expect(box(page)).toHaveValue('buy milk')
	})

	test('a list arriving from another tab doesn’t take the box away', async ({ context }) => {
		const [one, two] = [await context.newPage(), await context.newPage()]
		for (const page of [one, two]) await page.goto('/')
		await box(one).fill('ring Jo')
		await add(two, 'buy milk')
		await saved(two)
		await expect(one.getByRole('button', { name: 'Back' })).toBeVisible()
		await expect(box(one)).toHaveValue('ring Jo')
		await expect(box(one)).toBeFocused()
	})
})

test.describe('checking', () => {
	test('a yes makes the guesses theirs, and the last one leads to the notes', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'call mum\nbathroom')
		// The least certain first, and it says so.
		await expect(question(page)).toHaveText('Is that right?')
		await expect(question(page)).toBeFocused()
		await expect(named(page, 'Bathroom')).toBeVisible()
		await expect(page.getByText('Not sure: maybe a bigger job, in small steps?')).toBeVisible()
		await expect(page.getByText('1 of 2')).toBeVisible()
		await yes(page).click()
		await expect(named(page, 'Call mum')).toBeVisible()
		await expect(page.getByText(/^By: maybe to/)).toBeVisible()
		await yes(page).click()
		await expect(fancy(page)).toBeFocused()
		await expect(list(page)).not.toContainText('maybe today')
		await expect(list(page).getByRole('button', { name: /^Call mum/ })).toBeVisible()
		await expect(page.getByRole('button', { name: /^Check the guesses/ })).toHaveCount(0)
	})

	test('many things at once: doubtful ones alone, then one yes for the rest', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, MANY)
		await expect(named(page, 'Bathroom')).toBeVisible()
		await yes(page).click()
		await expect(question(page)).toHaveText('And these. All right?')
		await expect(page.getByRole('button', { name: /^Change / })).toHaveCount(4)
		// One that isn't right can be changed from here.
		await page.getByRole('button', { name: /^Change Post the letter/ }).click()
		await page.getByLabel('What it is').fill('Post the parcel')
		await page.getByRole('button', { name: 'That’s better' }).click()
		await expect(page.getByRole('button', { name: /^Change / })).toHaveCount(3)
		await page.getByRole('button', { name: 'Yes, all of them' }).click()
		await expect(fancy(page)).toBeVisible()
		await expect(list(page)).toContainText('Post the parcel')
		await expect(list(page)).not.toContainText('Post the letter')
	})

	test('leaving the rest for later keeps it all, and isn’t brought up again', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, MANY)
		await yes(page).click()
		await leaveChecking(page).click()
		await expect(fancy(page)).toBeVisible()
		await expect(list(page)).toContainText('Water the plants')
		await page.reload()
		await expect(fancy(page)).toBeVisible()
		// It's there if they want it.
		await page.getByRole('button', { name: 'Check the guesses, one at a time' }).click()
		await expect(page.getByRole('button', { name: /^Change / })).toHaveCount(4)
	})

	test('a reload in the middle carries on from there, with what’s typed', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'call mum\nbathroom')
		await yes(page).click()
		await expect(named(page, 'Call mum')).toBeVisible()
		await page.getByRole('button', { name: 'Not quite' }).click()
		await page.getByLabel('Why it matters').fill('It’s her birthday')
		await aMoment(page)
		await page.reload()
		await expect(page.getByLabel('Why it matters')).toHaveValue('It’s her birthday')
		await page.getByRole('button', { name: 'That’s better' }).click()
		await expect(fancy(page)).toBeVisible()
		await list(page)
			.getByRole('button', { name: /^Call mum/ })
			.click()
		await expect(page.getByLabel('Why it matters')).toHaveValue('It’s her birthday')
	})

	test('another kind of thing has new guesses, so it’s asked about again', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'bathroom')
		await page.getByRole('button', { name: 'Not quite' }).click()
		await page.getByText('A quick task', { exact: true }).click()
		await page.getByRole('button', { name: 'That’s better' }).click()
		await expect(question(page)).toHaveText('Is that right?')
		await expect(page.getByRole('paragraph').filter({ hasText: /^A quick task$/ })).toBeVisible()
		await yes(page).click()
		await expect(fancy(page)).toBeVisible()
	})

	test('a double tap answers one thing, and never starts a note', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'call mum\nbathroom')
		await aMoment(page)
		await yes(page).dblclick()
		await aMoment(page)
		await expect(named(page, 'Call mum')).toBeVisible()
		await yes(page).dblclick()
		await aMoment(page)
		await expect(fancy(page)).toBeVisible()
		await expect(page.getByTestId('agreed')).toHaveCount(0)
	})

	test('it works offline, and saves once the connection is back', async ({ page, context }) => {
		await page.goto('/')
		await saved(page)
		await context.setOffline(true)
		await tipOut(page, 'call mum')
		await expect(named(page, 'Call mum')).toBeVisible()
		// Said underneath, so that nothing being checked moves.
		const [trouble, last] = [page.getByText(/^Offline/), leaveChecking(page)]
		await expect(trouble).toBeVisible()
		expect((await trouble.boundingBox())?.y).toBeGreaterThan((await last.boundingBox())?.y ?? 0)
		await yes(page).click()
		await expect(fancy(page)).toBeVisible()
		await context.setOffline(false)
		await expect(trouble).toHaveCount(0, { timeout: 15_000 })
		await saved(page)
	})

	test('with a very long list, the way out comes before all of it', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, Array.from({ length: 30 }, (_, i) => `call person ${i + 1}`).join('\n'))
		await expect(page.getByRole('button', { name: /^Change / })).toHaveCount(30)
		await expect(leaveChecking(page)).toBeInViewport()
		await leaveChecking(page).click()
		await expect(page.getByRole('heading', { name: 'Everything (30)' })).toBeVisible()
	})

	const twoTabs = async (context: BrowserContext) => {
		const here = await context.newPage()
		await here.goto('/')
		await tipOut(here, 'call mum\nbathroom')
		await expect(named(here, 'Bathroom')).toBeVisible()
		await saved(here)
		const other = await context.newPage()
		await other.goto('/')
		return { here, other }
	}

	test('something taken off in another tab says so, rather than just going', async ({
		context,
	}) => {
		const { here, other } = await twoTabs(context)
		await other.getByRole('button', { name: 'Remove “Bathroom”' }).click()
		await expect(named(here, 'Call mum')).toBeVisible()
		await expect(here.getByText('“Bathroom” came off your list')).toBeVisible()
	})

	test('words typed about it stay when it’s taken off in another tab', async ({ context }) => {
		const { here, other } = await twoTabs(context)
		await here.getByRole('button', { name: 'Not quite' }).click()
		await here.getByLabel('Why it matters').fill('Gran is coming')
		await other.getByRole('button', { name: 'Remove “Bathroom”' }).click()
		await expect(here.getByText('What you typed is still here.')).toBeVisible()
		await expect(here.getByLabel('Why it matters')).toHaveValue('Gran is coming')
		await here.getByRole('button', { name: 'Add it again' }).click()
		await expect(list(other)).toContainText('Bathroom')
	})

	test('a change from another tab shows here before the yes', async ({ context }) => {
		const { here, other } = await twoTabs(context)
		await list(other)
			.getByRole('button', { name: /^Bathroom/ })
			.click()
		await other.getByLabel('What it is').fill('Clean the bath')
		await other.getByRole('button', { name: 'Save' }).click()
		await expect(named(here, 'Clean the bath')).toBeVisible()
	})

	test('a worrying word in the form brings up help, and saves none of it', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'call mum')
		await page.getByRole('button', { name: 'Not quite' }).click()
		await page.getByLabel('Why it matters').fill('he hit me again last night')
		await page.getByRole('button', { name: 'That’s better' }).click()
		await expect(page.getByRole('link', { name: 'Call 0808 2000 247' })).toBeVisible()
		await aMoment(page)
		expect(await stored(page)).not.toContain('hit me')
		await page.getByRole('button', { name: 'Close this' }).click()
		await expect(page.getByLabel('Why it matters')).toHaveValue('he hit me again last night')
	})

	test('it all works by keyboard alone', async ({ page }) => {
		await page.goto('/')
		await box(page).focus()
		await page.keyboard.type('call mum')
		await page.keyboard.press('Control+Enter')
		await expect(question(page)).toBeFocused()
		const press = async (name: string) => {
			const button = page.getByRole('button', { name })
			for (let i = 0; i < 30; i++) {
				if (await button.evaluate((el) => el === document.activeElement)) break
				await page.keyboard.press('Tab')
			}
			await page.keyboard.press('Enter')
		}
		await press('Not quite')
		await expect(question(page)).toHaveText('What should it be?')
		await press('Leave it as it was')
		await press('Yes')
		await expect(fancy(page)).toBeFocused()
	})
})

for (const [name, width, height, isBigText] of [
	['the smallest phone', 320, 480, false],
	['a phone with text at 200%', 390, 780, true],
	['a computer', 1366, 768, false],
] as const)
	for (const colorScheme of ['light', 'dark'] as const)
		test(`each screen fits and is accessible on ${name} in ${colorScheme}`, async ({ page }) => {
			await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
			await page.setViewportSize({ width, height })
			if (isBigText)
				await page.addInitScript(() =>
					document.addEventListener('DOMContentLoaded', () => {
						document.documentElement.style.fontSize = '200%'
					}),
				)
			const isFine = async () => {
				const over = await page.evaluate(
					() => document.documentElement.scrollWidth - document.documentElement.clientWidth,
				)
				expect(over).toBeLessThanOrEqual(0)
				const { violations } = await new AxeBuilder({ page }).analyze()
				expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([])
			}
			await page.goto('/')
			await saved(page)
			await isFine()
			await tipOut(page, `${MANY}\nlearn some spanish`)
			await page.locator('summary').click()
			await isFine()
			await page.getByRole('button', { name: 'Not quite' }).click()
			await isFine()
			await page.getByRole('button', { name: 'Leave it as it was' }).click()
			await yes(page).click()
			await yes(page).click()
			await expect(question(page)).toHaveText('And these. All right?')
			await isFine()
		})
