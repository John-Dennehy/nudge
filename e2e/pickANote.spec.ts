import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page, test } from '@playwright/test'

/** The screen for picking what to do: a few scattered notes, in the look from docs/design. */

const SCREENS = [
	{ name: 'a very small screen', width: 320, height: 480, notes: 2 },
	{ name: 'a phone', width: 390, height: 780, notes: 3 },
	{ name: 'a computer', width: 1366, height: 768, notes: 5 },
]

const SEVEN_GOALS = [
	'text Jo today',
	'ring the dentist',
	'post the parcel',
	'water the plants',
	'buy milk',
	'ring the bank',
	'email the school',
]
const LONG_NAMES = [
	'ring the council about the missing recycling bin and ask whether they can bring a new one',
	`read https://example.com/${'averylongaddress'.repeat(12)}`,
	'ask the neighbours whether they would like the old garden furniture before it all goes',
	'ring the dentist about the appointment that had to be moved because of the train strike',
	'post the parcel with the shoes that were too small back to the shop before the month ends',
]

/** Longer than anyone would type, but a pasted address can be. */
const HUGE_NAMES = [
	`read https://example.com/${'averylongaddress'.repeat(80)}`,
	`ring ${'x'.repeat(3900)}`,
	`sort out tax-${'y'.repeat(1500)}`,
]

const pageWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth)

const notes = (page: Page) => page.getByRole('list', { name: 'Suggestions' }).getByRole('button')
const notThese = (page: Page) => page.getByRole('button', { name: 'Not these' })
const names = (page: Page) => notes(page).getByTestId('note-title').allTextContents()

/** Text at 200%, as set in the browser. */
async function doubleText(page: Page) {
	const browser = await page.context().newCDPSession(page)
	await browser.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
}

async function openWith(page: Page, goals: string[]) {
	await page.goto('/')
	await page.getByRole('textbox', { name: /on your mind/ }).fill(goals.join('\n'))
	await page.getByRole('button', { name: 'Untangle it' }).click()
	await expect(notes(page).first()).toBeVisible()
}

/** Every movement on the notes that is running or still to come. */
const movements = (page: Page) =>
	page
		.getByRole('list', { name: 'Suggestions' })
		.evaluate((list) =>
			list
				.getAnimations({ subtree: true })
				.map((animation) => (animation as CSSAnimation).animationName ?? 'transition'),
		)

/** The four corners of a tilted note, where they really are. */
const corners = (note: Locator) =>
	note.evaluate((element) => {
		const box = element.getBoundingClientRect()
		const middle = { x: box.x + box.width / 2, y: box.y + box.height / 2 }
		const tilt = (Number.parseFloat(getComputedStyle(element).rotate) * Math.PI) / 180
		const { offsetWidth: width, offsetHeight: height } = element as HTMLElement
		return [
			[-1, -1],
			[1, -1],
			[1, 1],
			[-1, 1],
		].map(([across = 0, down = 0]) => {
			const x = (across * width) / 2
			const y = (down * height) / 2
			return {
				x: middle.x + x * Math.cos(tilt) - y * Math.sin(tilt),
				y: middle.y + x * Math.sin(tilt) + y * Math.cos(tilt),
			}
		})
	})

type Corners = Awaited<ReturnType<typeof corners>>

/** Two straight-sided shapes are apart if some side of one has all of the other beyond it. */
function areApart(one: Corners, other: Corners): boolean {
	return [one, other].some((shape) =>
		shape.some((from, i) => {
			const to = shape[(i + 1) % shape.length] ?? from
			const beyond = (point: { x: number; y: number }) =>
				(point.x - from.x) * (to.y - from.y) - (point.y - from.y) * (to.x - from.x)
			const across = (points: Corners) => points.map(beyond)
			return (
				Math.min(...across(one)) >= Math.max(...across(other)) ||
				Math.min(...across(other)) >= Math.max(...across(one))
			)
		}),
	)
}

async function expectTidy(page: Page, width: number) {
	await page.evaluate(() => document.fonts.ready)
	await expect.poll(() => movements(page)).toEqual([])
	expect(await pageWidth(page)).toBeLessThanOrEqual(width)
	const shapes = await Promise.all((await notes(page).all()).map(corners))
	for (const [i, shape] of shapes.entries()) {
		for (const { x } of shape) {
			expect(x).toBeGreaterThanOrEqual(0)
			expect(x).toBeLessThanOrEqual(width)
		}
		for (const other of shapes.slice(i + 1)) expect(areApart(shape, other)).toBe(true)
	}
	const wordsPokingOut = await notes(page).evaluateAll(
		(buttons) => buttons.filter((button) => button.scrollWidth > button.clientWidth).length,
	)
	expect(wordsPokingOut).toBe(0)
}

for (const { name, width, height, notes: howMany } of SCREENS) {
	test.describe(`on ${name}`, () => {
		test.use({ viewport: { width, height } })

		test(`${howMany} notes are offered, tidily`, async ({ page }) => {
			await openWith(page, SEVEN_GOALS)
			await expect(page.getByRole('heading', { name: 'Fancy one of these?' })).toBeVisible()
			await expect(notes(page)).toHaveCount(howMany)
			await expectTidy(page, width)
		})

		for (const bigText of [false, true]) {
			test(`long names stay on their notes${bigText ? ' with text at 200%' : ''}`, async ({
				page,
				browserName,
			}) => {
				test.skip(bigText && browserName !== 'chromium', 'Only Chromium can set the text size')
				if (bigText) await doubleText(page)
				await openWith(page, LONG_NAMES)
				await expectTidy(page, width)
			})

			test(`no name is long enough to widen any screen${bigText ? ' with text at 200%' : ''}`, async ({
				page,
				browserName,
			}) => {
				test.skip(bigText && browserName !== 'chromium', 'Only Chromium can set the text size')
				if (bigText) await doubleText(page)
				await openWith(page, HUGE_NAMES)
				await expectTidy(page, width)
				await notes(page).last().click()
				await expect(page.getByTestId('agreed')).toBeVisible()
				expect(await pageWidth(page)).toBeLessThanOrEqual(width)
				await page.getByRole('button', { name: 'Done', exact: true }).click()
				await expect(page.getByTestId('feedback')).toBeVisible()
				expect(await pageWidth(page)).toBeLessThanOrEqual(width)
				await page.goto('/progress')
				await expect(page.getByRole('heading', { name: 'Recently' })).toBeVisible()
				expect(await pageWidth(page)).toBeLessThanOrEqual(width)
			})
		}

		test('the only goal is offered by itself, with nothing to swap it for', async ({ page }) => {
			await openWith(page, ['text Jo tomorrow'])
			await expect(notes(page)).toHaveCount(1)
			await expect(page.getByRole('heading', { name: 'Fancy this one?' })).toBeVisible()
			await expect(notThese(page)).toHaveCount(0)
			await expectTidy(page, width)
			// The ways on from here are right under it, not at the far end of the screen.
			const note = await notes(page).boundingBox()
			const fullList = await page.getByRole('link', { name: 'Full list' }).boundingBox()
			expect((fullList?.y ?? 0) - ((note?.y ?? 0) + (note?.height ?? 0))).toBeLessThan(80)
		})
	})
}

test('on a very small screen, two notes and "Not these" fit without scrolling', async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 480 })
	await openWith(page, [
		'reply to the school email today',
		'book the dentist',
		'post the parcel',
		'buy milk',
	])
	await page.evaluate(() => window.scrollTo(0, 0))
	await expect.poll(() => movements(page)).toEqual([])
	await expect(notes(page)).toHaveCount(2)
	for (const part of [notes(page).first(), notes(page).last(), notThese(page)])
		await expect(part).toBeInViewport({ ratio: 1 })
})

test('more due today than fit: they take every note, and a line leads to the rest', async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 780 })
	const urgent = ['mum', 'dad', 'Jo', 'Sam', 'Priya'].map((who) => `call ${who} today`)
	await openWith(page, ['write the report next week', ...urgent, 'tidy the desk next week'])
	await expect(notes(page)).toHaveCount(3)
	for (const title of await names(page)) expect(title).toMatch(/^Call /)
	await page.getByRole('link', { name: '2 more due today' }).click()
	await expect(page.getByRole('heading', { name: /^Everything/ })).toBeInViewport()
})

test('"Saved" shows in the header for a moment after a change, and takes up no room', async ({
	page,
}) => {
	await openWith(page, SEVEN_GOALS)
	const saved = page.getByRole('banner').getByRole('status')
	await expect(saved).toHaveText('Saved')
	await expect(saved).toHaveCSS('opacity', '1')
	const heading = page.getByRole('heading', { name: 'Fancy one of these?' })
	const before = await heading.boundingBox()
	await expect(saved).toHaveCSS('opacity', '0')
	expect(await heading.boundingBox()).toEqual(before)
	// Just opening Nudge again changes nothing, so there is nothing to say.
	await page.reload()
	await expect(saved).toHaveText('Saved')
	await expect(saved).toHaveCSS('opacity', '0')
})

test('tapping a note starts it straight away, and shows it', async ({ page }) => {
	await openWith(page, SEVEN_GOALS)
	const [title = ''] = await names(page)
	await notes(page).first().click()
	const doing = page.getByTestId('agreed')
	const heading = doing.getByRole('heading', { name: title })
	await expect(heading).toBeInViewport()
	await expect(heading).toBeFocused()
	await expect(notes(page)).toHaveCount(0)
})

test('"Not these" deals different ones, then brings the first ones round again', async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 780 })
	await openWith(page, SEVEN_GOALS)
	const first = await names(page)
	const seen = new Set(first)
	for (const howMany of [3, 1]) {
		await notThese(page).click()
		await expect(notes(page)).toHaveCount(howMany)
		for (const title of await names(page)) {
			expect(seen).not.toContain(title)
			seen.add(title)
		}
	}
	expect(seen.size).toBe(SEVEN_GOALS.length)
	await notThese(page).click()
	await expect(notes(page)).toHaveCount(3)
	expect(await names(page)).toEqual(first)
})

test('the full list, and adding something, are each one tap away', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 780 })
	await openWith(page, SEVEN_GOALS)
	const list = page.getByRole('heading', { name: 'Everything (7)' })
	await expect(list).not.toBeInViewport()
	await page.getByRole('link', { name: 'Full list' }).click()
	await expect(list).toBeInViewport()

	await page.evaluate(() => window.scrollTo(0, 0))
	await page.getByRole('button', { name: 'Add something' }).click()
	const box = page.getByRole('textbox', { name: /on your mind/ })
	await expect(box).toBeInViewport()
	await expect(box).toBeFocused()
	await page.keyboard.type('buy stamps')
	await page.getByRole('button', { name: 'Untangle it' }).click()
	await expect(page.getByRole('heading', { name: 'Everything (8)' })).toBeVisible()
})

test('the notes are dealt in, one gives a single nudge, then all is still', async ({ page }) => {
	await openWith(page, SEVEN_GOALS)
	const moving = await movements(page)
	expect(moving).toContain('note-deal')
	expect(moving.filter((movement) => movement === 'note-nudge')).toHaveLength(1)
	await expect.poll(() => movements(page)).toEqual([])

	// The next ones are dealt in too, but nothing nudges twice.
	await notThese(page).click()
	expect(await movements(page)).not.toContain('note-nudge')
	await expect.poll(() => movements(page)).toEqual([])
})

test('with reduced motion, nothing moves', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' })
	await openWith(page, SEVEN_GOALS)
	expect(await movements(page)).toEqual([])
	await notThese(page).click()
	expect(await movements(page)).toEqual([])
	const note = notes(page).first()
	await note.hover()
	await expect(note).toHaveCSS('scale', 'none')
	expect(await movements(page)).toEqual([])
})

test('a note works from the keyboard, and shows where you are', async ({ page }) => {
	await page.emulateMedia({ reducedMotion: 'reduce' })
	await openWith(page, SEVEN_GOALS)
	await notThese(page).focus()
	await page.keyboard.press('Shift+Tab')
	const last = notes(page).last()
	await expect(last).toBeFocused()
	await expect(last).toHaveCSS('outline-style', 'solid')
	await expect(last).toHaveCSS('outline-width', '4px')
	await page.keyboard.press('Enter')
	await expect(page.getByTestId('agreed')).toBeInViewport()
})

test('pressing shows, even with reduced motion, and everything is big enough to tap', async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: 'reduce' })
	await openWith(page, SEVEN_GOALS)
	const note = notes(page).first()
	await note.hover()
	const lifted = await note.evaluate((element) => getComputedStyle(element).boxShadow)
	await page.mouse.down()
	await expect(note).not.toHaveCSS('box-shadow', lifted)
	await expect(note).toHaveCSS('scale', 'none')
	await page.mouse.move(0, 0)
	await page.mouse.up()
	const fullList = page.getByRole('link', { name: 'Full list' })
	const addSomething = page.getByRole('button', { name: 'Add something' })
	for (const target of [note, notThese(page), fullList, addSomething]) {
		const box = await target.boundingBox()
		expect(box?.height).toBeGreaterThanOrEqual(48)
		expect(box?.width).toBeGreaterThanOrEqual(48)
	}
})

test('putting a goal back carries on from the notes', async ({ page }) => {
	await openWith(page, SEVEN_GOALS)
	await notes(page).first().click()
	await page.getByRole('button', { name: 'Put it back for now' }).click()
	await expect(page.getByRole('heading', { name: 'Fancy one of these?' })).toBeFocused()
	await expect(notes(page).first()).toBeVisible()
})

for (const colorScheme of ['light', 'dark'] as const) {
	test(`the notes pass an accessibility check in ${colorScheme}`, async ({ page }) => {
		await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
		await openWith(page, SEVEN_GOALS)
		const { violations } = await new AxeBuilder({ page }).analyze()
		expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)])).toEqual([])
	})
}
