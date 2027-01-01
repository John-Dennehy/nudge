import AxeBuilder from '@axe-core/playwright'
import { expect, type Page, test } from '@playwright/test'
import { add } from './tipOut'

/** After something fails: a guess, another way to try, and what got in the way (ADR 14). */

const DAY = 24 * 60 * 60_000
const notes = (page: Page) => page.getByRole('list', { name: 'Suggestions' }).getByRole('button')
const list = (page: Page) => page.getByRole('region', { name: /^Everything/ })
const button = (page: Page, name: string | RegExp) =>
	page.getByRole('button', { name, exact: typeof name === 'string' })
const failed = (page: Page) => page.getByTestId('failed')
const failedLine = (page: Page) => page.getByTestId('failed-line')
/** Taps wait for a moment after the screen changes. */
const aMoment = (page: Page) => page.waitForTimeout(600)
/** Shown on the screen, rather than only read out. */
const shown = (page: Page, words: string) =>
	expect(page.locator('[data-slip]', { hasText: words })).toBeVisible()

async function open(page: Page, words: string, daysAgo = 0) {
	if (daysAgo) await page.clock.setSystemTime(Date.now() - daysAgo * DAY)
	await page.goto('/')
	await add(page, words)
	await expect(notes(page).first()).toBeVisible()
	await aMoment(page)
}
async function press(page: Page, ...names: string[]) {
	for (const name of names) {
		await button(page, name).click()
		await aMoment(page)
	}
}
async function fail(page: Page, name: string) {
	await notes(page).filter({ hasText: name }).first().click()
	await aMoment(page)
	await press(page, 'It failed')
}

/** Opens it again so many days ago, or now. The server won't take a change from the future. */
async function openAgain(page: Page, daysAgo = 0) {
	await page.clock.setSystemTime(Date.now() - daysAgo * DAY)
	await page.reload()
	await expect(list(page)).toBeVisible()
	await aMoment(page)
}

test.describe('the screen after “It failed”', () => {
	test('guesses, offers another way, and swaps it in with one tap', async ({ page }) => {
		await open(page, 'ring the garage\ntidy the desk')
		await fail(page, 'Ring the garage')
		await expect(page.getByRole('heading', { name: 'That one failed.' })).toBeFocused()
		await expect(failed(page)).toContainText('First go. Good. You tried.')
		await expect(failed(page)).toContainText('Ringing is the hard bit.')
		await expect(failed(page)).toContainText('Next time: message the garage?')
		await press(page, 'Try it that way')
		await expect(page.getByRole('heading', { name: 'Fancy one of these?' })).toBeFocused()
		await shown(page, 'Swapped. It’s there if you fancy it.')
		await expect(list(page)).toContainText('Message the garage')
		await expect(list(page)).not.toContainText('Ring the garage')
	})

	test('says so when it has no idea, and lets them choose', async ({ page }) => {
		await open(page, 'drop the kids at school\ntidy the desk')
		await fail(page, 'Drop the kids at school')
		await expect(failed(page)).toContainText('I can’t tell why, and that’s fine.')
		await expect(failed(page)).not.toContainText('Next time')
		await press(page, 'Same again, another day')
		await expect(list(page)).toContainText('Drop the kids at school')
	})

	test('is gentle with hard things, and doesn’t tear them up', async ({ page }) => {
		await open(page, 'ring the funeral director\ntidy the desk')
		await fail(page, 'Ring the funeral director')
		await expect(page.getByRole('heading', { name: 'That one didn’t happen.' })).toBeFocused()
		await expect(page.getByTestId('failed-note').locator('.torn-left')).toHaveCount(0)
		await expect(failed(page)).not.toContainText(/guess|Good|Next time/)
	})

	test('quick taps only ever press one thing', async ({ page }) => {
		await open(page, 'ring the garage\ntidy the desk')
		await notes(page).filter({ hasText: 'Ring the garage' }).click()
		await aMoment(page)
		await button(page, 'It failed').click({ clickCount: 3 })
		await aMoment(page)
		await expect(failed(page)).toBeVisible()
		await button(page, 'Try it that way').click({ clickCount: 3 })
		await aMoment(page)
		await expect(notes(page).first()).toBeVisible()
		await expect(list(page).getByRole('button', { name: /^Message the garage/ })).toHaveCount(1)
	})
})

test.describe('what got in the way', () => {
	for (const [reason, words, left] of [
		['Too big', 'It was too big. It’s smaller now.', 'Just start: ring the garage'],
		['Too tired', 'Fair. It’ll wait.', 'Ring the garage'],
		['Got distracted', 'Happens. It’ll keep.', 'Ring the garage'],
		['Don’t want to', 'That’s allowed. It’s gone.', null],
	] as const)
		test(`“${reason}” does something useful, and one undo takes back all of it`, async ({
			page,
		}) => {
			await open(page, 'ring the garage\ntidy the desk')
			await fail(page, 'Ring the garage')
			await press(page, 'It was something else')
			await expect(page.getByRole('heading', { name: 'What got in the way?' })).toBeFocused()
			await press(page, reason)
			await shown(page, words)
			if (left) await expect(list(page)).toContainText(left)
			else await expect(list(page)).not.toContainText('Ring the garage')
			await button(page, 'Undo').click()
			await expect(page.getByTestId('agreed')).toContainText('Ring the garage')
			await page.goto('/progress')
			await expect(page.getByRole('main')).not.toContainText('Ring the garage')
		})

	test('their own words are kept through a reload, Back, and being saved', async ({ page }) => {
		await open(page, 'ring the garage\ntidy the desk')
		await fail(page, 'Ring the garage')
		await press(page, 'It was something else', 'Say it in my own words')
		await page.getByLabel('In your own words').fill('They were shut')
		await page.reload()
		await expect(page.getByLabel('In your own words')).toHaveValue('They were shut')
		await page.goBack()
		await expect(page.getByRole('heading', { name: 'That one failed.' })).toBeVisible()
		await aMoment(page)
		await press(page, 'It was something else', 'That’s what it was')
		await shown(page, 'Got it. It’ll keep.')
		await expect(list(page)).toContainText('Ring the garage')
	})
})

test('it’s still there after a reload, and goes once it’s answered in another tab', async ({
	page,
	context,
}) => {
	await open(page, 'ring the garage\ntidy the desk')
	await fail(page, 'Ring the garage')
	await page.reload()
	await expect(page.getByRole('heading', { name: 'That one failed.' })).toBeVisible()
	await press(page, 'It was something else', 'Say it in my own words')
	await page.getByLabel('In your own words').fill('They were shut')

	const other = await context.newPage()
	await other.goto('/')
	await aMoment(other)
	if (await failed(other).isVisible()) await press(other, 'Let it go')
	else if (await other.getByTestId('why').isVisible()) await press(other, 'Don’t want to')
	else {
		await press(other, 'What next?', 'Let it go')
	}
	await expect(list(other)).not.toContainText('Ring the garage')

	// What's half written here can still be saved, and it isn't put back on the list by that.
	await expect(page.getByLabel('In your own words')).toHaveValue('They were shut')
	await press(page, 'That’s what it was')
	await expect(notes(page).first()).toBeVisible()
	await expect(list(page).getByRole('button', { name: /^Ring the garage/ })).toHaveCount(0)
	await page.goto('/progress')
	await expect(page.getByRole('main')).toContainText('Failed: you gave it a go')
	await expect(page.getByText('1 reflection saved')).toBeVisible()
	expect(await page.evaluate(() => JSON.stringify(localStorage))).toContain('They were shut')
})

test.describe('the one thing above the notes', () => {
	test('is one short line, however much has failed', async ({ page }) => {
		await page.setViewportSize({ width: 390, height: 780 })
		await open(
			page,
			'ring the garage today\nbuy milk today\nemail Sam today\ntidy the desk\ntext Jo\nget fit',
			3,
		)
		await openAgain(page, 1)
		await expect(failedLine(page)).toContainText('and 1 more failed. It happens.')
		await expect(page.getByRole('heading', { name: 'Fancy one of these?' })).toBeInViewport({
			ratio: 1,
		})
		await expect(notes(page).first()).toBeInViewport({ ratio: 1 })

		await press(page, 'Not now')
		await expect(failedLine(page)).toHaveCount(0)
		await page.reload()
		await expect(list(page)).toBeVisible()
		await expect(failedLine(page)).toHaveCount(0)

		await openAgain(page)
		await press(page, 'Let them go')
		await shown(page, 'Gone, all of them. No hard feelings.')
		await press(page, 'Undo')
		for (const name of ['Ring the garage', 'Buy milk', 'Email Sam'])
			await expect(list(page)).toContainText(name)
	})

	test('leads to the same screen for one that failed by its date', async ({ page }) => {
		await open(page, 'ring the garage today\ntidy the desk', 2)
		await openAgain(page)
		await expect(failedLine(page)).toContainText('“Ring the garage” failed. It happens.')
		await press(page, 'What next?')
		await expect(failed(page)).toContainText('Its day went by. That’s allowed.')
		await expect(failed(page)).not.toContainText('You tried')
		await press(page, 'Let it go')
		await shown(page, 'Gone. No hard feelings.')
		await press(page, 'Undo')
		await expect(list(page)).toContainText('Ring the garage')
	})

	test('asks once about something whose guessed days keep going by', async ({ page }) => {
		await open(page, 'move the blue box', 46)
		for (const daysAgo of [41, 31, 16]) {
			await openAgain(page, daysAgo)
			await expect(page.getByTestId('still-wanted')).toHaveCount(0)
		}
		await openAgain(page)
		await expect(page.getByTestId('still-wanted')).toContainText(
			'Still want to do “Move the blue box”?',
		)
		await page.getByTestId('still-wanted').getByRole('button', { name: 'Yes, keep it' }).click()
		await expect(page.getByTestId('still-wanted')).toHaveCount(0)
		await expect(list(page)).toContainText('Move the blue box')
	})
})

for (const [width, height] of [
	[320, 568],
	[390, 780],
	[768, 1024],
	[1366, 768],
] as const)
	for (const colorScheme of ['light', 'dark'] as const)
		test(`everything is on the screen at ${width} by ${height} in ${colorScheme}, with no connection too`, async ({
			page,
			context,
		}) => {
			await page.setViewportSize({ width, height })
			await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
			await open(page, 'ring the garage\ndrop the kids at school')
			await expect(page.getByText('Saved', { exact: true })).toBeAttached()
			await context.setOffline(true)
			await fail(page, 'Ring the garage')
			for (const name of ['Try it that way', 'It was something else', 'Let it go', 'Undo'])
				await expect(button(page, name)).toBeInViewport({ ratio: 1 })
			expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
			const halves = page.getByTestId('failed-note').locator('> div')
			const words = await failed(page).getByText('My guess:').boundingBox()
			for (const half of await halves.all()) {
				const note = await half.boundingBox()
				expect(note?.width).toBeGreaterThan(200)
				expect((note?.y ?? 0) + (note?.height ?? 0)).toBeLessThan((words?.y ?? 0) + 4)
			}
			await press(page, 'It was something else')
			for (const name of ['Too big', 'Don’t want to', 'Say it in my own words'])
				await expect(button(page, name)).toBeInViewport({ ratio: 1 })
			expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
			await press(page, 'Too tired')
			await fail(page, 'Drop the kids at school')
			for (const name of ['Make it smaller', 'Same again, another day', 'I know why', 'Undo'])
				await expect(button(page, name)).toBeInViewport({ ratio: 1 })
			const wide = await page.evaluate(() => document.documentElement.scrollWidth)
			expect(wide).toBeLessThanOrEqual(width)
		})
