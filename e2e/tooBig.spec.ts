import { expect, type Page, test } from '@playwright/test'

/**
 * A thought too long, or a dump too big, for the server used to be refused every time, and nothing
 * after it was ever saved.
 */

const box = (page: Page) => page.getByRole('textbox', { name: /on your mind/ })
const goal = (page: Page, title: string) =>
	page.getByRole('button', { name: new RegExp(`^${title} · `) })
const saved = (page: Page) => page.getByRole('status').filter({ hasText: /^Saved$/ })
const heading = (page: Page) => page.getByRole('heading', { name: /^Everything \(/ })

async function add(page: Page, text: string) {
	await box(page).fill(text)
	await box(page).press('Control+Enter')
	await expect(box(page)).toHaveValue('')
}

/** Forgets this browser's copy, so that only what the server holds is left to show. */
async function openFromServer(page: Page) {
	await page.goto('about:blank')
	await page.goto('/robots.txt')
	await page.evaluate(() => localStorage.clear())
	await page.goto('/today')
	await expect(saved(page)).toBeVisible()
}

const words = Array.from({ length: 60 }, (_, i) => `word${i}`).join(' ')
const shelves = Array.from({ length: 18 }, (_, i) => `sort out the garage shelf ${i}`)

for (const [what, text, count] of [
	['a thought of over 200 characters', words, 6],
	['a dump that makes over 30 goals', shelves.join('\n'), 36],
] as const) {
	// The count includes the first step of each bigger goal.
	test(`${what} saves, and so does what comes after it`, async ({ page }) => {
		await page.goto('/today')
		await expect(saved(page)).toBeVisible()
		await add(page, text)
		await add(page, 'ring the bank')
		await expect(goal(page, 'Ring the bank')).toBeVisible()
		await expect(saved(page)).toBeVisible()
		await openFromServer(page)
		await expect(goal(page, 'Ring the bank')).toHaveCount(1)
		await expect(heading(page)).toHaveText(`Everything (${count + 1})`)
	})
}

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
const newGoal = (id: string, title: string, minutes = 5) => ({
	id,
	title,
	parentId: null,
	smart: {
		specific: title,
		measurable: "It's done",
		minutes,
		relevant: 'It matters',
		dueAt: new Date(Date.now() + 7 * 86_400_000).toISOString(),
	},
	card: null,
})
const dumped = (id: string, goals: object[]) => ({ id, at, type: 'dumped', text: 'typed', goals })

test('a list already stuck saves in order, once, and whole', async ({ page, context }) => {
	const many = Array.from({ length: 40 }, (_, i) => newGoal(`many-${i}`, `Post letter ${i}`))
	await leaveWaiting(page, [
		dumped('long', [newGoal('long-goal', words)]),
		dumped('many', many),
		{ id: 'renamed', at, type: 'edited', goalId: 'many-35', title: 'Post the parcel', patch: {} },
		dumped('after', [newGoal('after-goal', 'Ring the bank')]),
	])
	// Two tabs at once, as each will try to mend it.
	const other = await context.newPage()
	await Promise.all([page.goto('/today'), other.goto('/today')])
	for (const tab of [page, other]) await expect(saved(tab)).toBeVisible()
	await other.close()

	await openFromServer(page)
	// Three goals from the long thought, 40 letters and the bank.
	await expect(heading(page)).toHaveText('Everything (44)')
	await expect(goal(page, 'Post the parcel')).toHaveCount(1)
	await expect(goal(page, 'Post letter 35')).toHaveCount(0)
	const events = await page.evaluate(
		() => JSON.parse(localStorage.getItem('nudge_copy_v3') ?? '{}').confirmed,
	)
	expect(events.map((e: { id: string }) => e.id)).toEqual([
		'long',
		'many',
		'many:2',
		'renamed',
		'after',
	])
	const titles = events[0].goals.map((g: { title: string }) => g.title)
	expect(titles.join(' ')).toBe(words)
})

test('a change the server can never take stays on screen, and the rest saves', async ({ page }) => {
	const bad = {
		...newGoal('bad-goal', 'Paint the fence'),
		smart: { ...newGoal('', 'x').smart, dueAt: 'someday' },
	}
	await leaveWaiting(page, [
		dumped('before', [newGoal('before-goal', 'Buy milk')]),
		dumped('bad', [bad]),
		dumped('after', [newGoal('after-goal', 'Ring the bank')]),
	])
	await page.goto('/today')
	await expect(page.getByRole('status').filter({ hasText: /couldn’t be saved/ })).toBeVisible()
	await page.reload()
	await expect(page.getByRole('status').filter({ hasText: /couldn’t be saved/ })).toBeVisible()
	for (const title of ['Buy milk', 'Paint the fence', 'Ring the bank'])
		await expect(goal(page, title)).toHaveCount(1)
	await openFromServer(page)
	await expect(goal(page, 'Buy milk')).toHaveCount(1)
	await expect(goal(page, 'Ring the bank')).toHaveCount(1)
	await expect(goal(page, 'Paint the fence')).toHaveCount(0)
})
