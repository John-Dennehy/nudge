import { readFileSync } from 'node:fs'
import AxeBuilder from '@axe-core/playwright'
import { type BrowserContext, expect, type Page, test } from '@playwright/test'
import { box, leaveChecking, openBox } from './tipOut'

/**
 * A thought too long, or a dump too big, for the server used to be refused every time, and nothing
 * after it was ever saved (#50). What the screen shows is what has to be saved.
 */

const SERVER_CALLS = '**/_serverFn/**'

const status = (page: Page, text: RegExp) => page.getByRole('status').filter({ hasText: text })
const saved = (page: Page) => status(page, /^Saved$/)
const leftOut = (page: Page) => status(page, /(?:couldn|can)’t be saved/)
const removeButtons = (page: Page) => page.getByRole('button', { name: /^Remove “/ })
const row = (page: Page, title: string) =>
	page
		.locator('div.rounded-2xl')
		.filter({ has: page.getByRole('button', { name: `Remove “${title}”`, exact: true }) })

async function add(page: Page, text: string) {
	await openBox(page)
	await box(page).fill(text)
	await box(page).press('Control+Enter')
	await leaveChecking(page).click()
}

async function expectAccessible(page: Page) {
	const { violations } = await new AxeBuilder({ page }).analyze()
	expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)])).toEqual([])
}

/** Every goal on the list, whole and in order. */
const titles = (page: Page) =>
	removeButtons(page).evaluateAll((buttons) =>
		buttons.map((b) => b.getAttribute('aria-label')?.slice('Remove “'.length, -1)),
	)

/** Makes every save fail, as it did when the server refused the first, until it's called off. */
async function stopSaving(context: BrowserContext) {
	await context.route(SERVER_CALLS, (route) => route.abort())
	return () => context.unroute(SERVER_CALLS)
}

/** Forgets this browser's copy, so that only what the server holds is left to show. */
async function openFromServer(page: Page) {
	await page.goto('about:blank')
	await page.goto('/robots.txt')
	await page.evaluate(() => localStorage.clear())
	await page.goto('/today')
	await expect(saved(page)).toBeVisible()
}

/** Opens Nudge again, waits for it all to save, and checks the server has what was on screen. */
/** With something started, Nudge opens on that, and the list is one step back. */
async function savesAsShown(page: Page, shown: unknown[], { doing = false } = {}) {
	for (const open of [() => page.reload(), () => openFromServer(page)]) {
		await open()
		await expect(saved(page)).toBeVisible()
		if (doing) await page.goBack()
		await expect.poll(() => titles(page)).toEqual(shown)
	}
}

const words = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ')
const thought = `W${words.slice(1)}`
const link = (length: number) => `https://example.com/?id=${'2a1b'.repeat(1000)}`.slice(0, length)
const shelves = Array.from({ length: 18 }, (_, i) => `sort out the garage shelf ${i}`)

for (const [what, text, count] of [
	['a thought of over 200 characters', words, 2],
	['a thought that fills the box', `ring ${'x'.repeat(3995)}`, 1],
	['a dump that makes over 30 goals', shelves.join('\n'), 36],
] as const) {
	// The count includes the first step of each bigger goal.
	test(`${what} saves as shown, and so does what comes after it`, async ({ page }) => {
		await page.goto('/today')
		await expect(saved(page)).toBeVisible()
		await add(page, text)
		await add(page, 'ring the bank')
		await expect(row(page, 'Ring the bank')).toBeVisible()
		await expect(removeButtons(page)).toHaveCount(count + 1)
		const shown = await titles(page)
		await expect(saved(page)).toBeVisible()
		await openFromServer(page)
		expect(await titles(page)).toEqual(shown)
	})
}

test('thoughts of any length stay one goal, and a link stays whole', async ({ page }) => {
	const lengths = [161, 175, 179, 188, 189, 190, 199, 200, 201, 371]
	const typed = lengths.map((length) => `read ${link(length - 5)}`)
	await page.goto('/today')
	await expect(saved(page)).toBeVisible()
	await add(page, typed.join('\n'))
	await expect(removeButtons(page)).toHaveCount(lengths.length)
	await expect(saved(page)).toBeVisible()
	await openFromServer(page)
	expect(await titles(page)).toEqual(typed.map((text) => text.replace('read', 'Read')))
})

test('a very long name is cut short on the list, and whole when tapped', async ({ page }) => {
	await page.goto('/today')
	await expect(saved(page)).toBeVisible()
	const title = `Read ${link(3000)}`
	await add(page, title)
	const name = row(page, title).getByRole('button', { name: /^Read / })
	await expect(name).toHaveText(new RegExp(`^${title.slice(0, 40).replace('?', '\\?')}\\S*… · `))
	await name.click()
	await expect(page.getByRole('textbox', { name: 'What it is' })).toHaveValue(title)
})

test.describe('a list that was stuck', () => {
	test('a long thought that was removed stays removed', async ({ page, context }) => {
		await page.goto('/today')
		await expect(saved(page)).toBeVisible()
		const saveAgain = await stopSaving(context)
		await add(page, words)
		await add(page, 'ring the bank')
		await row(page, thought)
			.getByRole('button', { name: /^Remove/ })
			.first()
			.click()
		await expect(removeButtons(page)).toHaveCount(1)
		await saveAgain()
		await savesAsShown(page, ['Ring the bank'])
	})

	test('a long link that was done stays done', async ({ page, context }) => {
		await page.goto('/today')
		await expect(saved(page)).toBeVisible()
		const saveAgain = await stopSaving(context)
		const title = `Read ${link(300)}`
		await add(page, title)
		await row(page, title).getByRole('button', { name: 'Do this' }).press('Enter')
		await page.getByRole('button', { name: 'Done', exact: true }).press('Enter')
		await expect(page.getByTestId('done')).toBeVisible()
		await page.goBack()
		await expect(removeButtons(page)).toHaveCount(0)
		await saveAgain()
		await savesAsShown(page, [])
	})

	test('a long link that was renamed keeps only its new name', async ({ page, context }) => {
		await page.goto('/today')
		await expect(saved(page)).toBeVisible()
		const saveAgain = await stopSaving(context)
		const title = `Read ${link(300)}`
		await add(page, title)
		const rename = async (from: string, to: string) => {
			await row(page, from).getByRole('button', { name: from }).first().press('Enter')
			await page.getByRole('textbox', { name: 'What it is' }).fill(to)
			await page.getByRole('button', { name: 'Save', exact: true }).press('Enter')
			await expect(row(page, to)).toBeVisible()
		}
		// Still longer than an ordinary goal can be, then short.
		await rename(title, `${title}2a1b`)
		await rename(`${title}2a1b`, 'Read the article')
		await saveAgain()
		await savesAsShown(page, ['Read the article'])
	})

	test('a next step after one with a long word saves, and so do later changes', async ({
		page,
		context,
	}) => {
		await page.goto('/today')
		await expect(saved(page)).toBeVisible()
		const saveAgain = await stopSaving(context)
		await add(page, `sort my ${'x'.repeat(250)} garage`)
		await page.getByRole('button', { name: 'Do this' }).first().press('Enter')
		await page.getByRole('button', { name: 'Done', exact: true }).press('Enter')
		await page.getByRole('button', { name: 'Another little one?' }).press('Enter')
		// The next step comes by itself.
		const step = 'Fill one bag with things to throw away'
		await row(page, step).getByRole('button', { name: 'Do this' }).press('Enter')
		await page.goBack()
		await add(page, 'ring the bank')
		const shown = await titles(page)
		expect(shown).toEqual([`Sort my ${'x'.repeat(250)} garage`, step, 'Ring the bank'])
		await saveAgain()
		await savesAsShown(page, shown, { doing: true })
		await page.goForward()
		await expect(page.getByTestId('agreed')).toContainText(step)
	})
})

/** Unsaved changes as the version before this one left them, each under a key of its own. */
async function leaveWaiting(page: Page, events: object[]) {
	await page.goto('/robots.txt')
	await page.evaluate((list) => {
		for (const [n, event] of list.entries())
			localStorage.setItem(
				`nudge_unsaved_v1:${(event as { id: string }).id}`,
				JSON.stringify({ n: n + 1, event }),
			)
	}, events)
}

const at = new Date().toISOString()
const newGoal = (id: string, title: string) => ({
	id,
	title,
	parentId: null,
	smart: {
		specific: title,
		measurable: "It's done",
		minutes: 5,
		relevant: 'It matters',
		dueAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
	},
	card: null,
})
const dumped = (id: string, goals: object[]) => ({ id, at, type: 'dumped', text: 'typed', goals })
/** No date, so the server can never take it. */
const badGoal = {
	...newGoal('bad-goal', 'Paint the fence'),
	smart: { ...newGoal('', 'x').smart, dueAt: 'someday' },
}

test('a list stuck behind several big changes saves in order, once, in two tabs at once', async ({
	page,
	context,
}) => {
	const many = Array.from({ length: 40 }, (_, i) => newGoal(`many-${i}`, `Post letter ${i}`))
	await leaveWaiting(page, [
		dumped('long', [newGoal('long-goal', words)]),
		dumped('many', many),
		{ id: 'renamed', at, type: 'edited', goalId: 'many-35', title: 'Post the parcel', patch: {} },
		dumped('after', [newGoal('after-goal', 'Ring the bank')]),
	])
	const other = await context.newPage()
	await Promise.all([page.goto('/today'), other.goto('/today')])
	for (const tab of [page, other]) await expect(saved(tab)).toBeVisible()
	await other.close()

	await openFromServer(page)
	const letters = many.map((goal, i) => (i === 35 ? 'Post the parcel' : goal.title))
	expect(await titles(page)).toEqual([words, ...letters, 'Ring the bank'])
	const ids = await page.evaluate(() =>
		JSON.parse(localStorage.getItem('nudge_copy_v3') ?? '{}').confirmed.map(
			(event: { id: string }) => event.id,
		),
	)
	expect(ids).toEqual(['long', 'many', 'renamed', 'after'])
})

for (const [what, goals] of [
	['with a date that isn’t one', [badGoal]],
	[
		'over the most one save can hold',
		[
			{ ...badGoal, smart: newGoal('', 'x').smart },
			...Array.from({ length: 210 }, (_, i) => newGoal(`big-${i}`, `${i}`.padEnd(5000, 'x'))),
		],
	],
] as const) {
	test(`a change ${what} stays on screen, and the rest saves`, async ({ page }) => {
		await leaveWaiting(page, [
			dumped('before', [newGoal('before-goal', 'Buy milk')]),
			dumped('bad', [...goals]),
			dumped('after', [newGoal('after-goal', 'Ring the bank')]),
		])
		await page.goto('/today')
		// Over a megabyte of goals takes a busy computer a while to get through.
		const inTime = { timeout: 15_000 }
		await expect(leftOut(page)).toBeVisible(inTime)
		await page.reload()
		await expect(leftOut(page)).toBeVisible(inTime)
		for (const title of ['Buy milk', 'Paint the fence', 'Ring the bank'])
			await expect(row(page, title)).toHaveCount(1)
		await openFromServer(page)
		expect(await titles(page)).toEqual(['Buy milk', 'Ring the bank'])
	})
}

test('the download has a goal the server refused, online or not', async ({ page, context }) => {
	await leaveWaiting(page, [
		dumped('before', [newGoal('before-goal', 'Buy milk')]),
		dumped('bad', [badGoal]),
		dumped('after', [newGoal('after-goal', 'Ring the bank')]),
	])
	// Progress has no note about it, so this waits for what Nudge logs.
	const turnedDown = page.waitForEvent('console', (m) => m.text().includes('could not save'))
	await page.goto('/progress')
	await turnedDown
	const downloaded = async () => {
		const [download] = await Promise.all([
			page.waitForEvent('download'),
			page.getByRole('button', { name: 'Download everything' }).click(),
		])
		const file = JSON.parse(readFileSync(await download.path(), 'utf8'))
		return file.goals.map((g: { title: string }) => g.title).sort()
	}
	const all = ['Buy milk', 'Paint the fence', 'Ring the bank']
	expect(await downloaded()).toEqual(all)
	await stopSaving(context)
	expect(await downloaded()).toEqual(all)
})

test('a goal that could not be saved is named, once loudly, and can be put right', async ({
	page,
}) => {
	await leaveWaiting(page, [
		dumped('bad', [badGoal]),
		dumped('after', [newGoal('milk', 'Buy milk')]),
	])
	const nothingLost = page.getByText(/still here on this device/)
	await page.goto('/today')
	await expect(leftOut(page)).toHaveText('“Paint the fence” couldn’t be saved.')
	await expect(nothingLost).toBeVisible()
	await expectAccessible(page)
	await page.getByRole('button', { name: 'Try again' }).click()
	await expect(page.getByText('Not this time, sorry.')).toBeVisible()
	await page.getByRole('button', { name: 'OK, got it' }).click()
	await expect(nothingLost).toHaveCount(0)

	// The next visit doesn't raise it afresh, but doesn't hide it either.
	await page.reload()
	await expect(leftOut(page)).toHaveText(/^“Paint the fence” still couldn’t be saved\./)
	await expect(nothingLost).toHaveCount(0)
	await expectAccessible(page)

	// As it suggests: add it again, then remove the one that won't go.
	await add(page, 'paint the garden fence')
	await row(page, 'Paint the fence')
		.getByRole('button', { name: /^Remove/ })
		.click()
	await expect(leftOut(page)).toHaveCount(0)
	await expect(saved(page)).toBeVisible()
	await openFromServer(page)
	expect(await titles(page)).toEqual(expect.arrayContaining(['Buy milk', 'Paint the garden fence']))
	expect(await titles(page)).not.toContain('Paint the fence')
})

test('picking another goal sticks, even if the one before it could not be saved', async ({
	page,
}) => {
	await leaveWaiting(page, [
		dumped('bad', [badGoal]),
		dumped('after', [newGoal('milk', 'Buy milk')]),
		{ id: 'picked', at, type: 'agreed', goalId: 'bad-goal' },
	])
	await page.goto('/today')
	await expect(leftOut(page)).toBeVisible()
	const doing = page.getByTestId('agreed')
	await expect(doing).toContainText('Paint the fence')
	await page.goBack()
	await row(page, 'Buy milk').getByRole('button', { name: 'Do this' }).click()
	await expect(leftOut(page)).toBeVisible()
	await expect(doing).toContainText('Buy milk')
	await page.reload()
	await expect(leftOut(page)).toBeVisible()
	await expect(doing).toContainText('Buy milk')
	await page.goBack()
	await expect(row(page, 'Paint the fence')).toHaveCount(1)
})

for (const { width, height } of [
	{ width: 320, height: 480 },
	{ width: 390, height: 780 },
]) {
	test(`a failed save and the task being done both show on a screen ${width} wide`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height })
		await leaveWaiting(page, [
			dumped('bad', [badGoal]),
			{ id: 'picked', at, type: 'agreed', goalId: 'bad-goal' },
		])
		await page.goto('/today')
		await expect(leftOut(page)).toHaveText('“Paint the fence” couldn’t be saved.')
		await expect(leftOut(page)).toBeInViewport({ ratio: 1 })
		await expect(page.getByRole('button', { name: 'Try again' })).toBeInViewport({ ratio: 1 })
		await expect(
			page.getByTestId('agreed').getByRole('heading', { name: 'Paint the fence' }),
		).toBeInViewport({ ratio: 1 })
	})
}

test('a change from a fast clock saves when Nudge is next looked at', async ({ page }) => {
	// The server takes up to 5 minutes ahead, so this is fine a few seconds from now.
	await page.addInitScript(() => {
		const { now } = Date
		const RealDate = Date
		const ahead = 5 * 60_000 + 4000
		globalThis.Date = class extends RealDate {
			constructor(...args: []) {
				super(...((args.length ? args : [now() + ahead]) as []))
			}
			static now = () => now() + ahead
		} as DateConstructor
	})
	await page.goto('/today')
	await expect(saved(page)).toBeVisible()
	await add(page, 'ring the bank')
	await expect(leftOut(page)).toBeVisible()
	await expect(row(page, 'Ring the bank')).toBeVisible()
	await expect(async () => {
		await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
		await expect(saved(page)).toBeVisible({ timeout: 500 })
	}).toPass()
	await openFromServer(page)
	expect(await titles(page)).toEqual(['Ring the bank'])
})

test('many changes from a clock a day ahead are asked about once at each look, and stay on screen', async ({
	page,
}) => {
	const ahead = new Date(Date.now() + 86_400_000).toISOString()
	const letters = Array.from({ length: 60 }, (_, i) => `Post letter ${i}`)
	await leaveWaiting(page, [
		...letters.map((title, i) => ({
			...dumped(`ahead-${i}`, [newGoal(`letter-${i}`, title)]),
			at: ahead,
		})),
		// Made once the clock was right again.
		dumped('after', [newGoal('milk', 'Buy milk')]),
	])
	await page.goto('/today')
	await expect(leftOut(page)).toBeVisible()
	await expect(removeButtons(page)).toHaveCount(61)

	let saves = 0
	page.on('request', (request) => {
		if (request.url().includes('/_serverFn/') && request.method() === 'POST') saves++
	})
	const answered = page.waitForResponse(
		(r) => r.url().includes('/_serverFn/') && r.request().method() === 'POST',
	)
	await page.evaluate(() => document.dispatchEvent(new Event('visibilitychange')))
	await answered
	// Long enough for any others to follow.
	await page.waitForTimeout(1000)
	expect(saves).toBe(1)
	await expect(leftOut(page)).toBeVisible()
	await expect(removeButtons(page)).toHaveCount(61)
	await openFromServer(page)
	expect(await titles(page)).toEqual(['Buy milk'])
})
