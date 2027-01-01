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

test('putting a box back to what it first said is saved, when it has changed since', async ({
	context,
}) => {
	const { here, other } = await twoTabs(context)
	const first = await here.getByLabel('Minutes').inputValue()
	await other.getByLabel('Minutes').fill('40')
	await save(other)
	await expect(here.getByLabel('Minutes')).toHaveValue('40')
	await here.getByLabel('Minutes').fill(first)
	await save(here)
	await expect(form(here)).toHaveCount(0)
	await expect(list(here)).toContainText(`${first} min`)
})

const remove = (page: Page) =>
	list(page)
		.getByRole('button', { name: /^Remove/ })
		.click()

test('every word stays in the form when the thing itself has gone', async ({ context }) => {
	const { here, other } = await twoTabs(context)
	await here.getByLabel('Why it matters').fill('I can’t cope')
	await here.getByLabel('Done when').fill('The tap has stopped dripping')
	await here.getByLabel('Minutes').fill('0')
	await remove(other)
	await expect(form(here)).toContainText(
		'This has come off your list. What you typed is still here.',
	)
	const again = form(here).getByRole('button', { name: 'Add it again' })
	const areAllThere = async () => {
		await expect(here.getByLabel('Why it matters')).toHaveValue('I can’t cope')
		await expect(here.getByLabel('Done when')).toHaveValue('The tap has stopped dripping')
	}
	await areAllThere()
	await expect(here.getByLabel('Minutes')).toHaveValue('0')
	// Whatever stops it being saved, they're all still there.
	await again.click()
	await areAllThere()
	await here.getByLabel('Minutes').fill('20')
	await again.click()
	await expect(here.getByRole('button', { name: 'Close this' })).toBeVisible()
	await here.getByRole('button', { name: 'Close this' }).click()
	await areAllThere()
	await here.getByLabel('Why it matters').fill('The ceiling is wet')
	await again.click()
	await expect(form(here)).toHaveCount(0)
	await openForm(here)
	await expect(here.getByLabel('Why it matters')).toHaveValue('The ceiling is wet')
	await expect(here.getByLabel('Done when')).toHaveValue('The tap has stopped dripping')
	await expect(here.getByLabel('Minutes')).toHaveValue('20')
})

const aDay = (ahead: number) => {
	const day = new Date()
	day.setDate(day.getDate() + ahead)
	return day.toLocaleDateString('en-CA')
}
const again = (page: Page) => form(page).getByRole('button', { name: 'Add it again' })

test('adding it again keeps everything they ever gave it', async ({ context }) => {
	const { here, other } = await twoTabs(context)
	await here.getByLabel('Why it matters').fill('Mum asked me to')
	await here.getByLabel('Minutes').fill('45')
	await here.getByLabel('Done by').fill(aDay(40))
	await save(here)
	await openForm(here)
	await here.getByLabel('Done when').fill('The tap is dry')
	await remove(other)
	await expect(form(here)).toContainText('What you typed is still here.')
	// A day that has been is never swapped for a guess.
	await here.getByLabel('Done by').fill(aDay(-1))
	await again(here).click()
	await expect(form(here).getByRole('alert')).toHaveText('Pick today or a later day.')
	await expect(here.getByLabel('Done when')).toHaveValue('The tap is dry')
	await here.getByLabel('Done by').fill(aDay(40))
	await again(here).click()
	await expect(form(here)).toHaveCount(0)
	await openForm(here)
	await expect(here.getByLabel('Done when')).toHaveValue('The tap is dry')
	await expect(here.getByLabel('Why it matters')).toHaveValue('Mum asked me to')
	await expect(here.getByLabel('Minutes')).toHaveValue('45')
	await expect(here.getByLabel('Done by')).toHaveValue(aDay(40))
})

for (const [how, leave] of [
	[
		'going to another page',
		async (page: Page) => {
			await page
				.getByRole('link', { name: /^Progress/ })
				.first()
				.click()
			await expect(list(page)).toHaveCount(0)
			await page
				.getByRole('link', { name: /^Today/ })
				.first()
				.click()
		},
	],
	['reloading', (page: Page) => page.reload()],
] as const)
	test(`${how} keeps the words of something that’s gone`, async ({ context }) => {
		const { here, other } = await twoTabs(context)
		await here.getByLabel('Done when').fill('The tap is dry')
		await here.getByLabel('Why it matters').fill('I can’t cope')
		await remove(other)
		await expect(form(here)).toContainText('What you typed is still here.')
		// Its name doesn't close it.
		await openForm(here)
		await expect(here.getByLabel('Done when')).toHaveValue('The tap is dry')
		await leave(here)
		await expect(left(here)).toContainText('“Call the plumber” came off your list')
		await expect(left(here)).toContainText('The tap is dry')
		// Words that aren't for a list are never saved.
		expect(await here.evaluate(() => JSON.stringify(localStorage))).not.toContain('cope')
		await here.waitForTimeout(600)
		await left(here).getByRole('button', { name: 'Add it again' }).click()
		await expect(left(here).getByRole('button')).toHaveCount(0)
		await openForm(here)
		await expect(here.getByLabel('Done when')).toHaveValue('The tap is dry')
	})

test('leaving out what was typed closes the form for good', async ({ context }) => {
	const { here, other } = await twoTabs(context)
	await here.getByLabel('Why it matters').fill('The ceiling is wet')
	await remove(other)
	await form(here).getByRole('button', { name: 'Leave it out' }).click()
	await expect(list(here)).toHaveCount(0)
})

for (const [how, button] of [
	['saved', 'Save'],
	['dropped', 'Cancel'],
] as const)
	test(`nothing is said to be left out once it was ${how}`, async ({ context }) => {
		const { here, other } = await twoTabs(context)
		await here.getByLabel('Why it matters').fill('The ceiling is wet')
		await form(other).getByText('A bigger job, in small steps').click()
		await save(other)
		await expect(form(here)).toContainText('This became a bigger job')
		await form(here).getByRole('button', { name: button }).click()
		await expect(form(here)).toHaveCount(0)
		await list(here)
			.getByRole('button', { name: /^All done/ })
			.click()
		await expect(list(here)).toHaveCount(0)
		await expect(left(here).getByRole('button')).toHaveCount(0)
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

test('the left out box is only for words that aren’t on the list', async ({ page }) => {
	const leftOut = (relevant: string) => ({
		goalId: null,
		title: 'Call the plumber',
		change: { title: 'Call the plumber', patch: { relevant } },
		instead: { patch: {} },
		nowhere: 'removed',
	})
	const put = (relevant: string) =>
		page.evaluate(
			(left) => localStorage.setItem('nudge_left_out_v1', JSON.stringify([left])),
			leftOut(relevant),
		)
	await page.goto('/')
	await page.getByRole('textbox', { name: /on your mind/ }).fill('call the plumber')
	await page.getByRole('button', { name: 'Untangle it' }).click()
	await openForm(page)
	await page.getByLabel('Why it matters').fill('The ceiling is wet')
	await save(page)
	await expect(page.getByText('Saved', { exact: true })).toBeAttached()
	await put('Mum asked')
	await page.reload()
	await expect(left(page)).toContainText('Mum asked')
	await expect(left(page)).not.toContainText('What it is')
	await put('The ceiling is wet')
	await page.reload()
	await expect(list(page)).toBeVisible()
	await expect(left(page).getByRole('button')).toHaveCount(0)
	// It doesn't come back later, when that goes too.
	await remove(page)
	await expect(list(page)).toHaveCount(0)
	await expect(left(page).getByRole('button')).toHaveCount(0)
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
