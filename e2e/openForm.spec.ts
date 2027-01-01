import { type BrowserContext, expect, type Page, test } from '@playwright/test'

/** A change from another tab or device that arrives while the form for the same goal is open. */

const list = (page: Page) => page.getByRole('region', { name: /^Everything/ })
const form = (page: Page) => page.getByRole('form', { name: 'Change this goal' })
const left = (page: Page) => page.getByTestId('left-out')
const save = (page: Page) => form(page).getByRole('button', { name: 'Save' }).click()
const openForm = (page: Page) =>
	list(page)
		.getByRole('button', { name: /^Call the plumber/ })
		.click()

async function twoTabs(context: BrowserContext) {
	const here = await context.newPage()
	await here.goto('/')
	await here.getByRole('textbox', { name: /on your mind/ }).fill('call the plumber')
	await here.getByRole('button', { name: 'Untangle it' }).click()
	await expect(here.getByText('Saved', { exact: true })).toBeAttached()
	const other = await context.newPage()
	await other.goto('/')
	await openForm(other)
	await openForm(here)
	return { here, other }
}

test('only what was typed is saved, so nothing newer is written over', async ({ context }) => {
	const { here, other } = await twoTabs(context)
	await here.getByLabel('Done when').fill('The tap has stopped dripping')
	await other.getByLabel('Why it matters').fill('The ceiling is wet')
	await save(other)
	// It follows along in a box nobody typed in.
	await expect(here.getByLabel('Why it matters')).toHaveValue('The ceiling is wet')
	await expect(here.getByLabel('Done when')).toHaveValue('The tap has stopped dripping')
	await save(here)
	await expect(form(here)).toHaveCount(0)
	await openForm(here)
	await expect(here.getByLabel('Why it matters')).toHaveValue('The ceiling is wet')
	await expect(here.getByLabel('Done when')).toHaveValue('The tap has stopped dripping')
})

test('it says when the same box was changed elsewhere', async ({ context }) => {
	const { here, other } = await twoTabs(context)
	await here.getByLabel('Why it matters').fill('Mum asked')
	await other.getByLabel('Why it matters').fill('The ceiling is wet')
	await save(other)
	await expect(form(here)).toContainText(
		'This changed to “The ceiling is wet” while you were typing',
	)
	await expect(here.getByLabel('Why it matters')).toHaveValue('Mum asked')
})

test('it stays open, with its words, when it became another kind of thing', async ({ context }) => {
	const { here, other } = await twoTabs(context)
	await here.getByLabel('Why it matters').fill('The ceiling is wet')
	await here.getByLabel('Minutes').fill('25')
	await form(other).getByText('A bigger job, in small steps').click()
	await save(other)
	await expect(form(here)).toContainText('This became a bigger job on another device or tab.')
	await expect(form(here)).toContainText('A bigger job has no place for “25” (Minutes).')
	await expect(here.getByLabel('Why it matters')).toHaveValue('The ceiling is wet')
	await save(here)
	await expect(form(here)).toHaveCount(0)
	await expect(list(here)).toContainText('A bigger job')
	await openForm(here)
	await expect(here.getByLabel('Why it matters')).toHaveValue('The ceiling is wet')
})

test('what was typed is shown when the thing itself has gone', async ({ context }) => {
	const { here, other } = await twoTabs(context)
	await here.getByLabel('Why it matters').fill('The ceiling is wet')
	await list(other)
		.getByRole('button', { name: /^Remove/ })
		.click()
	await expect(left(here)).toContainText('“Call the plumber” came off your list')
	await expect(left(here)).toContainText('The ceiling is wet')
	// The tab where it was taken off had nothing typed that wasn't meant to go.
	await here.waitForTimeout(600)
	await left(here).getByRole('button', { name: 'Add it again' }).click()
	await openForm(here)
	await expect(here.getByLabel('Why it matters')).toHaveValue('The ceiling is wet')
})

test('taking something off yourself doesn’t ask about what was half typed', async ({ context }) => {
	const { here } = await twoTabs(context)
	await here.getByLabel('Why it matters').fill('The ceiling is wet')
	await list(here)
		.getByRole('button', { name: /^Remove/ })
		.click()
	await expect(list(here)).toHaveCount(0)
	await expect(left(here).getByRole('button')).toHaveCount(0)
})

for (const name of ['Leave it out', 'Add it again'])
	test(`a double tap on “${name}” acts on one of them`, async ({ page }) => {
		const gone = (title: string) => ({
			goalId: null,
			title,
			change: { title, patch: { relevant: `Why ${title}` } },
			instead: { patch: {} },
			nowhere: 'removed',
		})
		await page.goto('/favicon.svg')
		await page.evaluate(
			(all) => localStorage.setItem('nudge_left_out_v1', JSON.stringify(all)),
			['Ring Jo', 'Buy milk', 'Post the card'].map(gone),
		)
		await page.goto('/')
		await expect(left(page)).toContainText('Ring Jo')
		// Taps wait until it has been there for a moment.
		await page.waitForTimeout(600)
		await left(page).getByRole('button', { name }).dblclick()
		await expect(left(page)).toContainText('“Buy milk” came off your list')
		await page.waitForTimeout(600)
		await expect(left(page)).toContainText('“Buy milk” came off your list')
		await expect(left(page)).toContainText('1 more after this')
	})

test('a double tap on the last one doesn’t start the note that moves up', async ({ page }) => {
	await page.goto('/')
	await page.getByRole('textbox', { name: /on your mind/ }).fill('buy milk\ncall mum\nring Jo')
	await page.getByRole('button', { name: 'Untangle it' }).click()
	await expect(page.getByText('Saved', { exact: true })).toBeAttached()
	for (const name of ['Leave it out', 'Add it again']) {
		await page.evaluate(() => {
			const change = { title: 'Post the card', patch: { relevant: 'It’s Jo’s birthday' } }
			const gone = { goalId: null, title: 'Post the card', change, nowhere: 'removed' }
			localStorage.setItem(
				'nudge_left_out_v1',
				JSON.stringify([{ ...gone, instead: { patch: {} } }]),
			)
		})
		await page.reload()
		await expect(left(page)).toContainText('Post the card')
		await page.waitForTimeout(600)
		await left(page).getByRole('button', { name }).dblclick()
		await page.waitForTimeout(600)
		await expect(left(page).getByRole('button')).toHaveCount(0)
		await expect(page.getByTestId('agreed')).toHaveCount(0)
	}
})
