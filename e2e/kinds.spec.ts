import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page, test } from '@playwright/test'
import { add as addNow } from './tipOut'

/** Quick tasks, bigger jobs and long-term goals: seeing what Nudge made of them, and changing it. */

async function add(page: Page, text: string) {
	await page.goto('/')
	await addNow(page, text)
	await expect(page.getByRole('heading', { name: /^Everything/ })).toBeVisible()
}

const notes = (page: Page) => page.getByRole('list', { name: 'Suggestions' })
const list = (page: Page) => page.getByRole('region', { name: /^Everything/ })
const form = (page: Page) => page.getByRole('form', { name: 'Change this goal' })
const pick = (within: Locator, kind: string) => within.getByText(kind, { exact: true }).click()
const save = (page: Page) => form(page).getByRole('button', { name: 'Save' }).click()

test('a long-term goal is kept in the list, and only its step is offered', async ({ page }) => {
	await add(page, 'get fit')
	await expect(notes(page)).toContainText('Go once round the block')
	await expect(list(page).getByRole('button', { name: 'Get fit', exact: true })).toBeVisible()
	await expect(list(page)).toContainText('A long-term goal. Nudge will ask if you still want it')
	await expect(page.getByText(/SMART/)).toHaveCount(0)
})

test('the guesses are marked, and one you change is yours', async ({ page }) => {
	await add(page, 'get fit')
	await list(page).getByRole('button', { name: 'Get fit', exact: true }).click()
	const sign = form(page).getByLabel('You’ll know you’re there when')
	await expect(sign).toHaveAccessibleDescription('Nudge’s guess')
	await expect(form(page).getByLabel('Why it matters')).toHaveAccessibleDescription(
		'Nudge isn’t sure',
	)
	await expect(form(page).getByLabel('Minutes')).toHaveCount(0)
	await sign.fill('I can run for the bus')
	await save(page)
	await expect(form(page)).toHaveCount(0)

	await page.reload()
	await list(page).getByRole('button', { name: 'Get fit', exact: true }).click()
	await expect(sign).toHaveValue('I can run for the bus')
	await expect(sign).toHaveAccessibleDescription('')
})

test('Nudge can be told it got the kind wrong, either way', async ({ page }) => {
	await add(page, 'sing in the choir')
	await list(page)
		.getByRole('button', { name: /^Sing in the choir/ })
		.click()
	await pick(form(page), 'A long-term goal')
	await save(page)
	await expect(list(page)).toContainText('A long-term goal. Nudge will ask')
	await expect(notes(page).getByRole('listitem')).toHaveCount(1)
	// The goal is only named as what the step is for.
	await expect(notes(page).getByTestId('note-heading')).not.toHaveText('Sing in the choir')

	await list(page).getByRole('button', { name: 'Sing in the choir', exact: true }).click()
	await pick(form(page), 'A quick task')
	await save(page)
	await expect(notes(page)).toContainText('Sing in the choir')
	await expect(list(page).getByRole('listitem')).toHaveCount(1)
})

test('what was typed comes along to another kind, and what can’t is said first', async ({
	page,
}) => {
	await add(page, 'sing in the choir')
	await list(page)
		.getByRole('button', { name: /^Sing in the choir/ })
		.click()
	await pick(form(page), 'A quick task')
	await save(page)
	await list(page)
		.getByRole('button', { name: /^Sing in the choir/ })
		.click()
	await form(page).getByLabel('Why it matters').fill('I miss singing')
	await form(page).getByLabel('Done when').fill('I have sung one song')
	await form(page).getByLabel('Minutes').fill('45')
	await pick(form(page), 'A long-term goal')
	await expect(form(page).getByLabel('Why it matters')).toHaveValue('I miss singing')
	await expect(form(page)).toContainText(
		'Anything you told it yourself stays, apart from “Minutes”, which a long-term goal doesn’t have.',
	)
	await save(page)
	await list(page).getByRole('button', { name: 'Sing in the choir', exact: true }).click()
	await expect(form(page).getByLabel('Why it matters')).toHaveValue('I miss singing')
	await expect(form(page).getByLabel('You’ll know you’re there when')).toHaveValue(
		'I have sung one song',
	)
})

test('the keyboard carries on from the goal’s name after a change', async ({ page }) => {
	await add(page, 'sing in the choir')
	const name = list(page).getByRole('button', { name: /^Sing in the choir/ })
	await name.click()
	await form(page).getByLabel('Why it matters').fill('I miss singing')
	await save(page)
	await expect(name).toBeFocused()
	// Another kind is a new goal underneath, in the same place.
	await name.click()
	await pick(form(page), 'A long-term goal')
	await save(page)
	await expect(name).toBeFocused()
})

test('a few days away is never a pile of failures', async ({ page }) => {
	const now = Date.now()
	await page.clock.setSystemTime(now - 5 * 24 * 60 * 60 * 1000)
	await add(page, 'call mum\ntext Jo\nemail Sam\nget fit')
	await page.clock.setSystemTime(now)
	await page.reload()
	const feedback = page.getByTestId('feedback')
	await expect(feedback).toHaveCount(1)
	await expect(feedback).not.toContainText('more after this')
	const wentBy = page.getByTestId('went-by')
	await expect(wentBy).toContainText('didn’t happen in time. That’s fine.')
	// The offer outlasts the one that's looked at, and the visit.
	await feedback.getByRole('button', { name: 'Skip the questions' }).click()
	await expect(feedback).toHaveCount(0)
	await page.reload()
	await wentBy.getByRole('button', { name: /^Put (them|it) back on my list$/ }).click()
	await expect(wentBy).toHaveCount(0)
	// The ones that went by, the one just looked at, and a new step for getting fit.
	await expect(notes(page).getByRole('listitem').first()).toBeVisible()
	for (const who of ['all mum', 'ext Jo', 'mail Sam']) await expect(list(page)).toContainText(who)
})

test('what went by is offered on every visit until it’s let go', async ({ page }) => {
	const now = Date.now()
	const day = 24 * 60 * 60 * 1000
	await page.clock.setSystemTime(now - 8 * day)
	await add(
		page,
		'call the plumber\nbuy milk\npay the gas bill in 3 days\nget fit\nsort the garage',
	)
	const wentBy = page.getByTestId('went-by')
	for (const ago of [6, 4, 2]) {
		await page.clock.setSystemTime(now - ago * day)
		await page.reload()
		await expect(wentBy).toBeVisible()
	}
	await expect(wentBy).toContainText('“Call the plumber”')
	await expect(wentBy).toContainText('“Buy milk”')
	await expect(wentBy).toContainText('“Pay the gas bill”')
	await wentBy.getByRole('button', { name: 'Let them go' }).click()
	await expect(wentBy).toHaveCount(0)
	await page.reload()
	await expect(list(page)).toBeVisible()
	await expect(wentBy).toHaveCount(0)
})

test('something resting is mentioned, and comes back before a day they gave', async ({ page }) => {
	const now = Date.now()
	const day = 24 * 60 * 60 * 1000
	await page.clock.setSystemTime(now)
	await add(page, 'sort out my passport in 20 days')
	for (const later of [5, 10, 15]) {
		await page.clock.setSystemTime(now + later * day)
		await page.reload()
		await expect(list(page)).toBeVisible()
	}
	const nothing = page.getByRole('region', { name: 'Nothing to pick just now.' })
	await expect(nothing).toContainText('“Sort out my passport” is having a rest.')

	await page.clock.setSystemTime(now + 19.5 * day)
	await page.reload()
	await expect(notes(page).getByRole('listitem')).toHaveCount(1)
	await expect(nothing).toHaveCount(0)
})

test('a miss fails the step, never the goal, and another way in is ready', async ({ page }) => {
	await add(page, 'get fit')
	await notes(page).getByRole('button').first().click()
	await page.getByTestId('agreed').getByRole('button', { name: 'Failed' }).click()
	const feedback = page.getByTestId('feedback')
	await expect(feedback).toContainText('There’s another way in')
	await expect(feedback.getByRole('checkbox')).toHaveCount(0)
	await feedback.getByRole('button', { name: 'Skip the questions' }).click()
	await expect(list(page).getByRole('button', { name: 'Get fit', exact: true })).toBeVisible()
	await expect(notes(page).getByRole('listitem')).toHaveCount(1)
	await expect(notes(page)).not.toContainText('Go once round the block')

	await page.getByRole('link', { name: 'Progress', exact: true }).click()
	await expect(page.getByText('Go once round the block, for “Get fit”')).toBeVisible()
})

test('only the person says a long-term goal is reached', async ({ page }) => {
	await add(page, 'get fit')
	await list(page)
		.getByRole('button', { name: /^I’ve got there/ })
		.click()
	await expect(list(page)).toHaveCount(0)
	await page.getByRole('link', { name: 'Progress', exact: true }).click()
	await expect(page.getByText('1 thing done')).toBeVisible()
})

test('after a few weeks it asks once if you still want it, with an easy yes', async ({ page }) => {
	const now = Date.now()
	await page.clock.setSystemTime(now - 30 * 24 * 60 * 60 * 1000)
	await add(page, 'get fit')
	await expect(list(page).getByText('Still want this?')).toHaveCount(0)
	await page.clock.setSystemTime(now)
	await page.reload()
	await expect(list(page).getByText('Still want this?')).toBeVisible()
	await list(page).getByRole('button', { name: 'Yes, keep it' }).click()
	await expect(list(page).getByText('Still want this?')).toHaveCount(0)
	await expect(list(page).getByRole('button', { name: 'Get fit', exact: true })).toBeFocused()
})

test('a day Nudge guessed says maybe, and is never one of "more due today"', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 780 })
	await add(page, ['mum', 'dad', 'Jo', 'Sam', 'Priya'].map((who) => `call ${who}`).join('\n'))
	await expect(
		list(page).getByRole('button', { name: /^Call mum · 5 min · maybe (today|tomorrow)$/ }),
	).toBeVisible()
	await expect(page.getByText(/more due/)).toHaveCount(0)
	await expect(notes(page)).not.toContainText(/due/i)
})

for (const width of [320, 390]) {
	test(`with text at 200%, changing a goal fits at ${width} wide`, async ({ page }) => {
		const browser = await page.context().newCDPSession(page)
		await browser.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
		await page.setViewportSize({ width, height: 780 })
		await add(page, 'get fit')
		await list(page).getByRole('button', { name: 'Get fit', exact: true }).click()
		await expect(form(page)).toBeVisible()
		expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
			width,
		)
	})
}

for (const width of [320, 390, 1366]) {
	for (const colorScheme of ['light', 'dark'] as const) {
		test(`changing each kind fits and is accessible at ${width} wide in ${colorScheme}`, async ({
			page,
		}) => {
			await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
			await page.setViewportSize({ width, height: 780 })
			await add(page, 'get fit\nsort the garage\ncall mum')
			for (const name of ['Get fit', /^Sort the garage/, /^Call mum/])
				await list(page).getByRole('button', { name, exact: true }).click()
			await expect(form(page)).toHaveCount(3)
			expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
				width,
			)
			const { violations } = await new AxeBuilder({ page }).analyze()
			expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([])
		})
	}
}

for (const [answer, isOver] of [
	['That’s all of it', true],
	['There’s more to do', false],
] as const)
	test(`once every known step is done, “${answer}” is theirs to say`, async ({ page }) => {
		const at = new Date().toISOString()
		const smart = { specific: 'Open the hatch', measurable: 'It’s tidy', minutes: 5 }
		const goal = (id: string, title: string, parentId: string | null) => ({
			id,
			title,
			parentId,
			smart: { ...smart, relevant: 'It helps', dueAt: new Date(Date.now() + 3e8).toISOString() },
			card: null,
		})
		const option = (id: string, label: string, effect: object) => ({ id, label, effect })
		const options = [
			option('o1', "That's all of it", { kind: 'complete' }),
			option('o2', 'Sweep it out', { kind: 'step', title: 'Sweep it out', minutes: 5 }),
		]
		const question = 'Is that all of “Sort the loft”?'
		const goals = [goal('big', 'Sort the loft', null), goal('step', 'Open the hatch', 'big')]
		const pending = [
			{ id: 'e1', at, type: 'dumped', text: '', goals },
			{ id: 'e2', at, type: 'removed', goalId: 'step' },
			{
				id: 'e3',
				at,
				type: 'asked',
				goalId: 'big',
				card: { id: 'c', about: 'next', question, options },
			},
		]
		await page.goto('/favicon.svg')
		await page.evaluate(
			(copy) => localStorage.setItem('nudge_journal_v2', copy),
			JSON.stringify({ seq: 0, confirmed: [], pending }),
		)
		await page.goto('/')
		// It waits to be asked, rather than getting in the way.
		await page.getByRole('button', { name: question }).click()
		await expect(page.getByRole('heading', { name: 'Is that all of it?' })).toBeFocused()
		await page.waitForTimeout(600)
		await page.getByRole('button', { name: answer }).click()
		if (isOver) {
			await expect(page.getByTestId('done')).toContainText(
				'All of “Sort the loft”. The whole thing.',
			)
			await page.waitForTimeout(600)
			await page.getByRole('button', { name: 'That’ll do for now' }).click()
			await page.getByRole('button', { name: 'Back to my notes' }).click()
		}
		await expect(page.getByRole('button', { name: question })).toHaveCount(0)
		if (isOver) await expect(list(page)).toHaveCount(0)
		else await expect(list(page)).toContainText('Sweep it out')
	})

test('a half-written note on how something went is there after a reload', async ({ page }) => {
	await add(page, 'call mum')
	await notes(page).getByRole('button').first().click()
	await page.getByTestId('agreed').getByRole('button', { name: 'Failed' }).click()
	const feedback = page.getByTestId('feedback')
	await feedback.getByRole('group').first().getByText('Yes').click()
	await feedback.getByRole('textbox').fill('the line was busy')
	await page.reload()
	await expect(feedback.getByRole('textbox')).toHaveValue('the line was busy')
	await expect(feedback.getByRole('radio', { name: 'Yes' }).first()).toBeChecked()
})
