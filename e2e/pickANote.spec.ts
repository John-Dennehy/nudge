import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page, test } from '@playwright/test'
import { add, box, done, leaveChecking } from './tipOut'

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
const names = (page: Page) => notes(page).getByTestId('note-heading').allTextContents()

/** Text at 200%, as set in the browser. */
async function doubleText(page: Page) {
	const browser = await page.context().newCDPSession(page)
	await browser.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
}

async function openWith(page: Page, goals: string[]) {
	await page.goto('/')
	await add(page, goals.join('\n'))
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
	// Every word on every note can be read, however tall that makes it.
	const cutOff = await notes(page)
		.locator('span:not(.sr-only)')
		.evaluateAll((all) => all.filter((words) => words.scrollHeight > words.clientHeight + 1).length)
	expect(cutOff).toBe(0)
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
				await expect(page.getByTestId('done')).toBeVisible()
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

for (const reducedMotion of ['no-preference', 'reduce'] as const) {
	test(`a double tap only starts a note, with motion set to ${reducedMotion}`, async ({ page }) => {
		await page.emulateMedia({ reducedMotion })
		for (const { width, height } of [
			{ width: 390, height: 780 },
			{ width: 393, height: 852 },
			{ width: 412, height: 915 },
		]) {
			await page.setViewportSize({ width, height })
			await page.context().clearCookies()
			await page.goto('/robots.txt')
			await page.evaluate(() => localStorage.clear())
			await openWith(page, SEVEN_GOALS)
			await expect.poll(() => movements(page)).toEqual([])
			// Taps wait for a moment after checking is over.
			await page.waitForTimeout(600)
			const note = await notes(page).last().boundingBox()
			if (!note) throw new Error('No note to tap')
			// Across the note, as any part of it can end up over a button.
			const [x, y] = [note.x + note.width / 2, note.y + note.height / 2]
			await page.mouse.click(x, y)
			await page.waitForTimeout(150)
			await page.mouse.click(x, y)
			await page.mouse.click(note.x + note.width * 0.8, y)
			await page.mouse.click(note.x + note.width * 0.2, y)
			await page.waitForTimeout(700)
			await expect(page.getByTestId('agreed')).toBeVisible()
			await expect(page.getByTestId('done')).toHaveCount(0)
		}
		// On purpose, a moment later, it works.
		await page.getByRole('button', { name: 'Done', exact: true }).click()
		await expect(page.getByTestId('done')).toBeVisible()
	})
}

/** Words that start on one line and end on another. */
const splitWords = (page: Page) =>
	notes(page)
		.getByTestId('note-heading')
		.evaluateAll((headings) =>
			headings.flatMap((heading) => {
				const text = heading.firstChild as Text
				return [...text.data.matchAll(/\S+/g)]
					.filter((word) => {
						const range = document.createRange()
						range.setStart(text, word.index)
						range.setEnd(text, word.index + word[0].length)
						return new Set([...range.getClientRects()].map((r) => Math.round(r.top))).size > 1
					})
					.map((word) => word[0])
			}),
		)

for (const { width, height } of [
	{ width: 320, height: 480 },
	{ width: 390, height: 780 },
]) {
	for (const bigText of [false, true]) {
		test(`no ordinary word is split or cut off on a screen ${width} wide${bigText ? ' with text at 200%' : ''}`, async ({
			page,
			browserName,
		}) => {
			test.skip(bigText && browserName !== 'chromium', 'Only Chromium can set the text size')
			await page.setViewportSize({ width, height })
			if (bigText) await doubleText(page)
			await openWith(page, [
				'ring the dentist',
				'book the car MOT',
				'ask the neighbours about the garden',
			])
			await expectTidy(page, width)
			expect(await splitWords(page)).toEqual([])
			for (const note of await notes(page).all()) {
				const wide = await note.evaluate((element) => (element as HTMLElement).offsetWidth)
				expect(wide).toBeGreaterThan(width * 0.7)
			}
		})
	}
}

test('the first two goals say what they are, not just "two minutes"', async ({ page }) => {
	await openWith(page, ['book the car MOT', 'plan mum’s 70th birthday party'])
	expect((await names(page)).sort()).toEqual(['Book the car MOT', 'Plan mum’s 70th birthday party'])
	await page
		.getByRole('button', { name: /70th birthday party 5 minutes\. Write down who should be there/ })
		.click()
	const doing = page.getByTestId('agreed')
	await expect(doing.getByRole('heading', { name: 'Plan mum’s 70th birthday party' })).toBeFocused()
	await expect(doing).toContainText('Write down who should be there')
})

test('what was just started is all there is on screen, whatever else is waiting', async ({
	page,
}) => {
	await page.setViewportSize({ width: 390, height: 780 })
	await openWith(page, SEVEN_GOALS)
	await notes(page).first().click()
	await page.getByRole('button', { name: 'It failed' }).click()
	await page.goBack()
	await expect(page.getByTestId('failed-line')).toBeVisible()
	await page.waitForTimeout(600)
	const [title = ''] = await names(page)
	await notes(page).first().click()
	const heading = page.getByTestId('agreed').getByRole('heading', { name: title })
	await expect(heading).toBeFocused()
	await expect(heading).toBeInViewport({ ratio: 1 })
	await expect(page.getByRole('button', { name: 'Done', exact: true })).toBeInViewport({ ratio: 1 })
	await expect(page.getByTestId('failed-line')).toHaveCount(0)
	// What failed is asked about later, once nothing's under way.
	await page.waitForTimeout(600)
	await page.getByRole('button', { name: 'Not this time' }).click()
	await expect(page.getByTestId('failed-line')).toHaveCount(0)
	await page.reload()
	await expect(page.getByTestId('failed-line')).toBeVisible()
})

test('goals turned down are not brought up again as due', async ({ page }) => {
	await page.setViewportSize({ width: 390, height: 780 })
	await openWith(page, [
		'ring the dentist today',
		'clean the bathroom next week',
		'find my passport next week',
		'water the plants next week',
	])
	expect(await names(page)).toContain('Ring the dentist')
	await notThese(page).click()
	expect(await names(page)).not.toContain('Ring the dentist')
	await expect(page.getByText(/more due/)).toHaveCount(0)
})

for (const { name, width, height } of SCREENS) {
	test(`"Not these" stays under the finger on ${name}`, async ({ page }) => {
		await page.setViewportSize({ width, height })
		await page.emulateMedia({ reducedMotion: 'reduce' })
		await openWith(page, [...SEVEN_GOALS, LONG_NAMES[0] ?? '', LONG_NAMES[3] ?? ''])
		await page.evaluate(() => window.scrollTo(0, 0))
		await notThese(page).scrollIntoViewIfNeeded()
		const before = await notThese(page).boundingBox()
		for (let deal = 0; deal < 8; deal++) {
			// Pressed where it is, without looking for it again.
			await page.mouse.click((before?.x ?? 0) + 20, (before?.y ?? 0) + 20)
			const after = await notThese(page).boundingBox()
			// Against where it first was, so that tiny shifts can't add up over several deals.
			expect(after?.y).toBeCloseTo(before?.y ?? 0, 0)
			expect(after?.x).toBeCloseTo(before?.x ?? 0, 0)
		}
	})
}

test('a picked note leaves with the others thrown aside, and the start waits for none of it', async ({
	page,
}) => {
	await openWith(page, SEVEN_GOALS)
	await expect.poll(() => movements(page)).toEqual([])
	const picked = notes(page).first()
	const straightAfter = await picked.evaluate((note) => {
		;(note as HTMLElement).click()
		const layer = document.querySelector('[data-leaving]')
		return {
			hasStarted: Boolean(document.querySelector('[data-testid=agreed]')),
			moving: layer?.getAnimations({ subtree: true }).length,
			isOutOfTheWay: layer?.matches('[inert][aria-hidden=true]'),
		}
	})
	expect(straightAfter.hasStarted).toBe(true)
	expect(straightAfter.moving).toBeGreaterThan(1)
	expect(straightAfter.isOutOfTheWay).toBe(true)
	await expect(page.locator('[data-leaving]')).toHaveCount(0)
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
	await expect(box(page)).toBeInViewport()
	await expect(box(page)).toBeFocused()
	await page.keyboard.type('buy stamps')
	await done(page).click()
	await leaveChecking(page).click()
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

	// Nor after a look at Progress, or after starting something and putting it back.
	await page.getByRole('link', { name: 'Progress', exact: true }).click()
	await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible()
	await page.getByRole('link', { name: 'Today' }).click()
	await expect(notes(page).first()).toBeVisible()
	expect(await movements(page)).not.toContain('note-nudge')
	await notes(page).first().click()
	await page.getByRole('button', { name: 'Not this time' }).click()
	expect(await movements(page)).not.toContain('note-nudge')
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
	// Nor when one is picked.
	const leaving = await note.evaluate((element) => {
		;(element as HTMLElement).click()
		return document.querySelectorAll('[data-leaving]').length
	})
	expect(leaving).toBe(0)
	await expect(page.getByTestId('agreed')).toBeVisible()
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
	await page.getByRole('button', { name: 'Not this time' }).click()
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
