import { readFileSync } from 'node:fs'
import { expect, type Page, test } from '@playwright/test'

async function dump(page: Page, text: string) {
	await page.goto('/')
	await page.getByRole('textbox', { name: /on your mind/ }).fill(text)
	await page.getByRole('button', { name: 'Untangle it' }).click()
}

test('the full loop: dump, pick, finish and reflect', async ({ page }) => {
	await dump(page, 'call the dentist by Friday\nsort out my taxes')

	// Nudge guesses every part, so there are no questions and no energy check.
	await expect(page.getByTestId('deck')).toHaveCount(0)
	await expect(page.getByText(/How much energy/)).toHaveCount(0)
	const suggestions = page.getByRole('list', { name: 'Suggestions' })
	await expect(suggestions.getByRole('listitem').first()).toBeVisible()
	const first = suggestions.getByRole('listitem').first()
	for (const detail of [
		/Fails .* if not done/,
		/^(A lot|A little|Part of something bigger)$/,
		/waiting on this/,
		/^\d+ min$/,
		/^Why:/,
	]) {
		await expect(first.getByText(detail)).toBeVisible()
	}
	// The full list is open below the cards, with no extra tap.
	await expect(page.getByRole('heading', { name: /^Everything \(3\)$/ })).toBeVisible()
	await suggestions.getByRole('button', { name: 'Do this one' }).first().click()

	const agreed = page.getByTestId('agreed')
	await expect(agreed).toBeVisible()
	await expect(agreed.getByText('Done when')).toBeVisible()
	await agreed.getByRole('button', { name: 'Done', exact: true }).click()

	const feedback = page.getByTestId('feedback')
	await expect(feedback.getByText('Done', { exact: true })).toBeVisible()
	await feedback.getByText('Yes', { exact: true }).click()
	await feedback.getByText('About right').click()
	await feedback.getByRole('button', { name: 'Save' }).click()
	await expect(feedback).toHaveCount(0)
	await expect(page.getByText(/Today so far:.*1 thing done/)).toBeVisible()

	// Everything survives a reload.
	await page.reload()
	await expect(page.getByText(/1 thing done/)).toBeVisible()

	await page.getByRole('link', { name: 'Progress', exact: true }).click()
	await expect(page.getByText('1 comfort zone stretched')).toBeVisible()
	await expect(page.getByText('After 4 more things finish')).toBeVisible()
})

test('it opens straight into the goals, and old bookmarks still work', async ({ page }) => {
	await dump(page, 'water the plants today')
	for (const address of ['/', '/today']) {
		await page.goto(address)
		await expect(page).toHaveURL(/:\d+\/$/)
		await expect(page.getByRole('list', { name: 'Suggestions' })).toContainText('Water the plants')
		await expect(page.getByRole('heading', { name: /^Everything/ })).toBeVisible()
	}
	await expect(page.getByText(/ADHD/)).toHaveCount(0)
	const nav = page.getByRole('navigation', { name: 'Main' })
	await expect(nav.getByRole('link', { name: 'Today' })).toHaveAttribute('aria-current', 'page')
	await nav.getByRole('link', { name: 'Progress' }).click()
	await expect(nav.getByRole('link', { name: 'Today' })).not.toHaveAttribute('aria-current')
})

test('everything can be downloaded as a file', async ({ page }) => {
	await page.goto('/progress')
	const button = page.getByRole('button', { name: 'Download everything' })
	await expect(button).toBeDisabled()
	await dump(page, 'post the letter today')
	await page.goto('/progress')
	const [download] = await Promise.all([page.waitForEvent('download'), button.click()])
	expect(download.suggestedFilename()).toMatch(/^nudge-\d{4}-\d{2}-\d{2}\.json$/)
	const file = JSON.parse(readFileSync(await download.path(), 'utf8'))
	expect(file.goals).toMatchObject([{ title: 'Post the letter' }])
	expect(file.events[0]).toMatchObject({ type: 'dumped' })
})

test('a miss is shown plainly as feedback and leads to a fresh try', async ({ page }) => {
	await dump(page, 'text Jo today')
	await page.getByRole('button', { name: 'Do this one' }).click()
	await page.getByTestId('agreed').getByRole('button', { name: 'Failed' }).click()

	const feedback = page.getByTestId('feedback')
	await expect(feedback.getByText('Failed', { exact: true })).toBeVisible()
	await expect(feedback).toContainText('That’s feedback, not a verdict')
	await expect(feedback).toContainText('ran out of time')
	await feedback.getByRole('group', { name: 'Did you feel overwhelmed?' }).getByText('Yes').click()
	await feedback.getByRole('button', { name: 'Save' }).click()

	await expect(page.getByText('Text Jo').first()).toBeVisible()
	await expect(page.getByText(/1 lesson learned/)).toBeVisible()
})

test('each goal is one guessed sentence, and any part can be changed', async ({ page }) => {
	await dump(page, 'call the bank')
	const line = page.getByRole('button', { name: /^Call the bank · \d+ min · (today|tomorrow)$/ })
	await expect(line).toBeVisible()
	await line.click()

	const form = page.getByRole('form', { name: 'Change this goal' })
	await expect(form.getByLabel('Done when')).not.toHaveValue('')
	await expect(form.getByLabel('Why it matters')).not.toHaveValue('')
	await form.getByLabel('Minutes').fill('5')
	await form.getByLabel('Why it matters').fill('The rent is due')
	await form.getByRole('button', { name: 'Save' }).click()
	await expect(form).toHaveCount(0)
	await expect(page.getByRole('button', { name: /^Call the bank · 5 min · / })).toBeVisible()
})

test('another device can be linked with a code', async ({ page, browser }) => {
	await dump(page, 'water the plants today')
	await page.goto('/progress')
	await page.getByRole('button', { name: 'Get a linking code' }).click()
	const code = await page.locator('strong.font-mono').textContent()
	expect(code).toMatch(/^[a-z]+-[a-z]+-\d{2}$/)

	const other = await browser.newPage()
	await other.goto(`${new URL(page.url()).origin}/progress`)
	await other.getByRole('textbox', { name: /code from another device/ }).fill(code ?? '')
	await other.getByRole('button', { name: 'Link this device' }).click()
	await expect(other).toHaveURL(/:\d+\/$/)
	await expect(other.getByRole('listitem').getByText('Water the plants').first()).toBeVisible()
	await other.close()
})

test('delete everything starts afresh', async ({ page }) => {
	await dump(page, 'post the letter today')
	await expect(page.getByRole('button', { name: 'Do this one' })).toBeVisible()
	await page.goto('/progress')
	await page.getByRole('button', { name: 'Delete everything' }).click()
	await page.getByRole('button', { name: 'Yes, delete it all' }).click()
	await expect(page).toHaveURL(/:\d+\/$/)
	await expect(page.getByRole('textbox', { name: "What's on your mind?" })).toBeVisible()
})
