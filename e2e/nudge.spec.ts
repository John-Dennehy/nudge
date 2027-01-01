import { readFileSync } from 'node:fs'
import { type Browser, expect, type Page, test } from '@playwright/test'
import { expectOneLine, SMALL_PHONE } from './oneLine'
import { add, box } from './tipOut'

async function dump(page: Page, text: string) {
	await page.goto('/')
	await add(page, text)
}

test('the full loop: dump, pick, finish and reflect', async ({ page }) => {
	await dump(page, 'call the dentist by Friday\nsort out my taxes')

	// Nudge guesses every part, so there are no questions and no energy check.
	await expect(page.getByTestId('deck')).toHaveCount(0)
	await expect(page.getByText(/How much energy/)).toHaveCount(0)
	const suggestions = page.getByRole('list', { name: 'Suggestions' })
	await expect(suggestions.getByRole('listitem').first()).toBeVisible()
	const first = suggestions.getByRole('listitem').first()
	// Each note has its minutes and one short reason.
	await expect(first.getByText(/^\d+ minutes?\. .+\.$/)).toBeVisible()
	// The full list is open below the notes.
	await expect(page.getByRole('heading', { name: /^Everything \(3\)$/ })).toBeVisible()
	await suggestions.getByRole('button').first().click()

	const agreed = page.getByTestId('agreed')
	await expect(agreed).toBeVisible()
	await expect(agreed.getByText('Done when')).toBeVisible()
	await agreed.getByRole('button', { name: 'Done', exact: true }).click()
	await expect(page.getByTestId('done')).toContainText('Done.')
	await page.waitForTimeout(600)
	await page.getByRole('button', { name: 'Another little one?' }).click()

	// Saying more about it is there for anyone who wants to, and never in the way.
	await expect(page.getByTestId('feedback')).toHaveCount(0)
	await page.getByRole('button', { name: /^How did “.+” go\?$/ }).click()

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

const downloadButton = (page: Page) => page.getByRole('button', { name: 'Download everything' })

async function downloadAll(page: Page) {
	const [download] = await Promise.all([
		page.waitForEvent('download'),
		downloadButton(page).click(),
	])
	const file = JSON.parse(readFileSync(await download.path(), 'utf8'))
	const titles: string[] = file.goals.map((g: { title: string }) => g.title)
	return { name: download.suggestedFilename(), file, titles }
}

/** Opens Progress in a second browser linked to the same list. */
async function linkOther(page: Page, browser: Browser) {
	await page.goto('/progress')
	await page.getByRole('button', { name: 'Get a linking code' }).click()
	const code = await page.locator('strong.font-mono').textContent()
	const other = await browser.newPage({ baseURL: new URL(page.url()).origin })
	await other.goto('/progress')
	await other.getByRole('textbox', { name: /code from another device/ }).fill(code ?? '')
	await other.getByRole('button', { name: 'Link this device' }).click()
	await expect(other).toHaveURL(/:\d+\/$/)
	return other
}

test('everything can be downloaded as a file', async ({ page }) => {
	await page.goto('/progress')
	await downloadButton(page).click()
	await expect(page.getByText('There’s nothing to download yet.')).toBeVisible()
	await dump(page, 'post the letter today')
	await page.goto('/progress')
	const { name, file, titles } = await downloadAll(page)
	expect(name).toMatch(/^nudge-\d{4}-\d{2}-\d{2}\.json$/)
	expect(titles).toEqual(['Post the letter'])
	expect(file.events[0]).toMatchObject({ type: 'dumped' })
	await expect(page.getByText(/Might not be all/)).toHaveCount(0)
})

test('the download has what other devices saved, or says it may not', async ({ page, browser }) => {
	await dump(page, 'water the plants today')
	await expect(page.getByText('Saved', { exact: true })).toBeVisible()
	const phone = await linkOther(page, browser)

	// Progress stays open here while the phone adds something.
	await dump(phone, 'post the letter today')
	await expect(phone.getByRole('button', { name: /^Post the letter/ })).toBeVisible()
	await expect(phone.getByText('Saved', { exact: true })).toBeVisible()
	const both = await downloadAll(page)
	expect(both.titles.sort()).toEqual(['Post the letter', 'Water the plants'])
	await phone.close()

	// With the server out of reach, it still saves this browser's copy, and says what that means.
	await page.route(/_serverFn/, (route) => route.abort())
	expect((await downloadAll(page)).titles).toEqual(['Water the plants'])
	await expect(page.getByText('Might not be all. Don’t delete yet.')).toBeVisible()

	// With nothing here either, it doesn't claim there is nothing to download.
	await page.evaluate(() => localStorage.clear())
	await page.reload()
	await downloadButton(page).click()
	await expect(page.getByText('Couldn’t get your goals. Try again.')).toBeVisible()
	await expect(page.getByText(/nothing to download yet/)).toHaveCount(0)
})

test('the words about the download fit on one line on a small phone', async ({ page }) => {
	await page.setViewportSize(SMALL_PHONE)
	await page.goto('/progress')
	await expectOneLine(page.getByRole('heading', { name: 'Keep a copy' }))
	await expectOneLine(page.getByText('All your goals. Keep it private.'))
	await expectOneLine(downloadButton(page))
	await downloadButton(page).click()
	await expectOneLine(page.getByText('There’s nothing to download yet.'))

	let answer = () => {}
	const held = new Promise<void>((resolve) => {
		answer = resolve
	})
	await page.route(/_serverFn/, async (route) => {
		await held
		await route.abort()
	})
	await downloadButton(page).click()
	await expectOneLine(page.getByRole('button', { name: 'Getting everything…' }))
	answer()
	await expectOneLine(page.getByText('Couldn’t get your goals. Try again.'))

	await page.unroute(/_serverFn/)
	await dump(page, 'water the plants today')
	await page.goto('/progress')
	await page.route(/_serverFn/, (route) => route.abort())
	await downloadAll(page)
	await expectOneLine(page.getByText('Might not be all. Don’t delete yet.'))
})

test('the download has finished tasks from the first version of Nudge', async ({ page }) => {
	const old = [
		{ id: '1', title: 'Water the plants', state: 'Active' },
		{ id: '2', title: 'Post the parcel', state: 'Done' },
	]
	await page.goto('/favicon.svg')
	await page.evaluate((v) => localStorage.setItem('nudge_tasks_v1', v), JSON.stringify(old))
	await page.goto('/')
	await expect(page.getByRole('button', { name: /^Water the plants/ })).toBeVisible()
	await page.goto('/progress')
	const { file, titles } = await downloadAll(page)
	expect(titles).toEqual(['Water the plants'])
	expect(file.firstVersionTasks).toEqual(old)
})

test('only opening the pages keeps nothing on the server', async ({ page }) => {
	const space = async () =>
		(await page.context().cookies()).find((c) => c.name === 'nudge_space')?.value
	for (const address of ['/', '/progress']) {
		const loaded = page.waitForResponse(/_serverFn/)
		await page.goto(address)
		await loaded
	}
	await page.goto('/')
	await expect(page.getByText('Saved', { exact: true })).toBeVisible()
	expect(await space()).toBeUndefined()

	await dump(page, 'water the plants today')
	await expect.poll(space).toBeTruthy()
	await page.evaluate(() => localStorage.clear())
	await page.reload()
	await expect(page.getByRole('button', { name: /^Water the plants/ })).toBeVisible()
})

test('a miss is shown plainly as feedback and leads to a fresh try', async ({ page }) => {
	await dump(page, 'text Jo today')
	await page.getByRole('button', { name: /^Start: Text Jo/ }).click()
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
	const line = page.getByRole('button', {
		name: /^Call the bank · \d+ min · maybe (today|tomorrow)$/,
	})
	await expect(line).toBeVisible()
	await line.click()

	const form = page.getByRole('form', { name: 'Change this goal' })
	await expect(form.getByLabel('Done when')).not.toHaveValue('')
	await expect(form.getByLabel('Why it matters')).not.toHaveValue('')
	await form.getByLabel('Minutes').fill('7')
	await form.getByLabel('Why it matters').fill('The rent is due')
	await form.getByRole('button', { name: 'Save' }).click()
	await expect(form).toHaveCount(0)
	await expect(page.getByRole('button', { name: /^Call the bank · 7 min · / })).toBeVisible()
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
	await expect(page.getByRole('button', { name: /^Start: Post the letter/ })).toBeVisible()
	await page.goto('/progress')
	await page.getByRole('button', { name: 'Delete everything' }).click()
	await page.getByRole('button', { name: 'Yes, delete it all' }).click()
	await expect(page).toHaveURL(/:\d+\/$/)
	await expect(box(page)).toBeVisible()
})
