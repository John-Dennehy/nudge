import { type BrowserContext, expect, type Page, test } from '@playwright/test'

const box = (page: Page) => page.getByRole('textbox', { name: /on your mind/ })
const goal = (page: Page, title: string) =>
	page.getByRole('button', { name: new RegExp(`^${title} · `) })
const saved = (page: Page) => page.getByText('Saved', { exact: true })

async function open(context: BrowserContext) {
	const page = await context.newPage()
	await page.goto('/')
	await expect(saved(page)).toBeVisible()
	return page
}

test('one line and Enter adds one finished goal, and the box is ready for the next', async ({
	page,
}) => {
	await page.goto('/')
	await box(page).click()
	await page.keyboard.type('call Dr. Smith tomorrow')
	await page.keyboard.press('Enter')
	await expect(page.getByText('Added: Call Dr. Smith · 5 min · tomorrow')).toBeVisible()
	await expect(goal(page, 'Call Dr. Smith')).toBeVisible()
	await expect(box(page)).toHaveValue('')
	// Straight on to the next, with no click in between.
	await page.keyboard.type('water the plants')
	await page.keyboard.press('Enter')
	await expect(goal(page, 'Water the plants')).toBeVisible()
	await expect(page.getByRole('heading', { name: 'Everything (2)' })).toBeVisible()
	await expect(page.getByTestId('deck')).toHaveCount(0)
})

test('a messy dump in the same box is split, and the box stays in sight', async ({ page }) => {
	await page.goto('/')
	await box(page).click()
	await page.keyboard.type('call the bank and post the letter')
	await page.keyboard.press('Shift+Enter')
	await page.keyboard.type('- water the plants')
	await page.keyboard.press('Enter')
	await expect(page.getByText('Untangled into 3 separate things.')).toBeVisible()
	for (const title of ['Call the bank', 'Post the letter', 'Water the plants'])
		await expect(goal(page, title)).toBeVisible()

	await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
	await expect(box(page)).toBeInViewport({ ratio: 1 })
	await expect(page.getByRole('heading', { name: 'What next?' })).not.toBeInViewport()
})

test('offline, what is added stays through closing the tab and is saved later', async ({
	context,
}) => {
	const page = await open(context)
	await context.route(/_serverFn/, (route) => route.abort())
	await box(page).fill('call the bank')
	await box(page).press('Enter')
	await expect(goal(page, 'Call the bank')).toBeVisible()
	await expect(page.getByText(/^Offline/)).toBeVisible()
	await page.close()
	await context.unroute(/_serverFn/)

	const again = await open(context)
	await expect(goal(again, 'Call the bank')).toBeVisible()
	await expect(saved(again)).toBeVisible()
	await again.evaluate(() => localStorage.clear())
	await again.reload()
	await expect(goal(again, 'Call the bank')).toBeVisible()
})

test('words not added yet survive another page, a reload and a closed tab', async ({ context }) => {
	const page = await open(context)
	await box(page).fill('ring the vet')
	await page.getByRole('link', { name: 'Progress', exact: true }).click()
	await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible()
	await page.getByRole('link', { name: 'Today' }).click()
	await expect(box(page)).toHaveValue('ring the vet')
	await page.reload()
	await expect(box(page)).toHaveValue('ring the vet')

	// Another tab leaves them alone while this one is open, and takes them once it has closed.
	const other = await open(context)
	await other.waitForTimeout(300)
	await expect(box(other)).toHaveValue('')
	await expect(box(page)).toHaveValue('ring the vet')
	await page.close()
	await other.reload()
	await expect(box(other)).toHaveValue('ring the vet')
	await box(other).press('Enter')
	await expect(goal(other, 'Ring the vet')).toBeVisible()
	await other.reload()
	await expect(goal(other, 'Ring the vet')).toHaveCount(1)
	await expect(saved(other)).toBeVisible()
	await expect(box(other)).toHaveValue('')
})

test('delete everything also deletes words left behind', async ({ context }) => {
	const page = await open(context)
	await box(page).fill('ring the vet')
	await page.getByRole('link', { name: 'Progress', exact: true }).click()
	await page.getByRole('button', { name: 'Delete everything' }).click()
	await page.getByRole('button', { name: 'Yes, delete it all' }).click()
	await expect(page).toHaveURL(/:\d+\/$/)
	await expect(saved(page)).toBeVisible()
	expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('vet')
	await expect(box(page)).toHaveValue('')
})

test('a very long paste is all kept, and saves', async ({ page }) => {
	await page.goto('/')
	const lines = Array.from({ length: 70 }, (_, i) => `sort out the shed corner number ${i}`)
	const rambling = Array.from({ length: 300 }, (_, i) => `word${i}`).join(' ')
	await box(page).fill([...lines, rambling, 'post letter last'].join('\n'))
	await box(page).press('Enter')
	await expect(goal(page, 'Post letter last')).toBeVisible()
	await expect(saved(page)).toBeVisible()
	await page.evaluate(() => localStorage.clear())
	await page.reload()
	await expect(goal(page, 'Post letter last')).toBeVisible()
	const list = await page.getByRole('region', { name: /^Everything/ }).textContent()
	for (const word of ['number 0', 'number 69', 'Word0 ', 'word150 ', 'word299'])
		expect(list).toContain(word)
})
