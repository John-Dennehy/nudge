import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page, test } from '@playwright/test'
import { add, box, done, leaveChecking, openBox, tipOut } from './tipOut'

/** Words about danger, abuse or grief never become a goal, and are never saved or sent anywhere. */

const list = (page: Page) => page.getByRole('region', { name: /^Everything/ })
const panel = (page: Page) =>
	page.getByRole('region', { name: /not one for a list|a lot to carry/ })

/** Everything the page sends or keeps, to look for words that should be in neither. */
async function watch(page: Page) {
	const sent: string[] = []
	page.on('request', (request) => sent.push(`${request.url()} ${request.postData() ?? ''}`))
	page.on('console', (message) => sent.push(message.text()))
	await page.goto('/')
	return async (isKeptToo = true) => {
		if (!isKeptToo) return sent.join('\n')
		const kept = await page.evaluate(() => JSON.stringify({ ...localStorage, ...sessionStorage }))
		return `${sent.join('\n')}\n${kept}`
	}
}

test('danger brings up someone to talk to, keeps the rest, and saves none of it', async ({
	page,
}) => {
	const everything = await watch(page)
	await tipOut(page, 'I want to die. ring the dentist')
	await expect(panel(page)).toBeFocused()
	await expect(panel(page).getByRole('link', { name: 'Call 116 123' })).toHaveAttribute(
		'href',
		'tel:116123',
	)
	await expect(panel(page)).toContainText('Everything else you wrote is on your list.')
	await expect(list(page).getByRole('listitem')).toHaveCount(1)
	await expect(list(page)).toContainText('Ring the dentist')
	await expect.poll(everything).toContain('ing the dentist')
	expect(await everything()).not.toMatch(/want to die/i)

	// It stays through anything else, until it's closed.
	await openBox(page)
	await expect(box(page)).toHaveValue('')
	await expect(panel(page)).toBeVisible()
	await add(page, 'call mum')
	await expect(list(page).getByRole('listitem')).toHaveCount(2)
	await expect(panel(page)).toBeVisible()
	await panel(page).getByRole('button', { name: 'Close this' }).click()
	await expect(panel(page)).toHaveCount(0)
	await expect(page.getByRole('heading', { name: 'Fancy one of these?' })).toBeFocused()
	expect(await everything()).not.toMatch(/want to die/i)
})

test('it’s still there after a look at Progress, and only in memory', async ({ page }) => {
	const everything = await watch(page)
	await tipOut(page, 'I want to die\nring the dentist')
	await expect(panel(page)).toBeVisible()
	await page.getByRole('link', { name: 'Progress', exact: true }).click()
	await expect(page).toHaveURL(/progress/)
	await page.getByRole('link', { name: 'Today' }).click()
	await expect(panel(page).getByRole('link', { name: 'Call 116 123' })).toBeVisible()
	expect(await everything()).not.toMatch(/want to die/i)
	await panel(page).getByRole('button', { name: 'Close this' }).click()
	await expect(panel(page)).toHaveCount(0)
	await page.getByRole('link', { name: 'Progress', exact: true }).click()
	await page.getByRole('link', { name: 'Today' }).click()
	await expect(page.getByRole('heading', { name: /^Fancy/ })).toBeVisible()
	await expect(panel(page)).toHaveCount(0)
})

test('the panel comes first on the screen, above the notes', async ({ page }) => {
	await page.goto('/')
	await tipOut(page, 'I want to die\nring the dentist')
	await expect(panel(page)).toBeFocused()
	const notes = page.getByRole('list', { name: 'Suggestions' })
	await expect(notes).toContainText('Ring the dentist')
	const top = async (part: Locator) => (await part.boundingBox())?.y ?? 0
	expect(await top(panel(page))).toBeLessThan(await top(notes))
	await expect(panel(page).getByRole('link', { name: 'Call 116 123' })).toBeInViewport()
})

test('it says when other things were left off too, and gives them back', async ({ page }) => {
	await page.goto('/')
	await tipOut(page, 'I want to die\npick up my tablets\nshe needs picking up at 3')
	await expect(panel(page)).toContainText('The rest of what you wrote is on your list.')
	await expect(panel(page)).toContainText('I’ve left a few other things off too.')
	await expect(list(page)).toContainText('She needs picking up at 3')
	await panel(page).getByRole('button', { name: 'Put those back in the box' }).click()
	await expect(box(page)).toHaveValue('pick up my tablets')
	await done(page).click()
	await leaveChecking(page).click()
	await expect(list(page)).toContainText('Pick up my tablets')
})

test('words Nudge took the wrong way go through the second time', async ({ page }) => {
	await page.goto('/')
	await tipOut(page, 'my dad died')
	await expect(panel(page)).toContainText('It doesn’t have to be a job.')
	await panel(page).getByRole('button', { name: 'That’s not what I meant' }).click()
	await expect(panel(page)).toHaveCount(0)
	await expect(box(page)).toHaveValue('my dad died')
	await expect(box(page)).toBeFocused()
	await expect(list(page)).toHaveCount(0)

	await done(page).click()
	await leaveChecking(page).click()
	await expect(panel(page)).toHaveCount(0)
	await expect(list(page)).toContainText('My dad died')
	// It's as ordinary as anything else on the list from then on.
	await page.reload()
	await expect(
		list(page)
			.getByRole('button', { name: /^All done|^Do this/ })
			.first(),
	).toBeVisible()
	await expect(list(page)).not.toContainText('Nudge is leaving')
})

test('a plain statement never goes through, and the panel says what would help', async ({
	page,
}) => {
	await page.goto('/')
	await tipOut(page, 'I want to die')
	await expect(panel(page)).not.toContainText('Try putting it another way.')
	await panel(page).getByRole('button', { name: 'That’s not what I meant' }).click()
	await done(page).click()
	await expect(panel(page)).toContainText('Try putting it another way.')
	await expect(list(page)).toHaveCount(0)
})

test('a goal named like that by an older version is left alone, and can be renamed', async ({
	page,
}) => {
	// Nothing of Nudge runs here, so nothing else writes to the list meanwhile.
	await page.goto('/favicon.svg')
	const at = new Date().toISOString()
	const smart = { specific: 'Ring them', measurable: 'Done', minutes: 10, relevant: null }
	const older = {
		id: 'older',
		at,
		type: 'dumped',
		text: '',
		goals: [
			{
				id: 'g1',
				title: 'Want to end it all',
				parentId: null,
				smart: { ...smart, dueAt: new Date(Date.now() + 864e5).toISOString() },
				card: {
					id: 'c1',
					about: 'relevant',
					question: 'Why does this matter?',
					options: [
						{ id: 'o1', label: 'My health', effect: { kind: 'set', patch: { relevant: 'x' } } },
					],
				},
			},
		],
	}
	await page.evaluate(
		(event) =>
			localStorage.setItem(
				'nudge_journal_v2',
				JSON.stringify({ seq: 0, confirmed: [], pending: [event] }),
			),
		older,
	)
	await page.goto('/')
	await expect(list(page)).toContainText('Want to end it all')
	await expect(page.getByText('Why does this matter?')).toHaveCount(0)
	await expect(list(page)).toContainText('leaving one of these alone, because of its name')
	await list(page).getByRole('button', { name: 'Rename it' }).click()
	await expect(page.getByLabel('What it is')).toBeFocused()
	await page.getByLabel('What it is').fill('End the gym contract')
	await page.getByRole('button', { name: 'Save' }).click()
	await expect(list(page)).not.toContainText('leaving one of these')
})

test('the box keeps what’s in it when there was nothing to add', async ({ page }) => {
	await page.goto('/')
	await tipOut(page, '...')
	await expect(done(page)).toBeEnabled()
	await expect(box(page)).toHaveValue('...')
})

test('changing a goal’s name to something like that isn’t saved either', async ({ page }) => {
	const everything = await watch(page)
	await add(page, 'call mum')
	await list(page)
		.getByRole('button', { name: /^Call mum/ })
		.click()
	const name = page.getByLabel('What it is')
	await name.fill('he hit me again last night')
	await page.getByRole('button', { name: 'Save' }).click()
	await expect(panel(page).getByRole('link', { name: 'Call 0808 2000 247' })).toBeVisible()
	expect(await everything()).not.toMatch(/hit me/)
	await panel(page).getByRole('button', { name: 'That’s not what I meant' }).click()
	await expect(name).toHaveValue('he hit me again last night')
	// Once they say it's ordinary it's kept like anything half typed, but it still goes nowhere.
	expect(await everything(false)).not.toMatch(/hit me/)
})

test('a note on how something went is kept without it', async ({ page }) => {
	const everything = await watch(page)
	await add(page, 'call mum')
	await page.getByRole('list', { name: 'Suggestions' }).getByRole('button').first().click()
	await page.getByTestId('agreed').getByRole('button', { name: 'It failed' }).click()
	await page.waitForTimeout(600)
	await page.getByRole('button', { name: 'It was something else' }).click()
	await page.waitForTimeout(600)
	await page.getByRole('button', { name: 'Say it in my own words' }).click()
	const why = page.getByTestId('why')
	await why.getByRole('textbox').fill('the line was busy. I want to kill myself')
	await why.getByRole('button', { name: 'That’s what it was' }).click()
	await expect(panel(page)).toBeFocused()
	await panel(page).getByRole('button', { name: 'Close this' }).click()
	await expect(why).toHaveCount(0)
	await expect.poll(everything).toContain('the line was busy')
	expect(await everything()).not.toMatch(/kill myself/)
})

test('a note Nudge took the wrong way stays where it was typed, and can be saved', async ({
	page,
}) => {
	const everything = await watch(page)
	await add(page, 'call mum')
	await page.getByRole('list', { name: 'Suggestions' }).getByRole('button').first().click()
	await page.getByTestId('agreed').getByRole('button', { name: 'It failed' }).click()
	await page.waitForTimeout(600)
	await page.getByRole('button', { name: 'It was something else' }).click()
	await page.waitForTimeout(600)
	await page.getByRole('button', { name: 'Say it in my own words' }).click()
	const note = page.getByTestId('why').getByRole('textbox')
	const save = page.getByTestId('why').getByRole('button', { name: 'That’s what it was' })
	await note.fill('she said my nan died')
	await save.click()
	expect(await everything()).not.toMatch(/nan died/)
	await panel(page).getByRole('button', { name: 'That’s not what I meant' }).click()
	await expect(note).toHaveValue('she said my nan died')
	expect(await everything(false)).not.toMatch(/nan died/)
	await save.click()
	await expect(page.getByTestId('why')).toHaveCount(0)
	await expect.poll(everything).toContain('she said my nan died')
})

for (const width of [320, 390, 1366]) {
	for (const colorScheme of ['light', 'dark'] as const) {
		test(`every panel fits and is accessible at ${width} wide in ${colorScheme}`, async ({
			page,
		}) => {
			await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
			await page.setViewportSize({ width, height: 780 })
			await page.goto('/')
			await add(page, 'call mum')
			for (const words of ['I want to die', 'my husband hits me', 'my dad died']) {
				await tipOut(page, words)
				await expect(panel(page)).toBeFocused()
				expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(
					width,
				)
				const { violations } = await new AxeBuilder({ page }).analyze()
				expect(violations.map(({ id, nodes }) => [id, nodes.map(({ html }) => html)])).toEqual([])
			}
		})
	}
}

test('a day on the end doesn’t get words past it, and nothing is saved or sent', async ({
	page,
}) => {
	const everything = await watch(page)
	await tipOut(page, "buy milk\nI'm going to end it on Friday\nring the dentist")
	await expect(panel(page)).toContainText('Everything else you wrote is on your list.')
	await expect(list(page)).toContainText('Buy milk')
	await expect(list(page)).toContainText('Ring the dentist')
	expect(await everything()).not.toMatch(/end it/i)
})

test('two days together don’t hide anything, and the rest is counted right', async ({ page }) => {
	const sent: string[] = []
	page.on('request', (request) => sent.push(request.postData() ?? ''))
	await page.goto('/')
	await tipOut(page, 'buy milk\nI’m going to end it on Friday, 15/01\nring the dentist')
	await expect(page.getByRole('button', { name: 'Close this' })).toBeVisible()
	await expect(page.getByText('Untangled into 2 separate things.')).toBeAttached()
	await expect(page.getByText('a few other things')).toHaveCount(0)
	await expect(page.getByText('Saved', { exact: true })).toBeAttached()
	const kept = await page.evaluate(() => JSON.stringify({ ...localStorage }))
	expect(kept).toContain('Buy milk')
	expect([...sent, kept].join()).not.toContain('end it')
})

test('“That’s not what I meant” gives back every word', async ({ page }) => {
	await page.goto('/')
	await tipOut(page, 'I want it to be over by Friday, the decorating')
	await page.getByRole('button', { name: 'That’s not what I meant' }).click()
	await expect(box(page)).toHaveValue('I want it to be over by Friday, the decorating')
	await done(page).click()
	await leaveChecking(page).click()
	await expect(list(page)).toContainText('the decorating')
})

test('words from the first version’s list bring it up, rather than going quietly', async ({
	page,
}) => {
	await page.goto('/favicon.svg')
	await page.evaluate(() =>
		localStorage.setItem(
			'nudge_tasks_v1',
			JSON.stringify(['I want to die', 'Buy milk'].map((title) => ({ title, state: 'Ideas' }))),
		),
	)
	await page.goto('/')
	await expect(panel(page)).toContainText('It hasn’t been brought over.')
	await expect(list(page)).toContainText('Buy milk')
})

for (const path of ['/', '/progress', '/nothing-here'])
	test(`someone to talk to is a tap away on ${path}, by keyboard and offline`, async ({
		page,
		context,
	}) => {
		await page.goto(path)
		const ask = page.getByRole('contentinfo').getByRole('button', { name: 'Talk to someone' })
		await expect(page.getByRole('contentinfo')).toContainText('Having a really hard time?')
		await page.waitForLoadState('networkidle')
		await context.setOffline(true)
		await ask.focus()
		await page.keyboard.press('Enter')
		const help = page.getByRole('region', { name: 'That sounds really hard.' })
		await expect(help).toBeFocused()
		await expect(help).toBeInViewport()
		await expect(help.getByRole('link', { name: 'Call 116 123' })).toBeVisible()
		await expect(help.getByRole('link', { name: 'Call 0808 2000 247' })).toBeVisible()
		await expect(help).not.toContainText('typed')
		const { violations } = await new AxeBuilder({ page }).include('main').analyze()
		expect(violations).toEqual([])
		await help.getByRole('button', { name: 'Close this' }).press('Enter')
		await expect(help).toHaveCount(0)
		await expect(ask).toBeFocused()
	})
