import AxeBuilder from '@axe-core/playwright'
import { type Browser, expect, type Page, test } from '@playwright/test'

/** Two devices changing the same thing before either has heard from the other. */

const list = (page: Page) => page.getByRole('region', { name: /^Everything/ })
const form = (page: Page) => page.getByRole('form', { name: 'Change this goal' })
const left = (page: Page) => page.getByTestId('left-out')
const WHY = 'The kitchen ceiling is dripping'

async function change(page: Page, name: string) {
	await list(page).getByRole('button', { name, exact: true }).click()
	return form(page)
}

/** "Call the plumber", open on both. */
async function twoDevices(page: Page, browser: Browser) {
	await page.goto('/')
	await page.getByRole('textbox', { name: /on your mind/ }).fill('call the plumber')
	await page.getByRole('button', { name: 'Untangle it' }).click()
	await expect(page.getByText('Saved', { exact: true })).toBeAttached()
	await page.getByRole('link', { name: 'See all progress' }).click()
	await page.getByRole('button', { name: 'Get a linking code' }).click()
	const code = (await page.locator('strong').textContent()) ?? ''
	const other = await (await browser.newContext()).newPage()
	await other.goto('/progress')
	await other.getByLabel('Have a code from another device?').fill(code)
	await other.getByRole('button', { name: 'Link this device' }).click()
	await expect(list(other)).toContainText('Call the plumber')
	await page.goto('/')
	await expect(list(page)).toContainText('Call the plumber')
	return other
}

test('words typed here go along when it became a bigger job there', async ({ page, browser }) => {
	const phone = await twoDevices(page, browser)
	await (await change(phone, 'Call the plumber')).getByText('A bigger job, in small steps').click()
	await form(phone).getByRole('button', { name: 'Save' }).click()
	await expect(list(phone)).toContainText('A bigger job')
	await expect(phone.getByText('Saved', { exact: true })).toBeAttached()

	await (await change(page, 'Call the plumber')).getByLabel('Why it matters').fill(WHY)
	await form(page).getByRole('button', { name: 'Save' }).click()
	await expect(list(page)).toContainText('A bigger job')
	await (await change(page, 'Call the plumber')).getByLabel('Why it matters').isVisible()
	await expect(form(page).getByLabel('Why it matters')).toHaveValue(WHY)
	await expect(left(page).getByRole('button')).toHaveCount(0)
})

test('when it’s gone, what was typed is shown, and can be added again', async ({
	page,
	browser,
}) => {
	const phone = await twoDevices(page, browser)
	await list(phone)
		.getByRole('button', { name: /^Remove/ })
		.click()
	await expect(list(phone)).toHaveCount(0)
	await expect(phone.getByText('Saved', { exact: true })).toBeAttached()

	await (await change(page, 'Call the plumber')).getByLabel('Why it matters').fill(WHY)
	await form(page).getByRole('button', { name: 'Save' }).click()
	await expect(left(page)).toContainText('“Call the plumber” came off your list')
	await expect(left(page)).toContainText(WHY)
	// The page has no list and so no main heading just now, as it was before any of this.
	const { violations } = await new AxeBuilder({ page })
		.disableRules(['page-has-heading-one'])
		.analyze()
	expect(violations).toEqual([])

	await page.reload()
	await left(page).getByRole('button', { name: 'Add it again' }).click()
	await expect(left(page).getByRole('button')).toHaveCount(0)
	await expect((await change(page, 'Call the plumber')).getByLabel('Why it matters')).toHaveValue(
		WHY,
	)
})
