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
/** Taps wait for a moment after each screen shows. */
const aMoment = (page: Page) => page.waitForTimeout(700)
/** As when someone looks at another app or tab. */
const hide = (page: Page) =>
	page.evaluate(() => {
		Object.defineProperty(document, 'visibilityState', { value: 'hidden', configurable: true })
		document.dispatchEvent(new Event('visibilitychange'))
		Object.defineProperty(document, 'visibilityState', { value: 'visible', configurable: true })
	})
const stored = (page: Page) => page.evaluate(() => JSON.stringify({ ...localStorage }))
/** As when someone closes it. Playwright's own way doesn't tell the page. */
const closeTab = async (page: Page) => {
	await page.goto('about:blank')
	await page.close()
}
const notQuite = (page: Page) => page.getByRole('button', { name: 'Not quite' })
const thatsBetter = (page: Page) => page.getByRole('button', { name: 'That’s better' })
/** Opens the form, with everything in it. */
const openAll = async (page: Page) => {
	await notQuite(page).click()
	await page.getByRole('button', { name: 'Change something else' }).click()
}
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
		await closeTab(page)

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
		await hide(page)
		expect(await stored(page)).toContain('buy milk')
		expect(await stored(page)).not.toContain('want to')
		await page.reload()
		await expect(box(page)).toHaveValue('buy milk')
	})

	test('nothing half typed is stored while they type, only once they look away', async ({
		page,
	}) => {
		await page.goto('/')
		await box(page).fill('ring the den')
		await page.waitForTimeout(1500)
		expect(await stored(page)).not.toContain('ring the den')
		await hide(page)
		expect(await stored(page)).toContain('ring the den')
	})

	test('none of it is stored by the time the panel says so', async ({ page }) => {
		await page.goto('/')
		await box(page).fill('he hit the shed')
		await hide(page)
		expect(await stored(page)).toContain('he hit')
		await box(page).fill('he hit me again last night')
		await done(page).click()
		await expect(page.getByText('hasn’t been saved or sent anywhere')).toBeVisible()
		expect(await stored(page)).not.toContain('he hit')
	})

	test('nor for words in an open form', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'call mum')
		await openAll(page)
		const why = page.getByLabel('Why it matters')
		await why.fill('he hit the shed')
		await hide(page)
		expect(await stored(page)).toContain('he hit')
		await why.fill('he hit me again last night')
		await thatsBetter(page).click()
		await expect(page.getByText('hasn’t been saved or sent anywhere')).toBeVisible()
		expect(await stored(page)).not.toContain('he hit')
	})

	test('any length goes in, in pieces', async ({ page }) => {
		test.slow()
		await page.goto('/')
		const lines = Array.from({ length: 300 }, (_, i) => `call person number ${i + 1}`)
		await box(page).fill(lines.join('\n'))
		await done(page).click()
		await leaveChecking(page).click()
		await expect(page.getByRole('heading', { name: 'Everything (300)' })).toBeVisible()
		await expect(list(page)).toContainText('Call person number 300')
		await saved(page)
	})

	test('a thought too long to keep stays in the box, and it says so', async ({ page }) => {
		await page.goto('/')
		const long = `write ${'x'.repeat(4500)}`
		await box(page).fill(`buy milk\n${long}`)
		await done(page).click()
		await expect(page.getByText('That’s too long for one thing')).toBeVisible()
		await expect(box(page)).toHaveValue(long)
		await page.getByRole('button', { name: 'Back' }).click()
		await expect(list(page)).toContainText('Buy milk')
	})

	test.describe('when Nudge doesn’t load', () => {
		const SAFE = 'What you’ve typed is still in the box.'

		test('it says so, and keeps what’s typed', async ({ page }) => {
			let loads = 0
			page.on('load', () => loads++)
			await page.route(/\.js(\?|$)/, async (route) => {
				await new Promise((resolve) => setTimeout(resolve, 1000))
				await route.abort()
			})
			await page.goto('/', { waitUntil: 'commit' })
			await box(page).fill('call mum')
			await done(page).click()
			await expect(page.getByText(`Part of Nudge didn’t load. ${SAFE}`)).toBeVisible()
			await page.waitForTimeout(1000)
			await expect(box(page)).toHaveValue('call mum')
			expect(loads).toBeLessThanOrEqual(1)
		})

		test('it says when it’s slow, and carries on once it’s there', async ({ page }) => {
			await page.clock.install()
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
			await done(page).click()
			await page.clock.runFor(14_000)
			await expect(page.getByText(SAFE)).toHaveCount(2)
			await expect(page.getByText(SAFE).first()).toBeHidden()
			await page.clock.runFor(2000)
			await expect(page.getByText(`Nudge is taking a while to load. ${SAFE}`)).toBeVisible()
			go()
			await expect(named(page, 'Call mum')).toBeVisible({ timeout: 15_000 })
		})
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
	test('each has a card, with what’s in doubt said once, and the last leads to the notes', async ({
		page,
	}) => {
		await page.goto('/')
		await tipOut(page, 'call mum\nbathroom')
		// The least certain first, and it says so.
		await expect(question(page)).toHaveText('Not sure about this one.')
		await expect(question(page)).toBeFocused()
		await expect(named(page, 'Bathroom')).toBeVisible()
		await expect(page.getByText(/^Start: maybe .*\?$/)).toBeVisible()
		await expect(page.getByText('Nearly there')).toHaveCount(0)
		await yes(page).click()
		await expect(question(page)).toHaveText('Is that right?')
		await expect(named(page, 'Call mum')).toBeVisible()
		await expect(page.getByText('Nearly there')).toBeVisible()
		await expect(page.getByText(/^By: maybe to/)).toBeVisible()
		await expect(page.getByText(/^Done when/)).toHaveCount(0)
		await page.getByRole('button', { name: 'More about this' }).click()
		await expect(page.getByText('Done when: the call is made')).toBeVisible()
		await yes(page).click()
		await expect(fancy(page)).toBeFocused()
		await expect(list(page).getByRole('button', { name: /^Call mum/ })).toBeVisible()
		await expect(page.getByRole('button', { name: /^Check the guesses/ })).toHaveCount(0)
	})

	test('a yes, to one or to many, never makes anything due', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, MANY)
		await yes(page).click()
		await page.getByRole('button', { name: 'Yes, all of them' }).click()
		await expect(fancy(page)).toBeVisible()
		await expect(page.getByRole('main')).not.toContainText(/due (?:today|tomorrow)/)
		for (const row of await list(page)
			.getByRole('button', { name: /(?:today|tomorrow)$/ })
			.all())
			await expect(row).toContainText('maybe')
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
		await page.getByLabel('What is it?').fill('Post the parcel')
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
		await openAll(page)
		await page.getByLabel('Why it matters').fill('It’s her birthday')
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
		await openAll(page)
		await page.getByRole('form').getByText('A quick task', { exact: true }).click()
		await thatsBetter(page).click()
		await expect(named(page, 'Bathroom')).toBeVisible()
		await page.getByRole('button', { name: 'More about this' }).click()
		await expect(page.getByText('What kind of thing: a quick task')).toBeVisible()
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

	test('with a very long list, both ways on are always in reach', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, Array.from({ length: 30 }, (_, i) => `call person ${i + 1}`).join('\n'))
		await expect(page.getByRole('button', { name: /^Change / })).toHaveCount(30)
		// Names and minutes, and nothing else.
		await expect(page.getByRole('button', { name: /^Change / }).first()).toHaveText(
			/^Change Call person 1\s*5 minutes$/,
		)
		for (const top of [0, 500, 10_000]) {
			await page.evaluate((top) => window.scrollTo(0, top), top)
			await expect(yes(page)).toBeInViewport({ ratio: 1 })
			await expect(leaveChecking(page)).toBeInViewport({ ratio: 1 })
		}
		await leaveChecking(page).click()
		await expect(page.getByRole('heading', { name: 'Everything (30)' })).toBeVisible()
	})

	test('“Not quite” has what it is and how long, and the rest is behind one link', async ({
		page,
	}) => {
		await page.goto('/')
		await tipOut(page, 'call mum')
		await expect(page.getByRole('button', { name: 'Leave it for later' })).toBeVisible()
		await notQuite(page).click()
		await expect(page.getByRole('textbox')).toHaveCount(1)
		await expect(page.getByRole('radio', { name: '5 min', exact: true })).toBeChecked()
		await page.getByRole('form').getByText('15 min', { exact: true }).click()
		await page.getByLabel('What is it?').fill('Call gran')
		await thatsBetter(page).click()
		await expect(list(page).getByRole('button', { name: /^Call gran · 15 min/ })).toBeVisible()
	})

	test('a first step they type goes with it when they pick another kind', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'call the plumber')
		await openAll(page)
		await page.getByLabel('First thing to do').fill('Find his card')
		await page.getByRole('form').getByText('A bigger job, in small steps').click()
		await expect(page.getByLabel('First small step')).toHaveValue('Find his card')
		await thatsBetter(page).click()
		await expect(page.getByText('Start: find his card')).toBeVisible()
		// And back again, this time typed as the step.
		await openAll(page)
		await page.getByLabel('First small step').fill('Look for his card')
		await page.getByRole('form').getByText('A quick task', { exact: true }).click()
		await thatsBetter(page).click()
		await expect(page.getByText('Start: look for his card')).toBeVisible()
		await yes(page).click()
		await expect(page.getByRole('form')).toHaveCount(0)
	})

	test('“Forget this one” can be undone', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'call mum\nbathroom')
		for (const [name, next] of [
			['Bathroom', named(page, 'Call mum')],
			['Call mum', page.getByRole('button', { name: 'Undo' })],
		] as const) {
			await expect(named(page, name)).toBeVisible()
			await aMoment(page)
			await notQuite(page).click()
			await aMoment(page)
			await page.getByRole('button', { name: 'Forget this one' }).click()
			await expect(next).toBeVisible()
			await page.getByRole('button', { name: 'Undo' }).click()
			await expect(named(page, name)).toBeVisible()
			await expect(page.getByRole('button', { name: 'Undo' })).toHaveCount(0)
			await yes(page).click()
		}
		await expect(list(page).getByRole('button', { name: /^(?:Bathroom|Call mum)/ })).toHaveCount(2)
	})

	for (const [slip, slipOn] of [
		[
			'“Forget this one”',
			async (page: Page) => page.getByRole('button', { name: 'Forget this one' }).click(),
		],
		[
			'making it a quick task',
			async (page: Page) => {
				await page.getByRole('button', { name: 'Change something else' }).click()
				await page.getByRole('form').getByText('A quick task', { exact: true }).click()
				await thatsBetter(page).click()
			},
		],
	] as const)
		for (const isMoreAfter of [true, false])
			test(`after “Undo” of ${slip}${isMoreAfter ? '' : ' on the last one'}, every press of Back does something`, async ({
				page,
			}) => {
				await page.goto('/progress')
				await page.getByRole('link', { name: 'Today' }).click()
				await tipOut(page, isMoreAfter ? 'bathroom\nkitchen\ngarage' : 'bathroom\nkitchen')
				await expect(named(page, 'Bathroom')).toBeVisible()
				await aMoment(page)
				await yes(page).click()
				await expect(named(page, 'Kitchen')).toBeVisible()
				await aMoment(page)
				await notQuite(page).click()
				await aMoment(page)
				await slipOn(page)
				await aMoment(page)
				await page.getByRole('button', { name: 'Undo' }).click()
				await expect(named(page, 'Kitchen')).toBeVisible()
				await aMoment(page)
				await page.goBack()
				// Only forgetting the last one leads home. Another kind has new guesses to check first.
				if (isMoreAfter || slip === 'making it a quick task') {
					await expect(named(page, 'Bathroom')).toBeVisible()
					await page.goBack()
				}
				await expect(fancy(page)).toBeVisible()
				await page.goBack()
				await expect(page).toHaveURL(/progress/)
			})

	test('“Change something else” takes the keyboard on to what it opened', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'call mum')
		await notQuite(page).click()
		await page.getByRole('button', { name: 'Change something else' }).press('Enter')
		await expect(page.getByRole('group', { name: 'Everything else' })).toBeFocused()
		await page.keyboard.press('Tab')
		await expect(
			page.getByRole('group', { name: 'Everything else' }).locator(':focus'),
		).toHaveCount(1)
	})

	test('a goal that’s clear is checked with the rest', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'get fit\nlearn some spanish\nbuy milk\ncall mum')
		await expect(question(page)).toHaveText('Are these right?')
		for (const name of ['Get fit', 'Learn some spanish', 'Buy milk'])
			await expect(page.getByRole('button', { name: `Change ${name}` })).toBeVisible()
	})

	test('a new name gets new guesses, and keeps what they chose', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'kitchen')
		await expect(page.getByText(/jot down what needs doing/)).toBeVisible()
		await notQuite(page).click()
		await expect(page.getByRole('radio', { checked: true })).toHaveCount(1)
		await page.getByLabel('What is it?').fill('Ring the electrician')
		// What was guessed from the old name isn't shown as something they'd picked.
		await expect(page.getByText('Nudge will guess the rest again')).toBeVisible()
		await expect(page.getByRole('radio', { checked: true })).toHaveCount(0)
		await thatsBetter(page).click()
		await expect(named(page, 'Ring the electrician')).toBeVisible()
		await expect(
			page.getByText(/“Ring the electrician” is one quick thing, so the old/),
		).toBeVisible()
		await expect(page.getByText(/“Kitchen” is a quick task/)).toHaveCount(0)
		await expect(page.getByText(/jot down what needs doing/)).toHaveCount(0)
		await page.getByRole('button', { name: 'More about this' }).click()
		await expect(page.getByText('Done when: the call is made')).toBeVisible()
	})

	test('Back goes from the form to the card, to the one before, then home', async ({ page }) => {
		await page.goto('/progress')
		await page.getByRole('link', { name: 'Today' }).click()
		await tipOut(page, 'call mum\nbathroom')
		await expect(named(page, 'Bathroom')).toBeVisible()
		await yes(page).click()
		await openAll(page)
		await page.getByLabel('Why it matters').fill('It’s her birthday')
		await page.goBack()
		await expect(named(page, 'Call mum')).toBeVisible()
		// What's typed is still there.
		await notQuite(page).click()
		await expect(page.getByLabel('Why it matters')).toHaveValue('It’s her birthday')
		await page.goBack()
		await page.goBack()
		await expect(named(page, 'Bathroom')).toBeVisible()
		await yes(page).click()
		await expect(named(page, 'Call mum')).toBeVisible()
		await page.goBack()
		await expect(named(page, 'Bathroom')).toBeVisible()
		await page.goBack()
		await expect(fancy(page)).toBeVisible()
		await expect(list(page)).toContainText('Bathroom')
		await expect(list(page).getByLabel('Why it matters')).toHaveValue('It’s her birthday')
		await page.goBack()
		await expect(page).toHaveURL(/progress/)
	})

	const DEVICE = /on another device or tab/

	test('what’s typed is on the card after going back, and a yes saves it', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'bathroom\nget fit')
		await expect(named(page, 'Bathroom')).toBeVisible()
		await openAll(page)
		await page.getByLabel('What is it?').fill('Paint the bathroom, colour 0417')
		await page.getByRole('form').getByText('A quick task', { exact: true }).click()
		await page.goBack()
		await expect(named(page, 'Paint the bathroom, colour 0417')).toBeVisible()
		await expect(page.getByText(/^How often|^Look again/)).toHaveCount(0)
		const start = await page.getByText(/^Start: /).count()
		await yes(page).click()
		await expect(named(page, 'Get fit')).toBeVisible()
		await expect(page.getByText(DEVICE)).toHaveCount(0)
		await leaveChecking(page).click()
		await expect(list(page)).toContainText('Paint the bathroom, colour 0417')
		await expect(list(page).getByRole('form')).toHaveCount(0)
		expect(start).toBeLessThanOrEqual(1)
		// And Back from home still leads nowhere odd.
		await expect(fancy(page)).toBeVisible()
	})

	test('a yes to what’s typed on the very last card leads home', async ({ page }) => {
		await page.goto('/progress')
		await page.getByRole('link', { name: 'Today' }).click()
		await tipOut(page, 'bathroom')
		await openAll(page)
		await page.getByRole('form').getByText('A quick task', { exact: true }).click()
		await page.getByRole('button', { name: 'Back', exact: true }).click()
		await expect(named(page, 'Bathroom')).toBeVisible()
		await yes(page).click()
		await expect(fancy(page)).toBeVisible()
		await expect(page).toHaveURL(/\/$/)
		await expect(page.getByRole('button', { name: /^Check the guesses/ })).toHaveCount(0)
		await aMoment(page)
		await page.goBack()
		await expect(page).toHaveURL(/progress/)
	})

	test('a yes to something that can’t be saved opens the form, and says why', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'call mum')
		await openAll(page)
		await page.getByLabel('What is it?').fill('Call gran')
		await page.getByLabel('Done by').fill('2020-01-01')
		await page.goBack()
		await expect(named(page, 'Call gran')).toBeVisible()
		await yes(page).click()
		await expect(page.getByText('Pick today or a later day.')).toBeVisible()
		await expect(page.getByLabel('Done by')).toHaveValue('2020-01-01')

		await page.getByLabel('Done by').fill('')
		await page.getByRole('spinbutton', { name: 'Minutes' }).fill('0')
		await page.goBack()
		await yes(page).click()
		await expect(page.getByText('Minutes needs to be a number.')).toBeVisible()

		await page.getByRole('spinbutton', { name: 'Minutes' }).fill('5')
		await page.getByLabel('What is it?').fill('I want to die')
		await page.goBack()
		// It's never put up in big letters, nor saved.
		await expect(named(page, 'Call mum')).toBeVisible()
		await yes(page).click()
		await expect(page.getByText('hasn’t been saved or sent anywhere')).toBeVisible()
		await expect(page.getByLabel('What is it?')).toBeVisible()
		await expect(page.getByLabel('What is it?')).toHaveValue('I want to die')
	})

	test('what’s typed about one of many is on the list, and saved with the rest', async ({
		page,
	}) => {
		await page.goto('/')
		await tipOut(page, 'call mum by friday\nbuy milk\npost the letter\nwater the plants')
		await expect(question(page)).toHaveText('Are these right?')
		// Only a day they gave is there, so one that Nudge misread can be spotted.
		await expect(page.getByRole('button', { name: /^Change Call mum/ })).toHaveText(/, by \w+/)
		await expect(page.getByRole('button', { name: /^Change Buy milk/ })).not.toHaveText(/by/)
		await page.getByRole('button', { name: /^Change Buy milk/ }).click()
		await page.getByLabel('What is it?').fill('Buy bread')
		await page.getByRole('button', { name: 'Change something else' }).click()
		await page.getByRole('spinbutton').fill('0')
		await page.goBack()
		await yes(page).click()
		// Opened at what's wrong, even though that was behind the link.
		await expect(page.getByText('Minutes needs to be a number.')).toBeVisible()
		await page.getByRole('spinbutton').fill('9')
		await page.goBack()
		await expect(page.getByRole('button', { name: /^Change Buy bread/ })).toBeVisible()
		await yes(page).click()
		await expect(list(page)).toContainText('Buy bread')
		await expect(list(page).getByRole('form')).toHaveCount(0)
		await expect(page.getByRole('button', { name: /^Check the guesses/ })).toHaveCount(0)
	})

	test('“Undo” brings back what was typed too', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'bathroom')
		await openAll(page)
		await page.getByLabel('What is it?').fill('Paint the bathroom')
		await page.getByLabel('First small step').fill('Find the brushes')
		await page.getByRole('button', { name: 'Forget this one' }).click()
		await page.getByRole('button', { name: 'Undo' }).click()
		await expect(named(page, 'Paint the bathroom')).toBeVisible()
		await expect(page.getByText('Start: find the brushes')).toBeVisible()
		await notQuite(page).click()
		await expect(page.getByLabel('What is it?')).toHaveValue('Paint the bathroom')
		await expect(page.getByLabel('First small step')).toHaveValue('Find the brushes')
	})

	for (const away of ['a reload', 'a look at Progress'] as const)
		test(`after ${away}, going back never blames another device`, async ({ page }) => {
			await page.goto('/')
			await tipOut(page, 'call mum\nbuy milk\nbathroom')
			await yes(page).click()
			await expect(named(page, 'Call mum')).toBeVisible()
			await yes(page).click()
			await expect(named(page, 'Buy milk')).toBeVisible()
			if (away === 'a reload') await page.reload()
			else {
				await page.getByRole('link', { name: 'Progress' }).click()
				await expect(page).toHaveURL(/progress/)
				await page.goBack()
			}
			await expect(named(page, 'Buy milk')).toBeVisible()
			for (const name of ['Call mum', 'Bathroom']) {
				await page.goBack()
				await expect(named(page, name)).toBeVisible()
				await expect(page.getByText(DEVICE)).toHaveCount(0)
			}
		})

	test('one tap makes the day Nudge guessed theirs', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'call mum')
		await expect(page.getByText(/^By: maybe to/)).toBeVisible()
		await openAll(page)
		const thatDay = page.getByRole('button', { name: 'Yes, that day' })
		await expect(thatDay).toHaveAttribute('aria-pressed', 'false')
		await thatDay.click()
		await expect(thatDay).toHaveAttribute('aria-pressed', 'true')
		await expect(thatDay).toBeFocused()
		await page.getByRole('button', { name: 'Back', exact: true }).click()
		await expect(page.getByText(/^By: to/)).toBeVisible()
		await yes(page).click()
		await expect(list(page).getByRole('button', { name: /^Call mum/ })).not.toContainText('maybe')
	})

	test('Back from “Add something” is home, with the words kept', async ({ page }) => {
		await page.goto('/progress')
		await page.getByRole('link', { name: 'Today' }).click()
		await add(page, 'call mum')
		await page.getByRole('button', { name: 'Add something' }).click()
		await box(page).fill('buy milk')
		await page.goBack()
		await expect(fancy(page)).toBeVisible()
		await page.getByRole('button', { name: 'Carry on typing' }).click()
		await expect(box(page)).toHaveValue('buy milk')
		await done(page).click()
		await expect(named(page, 'Buy milk')).toBeVisible()
		// The box is behind them, so Back from the card is home too.
		await page.goBack()
		await expect(fancy(page)).toBeVisible()
		await page.goBack()
		await expect(page).toHaveURL(/progress/)
	})

	test('Back from the box is home after a look at Progress too', async ({ page }) => {
		await page.goto('/')
		await add(page, 'call mum')
		await page.getByRole('button', { name: 'Add something' }).click()
		await box(page).fill('buy milk')
		await page.getByRole('link', { name: 'Progress' }).click()
		await expect(page).toHaveURL(/progress/)
		await page.getByRole('link', { name: 'Today' }).click()
		await expect(box(page)).toHaveValue('buy milk')
		await saved(page)
		await aMoment(page)
		await page.goBack()
		await expect(fancy(page)).toBeVisible()
	})

	test('“That’s better” never leads to another page', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'call mum')
		await openAll(page)
		await page.getByRole('link', { name: 'Progress' }).click()
		await expect(page).toHaveURL(/progress/)
		await page.getByRole('link', { name: 'Today' }).click()
		await page.getByRole('button', { name: 'Change something else' }).click()
		await page.getByRole('form').getByText('A bigger job, in small steps').click()
		await thatsBetter(page).click()
		await expect(named(page, 'Call mum')).toBeVisible()
		await aMoment(page)
		await expect(page).toHaveURL(/\/$/)
		await expect(named(page, 'Call mum')).toBeVisible()
	})

	test('“I’m done” shows it was pressed before the reading starts', async ({ page }) => {
		await page.goto('/')
		await box(page).fill(Array.from({ length: 200 }, (_, i) => `call person ${i + 1}`).join('\n'))
		// What's on the screen each time it's painted, until the next screen is there.
		const painted = page.evaluate(
			() =>
				new Promise<string[]>((resolve) => {
					const seen: string[] = []
					const look = () => {
						const button = document.querySelector('form button[type="submit"]')
						if (!button) return resolve(seen)
						seen.push(button.textContent ?? '')
						requestAnimationFrame(look)
					}
					look()
				}),
		)
		await done(page).click()
		expect(await painted).toContain('Just reading it…')
	})

	test('after the last one, Back is out of Nudge as ever', async ({ page }) => {
		await page.goto('/progress')
		await page.getByRole('link', { name: 'Today' }).click()
		await tipOut(page, 'call mum\nbathroom')
		await yes(page).click()
		await expect(named(page, 'Call mum')).toBeVisible()
		await yes(page).click()
		await expect(fancy(page)).toBeVisible()
		await aMoment(page)
		await page.goBack()
		await expect(page).toHaveURL(/progress/)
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
		await openAll(here)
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

	test('a yes to what’s typed never writes over another tab’s words unseen', async ({
		context,
	}) => {
		const here = await context.newPage()
		await here.goto('/')
		await tipOut(here, 'call mum')
		await notQuite(here).click()
		await here.getByLabel('What is it?').fill('Call gran')
		await saved(here)
		const there = await context.newPage()
		await there.goto('/')
		await list(there)
			.getByRole('button', { name: /^Call mum/ })
			.click()
		await there.getByLabel('What it is').fill('Call dad')
		await there.getByRole('button', { name: 'Save', exact: true }).click()
		await expect(here.getByText('This changed to “Call dad”')).toBeVisible()
		await here.goBack()
		await expect(named(here, 'Call gran')).toBeVisible()
		await yes(here).click()
		await expect(here.getByText('This changed to “Call dad”')).toBeVisible()
		await thatsBetter(here).click()
		await expect(list(here)).toContainText('Call gran')
	})

	test('a worrying word in the form brings up help, and saves none of it', async ({ page }) => {
		await page.goto('/')
		await tipOut(page, 'call mum')
		await openAll(page)
		await page.getByLabel('Why it matters').fill('he hit me again last night')
		await page.getByRole('button', { name: 'That’s better' }).click()
		await expect(page.getByRole('link', { name: 'Call 0808 2000 247' })).toBeVisible()
		await hide(page)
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
		await press('Back')
		await press('Yes')
		await expect(fancy(page)).toBeFocused()
	})
})

for (const reducedMotion of ['no-preference', 'reduce'] as const)
	test(`things ${reducedMotion === 'reduce' ? 'don’t move when asked not to' : 'move from one screen to the next'}`, async ({
		page,
	}) => {
		await page.emulateMedia({ reducedMotion })
		await page.goto('/')
		const moved = page.evaluate(async () => {
			let longest = 0
			for (const end = Date.now() + 2500; Date.now() < end; ) {
				for (const { effect } of document.getAnimations())
					longest = Math.max(longest, Number(effect?.getComputedTiming().duration))
				await new Promise(requestAnimationFrame)
			}
			return longest
		})
		await tipOut(page, 'call mum\nbathroom')
		await yes(page).click()
		await expect(named(page, 'Call mum')).toBeVisible()
		if (reducedMotion === 'reduce') expect(await moved).toBeLessThan(1)
		else expect(await moved).toBeGreaterThan(100)
	})

test('a half-written note is given back when what it was about goes', async ({ page, context }) => {
	await page.goto('/')
	await add(page, 'bathroom')
	await page.getByRole('list', { name: 'Suggestions' }).getByRole('button').first().click()
	for (const name of [
		'It failed',
		/^(?:It was something else|I know why)$/,
		'Say it in my own words',
	]) {
		await page.waitForTimeout(600)
		await page.getByRole('button', { name }).click()
	}
	await page.getByLabel('In your own words').fill('The sink was full')
	await saved(page)
	const other = await context.newPage()
	await other.goto('/')
	await list(other)
		.getByRole('button', { name: /^Bathroom/ })
		.click()
	await list(other)
		.getByRole('button', { name: /^Remove “Bathroom/ })
		.click()
	await saved(other)
	await expect(page.getByTestId('left-out')).toContainText('The sink was full')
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
			await page.getByRole('button', { name: 'More about this' }).click()
			await isFine()
			await notQuite(page).click()
			await isFine()
			await page.getByRole('button', { name: 'Change something else' }).click()
			await isFine()
			await page.getByRole('button', { name: 'Back' }).click()
			await yes(page).click()
			await expect(question(page)).toHaveText('And these. All right?')
			await isFine()
		})
