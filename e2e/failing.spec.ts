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
const asked = (page: Page) => page.getByTestId('still-wanted')
/** On the screen, and not only in what's read out. */
const said = (page: Page, words: string) => page.locator('p:not(.sr-only)', { hasText: words })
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

	test('has the call itself ready for anything urgent, and never a message', async ({ page }) => {
		await open(page, 'ring the gas company about a leak on 0800 111 999\ntidy the desk')
		await fail(page, 'Ring the gas company')
		await expect(page.getByRole('heading', { name: 'That one didn’t happen.' })).toBeFocused()
		await expect(failed(page)).not.toContainText(/guess|Good|Next time|message/i)
		await expect(page.getByTestId('failed-note').locator('.torn-left')).toHaveCount(0)
		await expect(failed(page).getByRole('link', { name: 'Call 0800 111 999' })).toHaveAttribute(
			'href',
			'tel:0800111999',
		)
		await expect(failed(page).getByRole('button').first()).toHaveText('Try again now')
		await press(page, 'Try again now')
		await expect(page.getByTestId('agreed')).toContainText('Ring the gas company about a leak')
		await expect(page.getByTestId('agreed').getByRole('link')).toHaveText(/^Call 0800 111 999/)
		await press(page, 'Done')
		await expect(list(page)).toHaveCount(0)
	})

	test('is right for anything when it doesn’t know what something is', async ({ page }) => {
		await open(page, 'take my sertraline\nring mermaids on 0800 111 999\ntidy the desk')
		await fail(page, 'Take my sertraline')
		await expect(page.getByRole('heading', { name: 'That one failed.' })).toBeFocused()
		await expect(failed(page)).toContainText('First go. It happens.')
		await expect(failed(page)).toContainText('I can’t tell why, and that’s fine.')
		const note = page.getByTestId('failed-note')
		await expect(note.locator('.torn-left')).toHaveCount(0)
		expect(await note.locator('> div').evaluate((each) => getComputedStyle(each).rotate)).toBe(
			'-2deg',
		)
		await expect(failed(page)).not.toContainText(/guess|Good|Next time/)
		await expect(failed(page).getByRole('button').first()).toHaveText('Try again now')
		await press(page, 'Same again, another day')
		await shown(page, 'It’s back with the rest.')

		await fail(page, 'Ring mermaids')
		await expect(failed(page).getByRole('link', { name: 'Call 0800 111 999' })).toBeVisible()
		await expect(failed(page)).not.toContainText(/message|guess|Good|Next time/i)
		await press(page, 'Try again now')
		await expect(page.getByTestId('agreed')).toContainText('Ring mermaids')
	})

	test('goes by what was typed, and not only by the shorter name', async ({ page }) => {
		await open(page, 'book the vet to come and put Bella to sleep\ntidy the desk')
		await fail(page, 'Book the vet to come')
		await expect(failed(page)).toContainText('That’s all right. Some things are hard.')
		await expect(failed(page)).not.toContainText('Want to have another go?')
	})

	for (const [words, name, again] of [
		[
			'ring the gas company about a leak on 0800 111 999',
			'about a leak',
			'Keep it for another day',
		],
		['ring mermaids on 0800 111 999', 'Ring mermaids', 'Same again, another day'],
	] as const)
		test(`has room for all of that on the smallest phone: ${words}`, async ({ page }) => {
			await page.emulateMedia({ reducedMotion: 'reduce' })
			await page.setViewportSize({ width: 320, height: 568 })
			await open(page, `${words}\ntidy the desk`)
			await fail(page, words.slice(1, 9))
			await expect(page.getByTestId('failed-note')).toContainText(name)
			for (const each of ['Try again now', again, 'I know why', 'Undo'])
				await expect(button(page, each)).toBeInViewport({ ratio: 1 })
			// On one line, like the button above it.
			expect((await button(page, again).boundingBox())?.height).toBeLessThan(60)
			expect((await new AxeBuilder({ page }).analyze()).violations).toEqual([])
		})

	test('says what a step was for, and goes by that', async ({ page }) => {
		await open(page, 'bury the hamster\ntidy the desk')
		const step = list(page).getByRole('listitem').filter({ hasText: 'Bury the hamster' })
		await step.getByRole('button', { name: 'Do this' }).first().click()
		await aMoment(page)
		await press(page, 'It failed')
		await expect(page.getByTestId('failed-note')).toContainText('Bury the hamster')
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
		['Too big', 'It was too big. There’s another way to do it now.', 'Message the garage'],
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

test('undoing it puts their own words back in the box, through a reload too', async ({ page }) => {
	await open(page, 'ring the garage\ntidy the desk')
	await fail(page, 'Ring the garage')
	await press(page, 'It was something else', 'Say it in my own words')
	await page.getByLabel('In your own words').fill('They were shut')
	await press(page, 'That’s what it was', 'Undo')
	await expect(page.getByTestId('agreed')).toContainText('Ring the garage')
	await page.reload()
	await aMoment(page)
	await press(page, 'It failed', 'It was something else')
	await expect(page.getByLabel('In your own words')).toHaveValue('They were shut')
})

test('words that can’t be stored aren’t, when an undo puts the rest back', async ({ page }) => {
	await open(page, 'ring the garage\ntidy the desk')
	await fail(page, 'Ring the garage')
	await press(page, 'It was something else', 'Say it in my own words')
	await page.getByLabel('In your own words').fill('They were shut. I want to die.')
	await press(page, 'That’s what it was')
	await expect(page.getByRole('link', { name: 'Call 116 123' })).toBeVisible()
	await press(page, 'Close this', 'Undo')
	await page.reload()
	await aMoment(page)
	await press(page, 'It failed', 'It was something else')
	await expect(page.getByLabel('In your own words')).toHaveValue('They were shut.')
	expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toMatch(/want to die/i)
})

test('an undo leaves things alone once the new try is done in another tab', async ({
	page,
	context,
}) => {
	await open(page, 'ring the garage\ntidy the desk')
	await fail(page, 'Ring the garage')
	await press(page, 'Try it that way')
	const other = await context.newPage()
	await other.goto('/')
	await expect(notes(other).first()).toBeVisible()
	await aMoment(other)
	await notes(other).filter({ hasText: 'Message the garage' }).click()
	await aMoment(other)
	await press(other, 'Done')
	await expect(list(page).getByRole('button', { name: /^Message the garage/ })).toHaveCount(0)
	await press(page, 'Undo')
	await expect(
		page.getByText(
			'“Message the garage” was marked done on another device or tab. So Nudge left “Ring the garage” as it is.',
		),
	).toBeVisible()
	await expect(page.getByTestId('agreed')).toHaveCount(0)
	await expect(list(page)).not.toContainText('Ring the garage')
})

test('words they hadn’t finished get a line of their own, and “Not now” hides it', async ({
	page,
	context,
}) => {
	await open(page, 'ring the garage\ntidy the desk')
	await fail(page, 'Ring the garage')
	await press(page, 'It was something else', 'Say it in my own words')
	await page.getByLabel('In your own words').fill('They were shut')
	const other = await context.newPage()
	await other.goto('/')
	await aMoment(other)
	await press(other, 'What next?', 'Let it go')
	await other.close()
	await aMoment(page)
	await page.goBack()
	await aMoment(page)
	// What happened elsewhere comes first, until they look again.
	await page.goto('/')
	await expect(list(page)).toBeVisible()
	await aMoment(page)
	await expect(failedLine(page)).toContainText('You’d started saying why “Ring the garage” failed.')
	await press(page, 'Finish it')
	await expect(page.getByLabel('In your own words')).toHaveValue('They were shut')
	await page.goBack()
	await aMoment(page)
	await press(page, 'Not now')
	await expect(failedLine(page)).toHaveCount(0)
	await page.reload()
	await expect(list(page)).toBeVisible()
	await expect(failedLine(page)).toHaveCount(0)
})

test('a title that’s never said back stays off every failing screen', async ({ page }) => {
	const at = new Date(Date.now() - 60_000).toISOString()
	const goal = (id: string, title: string, parentId: string | null = null) => ({
		id,
		title,
		parentId,
		smart: {
			specific: 'Ring them',
			measurable: 'Done',
			minutes: 10,
			relevant: null,
			dueAt: new Date(Date.now() - 1000).toISOString(),
		},
		card: null,
		kind: 'task',
	})
	const smart = (each: ReturnType<typeof goal>) => ({
		...each,
		smart: { ...each.smart, relevant: 'It helps' },
	})
	const dumped = {
		id: 'd',
		at,
		type: 'dumped',
		text: '',
		goals: [
			smart(goal('g1', 'Want to end it all')),
			smart(goal('g2', 'Want to end it all soon')),
			smart(goal('g3', 'A small step', 'g2')),
			smart(goal('g4', 'Want to end it all today')),
		],
	}
	const finished = (goalId: string) => ({
		...{ id: `f${goalId}`, at, type: 'finished', goalId },
		...{ outcome: 'failed', auto: false, cause: 'never-started' },
	})
	for (const screen of [null, 'failed', 'why'] as const)
		for (const about of ['g1', 'g3']) {
			await page.goto('/favicon.svg')
			await page.evaluate(
				([pending, kept]) => {
					localStorage.clear()
					localStorage.setItem(
						'nudge_journal_v2',
						JSON.stringify({ seq: 0, confirmed: [], pending }),
					)
					sessionStorage.setItem('nudge_tab_v1', 'tab')
					localStorage.setItem('nudge_half_typed_v1:tab', JSON.stringify(kept))
				},
				[
					[dumped, finished('g1'), finished('g3')],
					{
						...{ screen, about, leftAt: Date.now() },
						justDid: { goalId: about, did: [`f${about}`], at: Date.now(), steps: [], forms: {} },
						lookingBack: { [about]: { reflection: { note: 'Half a thought' } } },
					},
				] as const,
			)
			await page.goto('/')
			await expect(page.getByRole('main')).toContainText(/Today so far|What got in the way/)
			await aMoment(page)
			for (const part of [failed(page), failedLine(page), page.getByTestId('still-wanted')])
				await expect(part).toHaveCount(0)
			for (const part of await page.getByTestId('why').or(page.getByRole('status')).all())
				expect(await part.textContent()).not.toMatch(/end it all/i)
			const undo = page.locator('[data-slip]')
			if (await undo.count()) expect(await undo.textContent()).not.toMatch(/end it all/i)
		}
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
		await shown(page, 'They’re off your list.')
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
		await asked(page).getByRole('button', { name: 'Yes, keep it' }).click()
		await expect(page.getByTestId('still-wanted')).toHaveCount(0)
		await expect(list(page)).toContainText('Move the blue box')
	})

	test('asks that about one thing a day at most, and takes “Not now” for an answer', async ({
		page,
	}) => {
		await open(page, 'move the blue box\nmove the red box\nmove the green box', 47)
		for (const daysAgo of [42, 32, 17]) await openAgain(page, daysAgo)
		for (const [daysAgo, answer] of [
			[1, 'Not now'],
			[0, 'Yes, keep it'],
		] as const) {
			await openAgain(page, daysAgo)
			await expect(asked(page)).toHaveCount(1)
			await asked(page).getByRole('button', { name: answer }).click()
			await expect(asked(page)).toHaveCount(0)
			await page.reload()
			await expect(list(page)).toBeVisible()
			await expect(asked(page)).toHaveCount(0)
		}
	})

	test('says how many came back when an undo can’t bring back all of them', async ({
		page,
		context,
	}) => {
		await open(page, 'ring the garage today\nbuy milk today\ntidy the desk', 2)
		await openAgain(page)
		await press(page, 'Keep them')
		const other = await context.newPage()
		await other.goto('/')
		await expect(notes(other).first()).toBeVisible()
		await aMoment(other)
		await notes(other).filter({ hasText: 'Buy milk' }).first().click()
		await aMoment(other)
		await press(other, 'Done')
		await expect(list(page).getByRole('button', { name: /^Buy milk/ })).toHaveCount(0)
		await press(page, 'Undo')
		await expect(said(page, '1 of 2 are back.')).toBeVisible()
	})

	test('says so when something comes back with a new day', async ({ page }) => {
		await open(page, 'ring the garage today\ntidy the desk', 2)
		await openAgain(page)
		await press(page, 'What next?', 'Let it go', 'Undo')
		await expect(
			said(page, '“Ring the garage” is back. Its day had gone by, so Nudge has guessed a new one.'),
		).toBeVisible()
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
			await expect(button(page, 'Make it smaller')).toHaveCount(0)
			for (const name of ['Same again, another day', 'I know why', 'Undo'])
				await expect(button(page, name)).toBeInViewport({ ratio: 1 })
			const wide = await page.evaluate(() => document.documentElement.scrollWidth)
			expect(wide).toBeLessThanOrEqual(width)
		})
