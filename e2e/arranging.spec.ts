import AxeBuilder from '@axe-core/playwright'
import { expect, type Locator, type Page, test } from '@playwright/test'
import { add } from './tipOut'

/** Putting the notes in order: by hand, from the keyboard, and with single taps (ADR 15). */

const GOALS = [
	'text Jo today',
	'ring the dentist',
	'post the parcel',
	'water the plants',
	'buy milk',
	'ring the bank',
	'email the school',
]
const PHONE = { width: 390, height: 780 }
const COMPUTER = { width: 1366, height: 768 }
const TOUCH = { hasTouch: true, isMobile: true }

const board = (page: Page) => page.getByRole('list', { name: 'Suggestions' })
const spots = (page: Page) => board(page).getByRole('listitem')
const names = (page: Page) => board(page).getByTestId('note-heading').allTextContents()
const agreed = (page: Page) => page.getByTestId('agreed')
const changeOrder = (page: Page) => page.getByRole('button', { name: 'Change the order' })
const pageWidth = (page: Page) => page.evaluate(() => document.documentElement.scrollWidth)

/** Slides, the deal and anything else still moving on the board. */
const movements = (page: Page) =>
	board(page).evaluate((list) =>
		list.getAnimations({ subtree: true }).map(({ id }) => id || 'other'),
	)
const isStill = (page: Page) => expect.poll(() => movements(page)).toEqual([])

async function open(page: Page, goals = GOALS) {
	await page.goto('/')
	await add(page, goals.join('\n'))
	await expect(spots(page).first()).toBeVisible()
	await isStill(page)
	// Taps wait for a moment after checking is over.
	await page.waitForTimeout(600)
	await page.evaluate(() => window.scrollTo(0, 0))
}

async function middleOf(spot: Locator) {
	const box = await spot.boundingBox()
	if (!box) throw new Error('Nothing to hold')
	return { x: box.x + box.width / 2, y: box.y + box.height / 2 }
}

/** Picks one up with the mouse and holds it over another, without letting go. */
async function carry(page: Page, from: number, to: number) {
	const start = await middleOf(spots(page).nth(from))
	const end = await middleOf(spots(page).nth(to))
	await page.mouse.move(start.x, start.y)
	await page.mouse.down()
	await page.mouse.move(end.x, end.y, { steps: 12 })
}

/** Real fingers, as far as Chromium goes: the browser decides what's a scroll and what's a tap. */
async function fingers(page: Page) {
	const browser = await page.context().newCDPSession(page)
	const send = (type: string, ...touchPoints: { x: number; y: number; id?: number }[]) =>
		browser.send('Input.dispatchTouchEvent', { type: type as 'touchStart', touchPoints })
	return {
		down: (...at: { x: number; y: number; id?: number }[]) => send('touchStart', ...at),
		up: () => send('touchEnd'),
		takenAway: () => send('touchCancel'),
		async slide(from: { x: number; y: number }, to: { x: number; y: number }, steps = 12) {
			for (let step = 1; step <= steps; step++) {
				const part = step / steps
				await send('touchMove', {
					x: from.x + (to.x - from.x) * part,
					y: from.y + (to.y - from.y) * part,
				})
				await page.waitForTimeout(16)
			}
		},
	}
}
const HOLD = 350

test.describe('with a mouse', () => {
	for (const screen of [PHONE, COMPUTER]) {
		test(`a note goes where it’s dropped, the others make room, and nothing starts, ${screen.width} wide`, async ({
			page,
		}) => {
			await page.setViewportSize(screen)
			await open(page)
			const before = await names(page)
			const last = before.length - 1
			const firstSpot = await spots(page).first().boundingBox()
			await carry(page, last, 0)
			// The first one is already out of the way, while the other is still in hand.
			await expect
				.poll(async () => (await spots(page).first().boundingBox())?.x)
				.not.toBeCloseTo(firstSpot?.x ?? 0, 0)
			expect(await names(page)).toEqual(before)
			await page.mouse.up()
			const after = [before[last], ...before.slice(0, last)]
			await expect.poll(() => names(page)).toEqual(after)
			await isStill(page)
			await expect(agreed(page)).toHaveCount(0)
			const settled = await spots(page).first().boundingBox()
			expect(settled?.x).toBeCloseTo(firstSpot?.x ?? 0, 0)
			expect(settled?.y).toBeCloseTo(firstSpot?.y ?? 0, 0)
			await page.waitForTimeout(200)
			// The very next click is an ordinary one.
			await board(page).getByRole('button').first().click()
			await expect(agreed(page)).toContainText(before[last] ?? '')
		})
	}

	for (const screen of [PHONE, COMPUTER])
		test(`a note in hand is whole right up to the edge, and the page stays put, ${screen.width} wide`, async ({
			page,
		}) => {
			await page.setViewportSize(screen)
			await open(page)
			const { x, y } = await middleOf(spots(page).first())
			await page.mouse.move(x, y)
			await page.mouse.down()
			for (const edge of [screen.width - 4, 4]) {
				await page.mouse.move(edge, y + 20, { steps: 8 })
				// What's cut off can't be pointed at either.
				const isThere = await spots(page)
					.first()
					.evaluate((note, [at, down]) => note.contains(document.elementFromPoint(at, down)), [
						edge,
						y + 20,
					] as const)
				expect(isThere).toBe(true)
				expect(await pageWidth(page)).toBeLessThanOrEqual(screen.width)
				await page.evaluate(() => window.scrollBy(50, 0))
				expect(await page.evaluate(() => window.scrollX)).toBe(0)
			}
			await page.keyboard.press('Escape')
			await page.mouse.up()
		})

	test('each note keeps its colour when it’s moved', async ({ page }) => {
		await page.setViewportSize(PHONE)
		await open(page)
		const colours = async () =>
			Object.fromEntries(
				await board(page)
					.getByRole('button')
					.evaluateAll((notes) =>
						notes.map((note) => [
							note.querySelector('[data-testid=note-heading]')?.textContent,
							getComputedStyle(note).backgroundColor,
						]),
					),
			)
		const before = await colours()
		await carry(page, 0, 2)
		await page.mouse.up()
		await isStill(page)
		expect(await colours()).toEqual(before)
		await page.reload()
		await expect(spots(page).first()).toBeVisible()
		expect(await colours()).toEqual(before)
	})

	test('a wobble is still a click', async ({ page }) => {
		await open(page)
		const { x, y } = await middleOf(spots(page).first())
		await page.mouse.move(x, y)
		await page.mouse.down()
		await page.mouse.move(x + 4, y + 3, { steps: 3 })
		await page.mouse.up()
		await expect(agreed(page)).toBeVisible()
	})

	test('putting it back where it was changes nothing, and doesn’t start it', async ({ page }) => {
		await open(page)
		const before = await names(page)
		const { x, y } = await middleOf(spots(page).first())
		await page.mouse.move(x, y)
		await page.mouse.down()
		await page.mouse.move(x + 60, y + 30, { steps: 6 })
		await page.mouse.move(x + 1, y + 1, { steps: 6 })
		await page.mouse.up()
		await isStill(page)
		await page.waitForTimeout(200)
		expect(await names(page)).toEqual(before)
		await expect(agreed(page)).toHaveCount(0)
	})

	test('Escape puts it back, and letting go after that does nothing', async ({ page }) => {
		await open(page)
		const before = await names(page)
		await carry(page, 0, 2)
		await page.keyboard.press('Escape')
		await isStill(page)
		await page.waitForTimeout(300)
		await page.mouse.up()
		await page.waitForTimeout(200)
		expect(await names(page)).toEqual(before)
		await expect(agreed(page)).toHaveCount(0)
		expect(
			await spots(page)
				.first()
				.evaluate((spot) => spot.style.translate),
		).toBe('')
	})

	test('one that’s finished in another tab while it’s in hand just goes', async ({
		page,
		context,
	}) => {
		await page.setViewportSize(PHONE)
		await open(page)
		const before = await names(page)
		const other = await context.newPage()
		await other.setViewportSize(PHONE)
		await other.goto('/')
		await expect(spots(other).first()).toBeVisible()
		await page.bringToFront()
		await carry(page, 0, 1)
		await other.evaluate(() => {
			const note = document.querySelector<HTMLElement>('[aria-label=Suggestions] button')
			note?.click()
		})
		await other.evaluate(() =>
			[...document.querySelectorAll('button')].find((b) => b.textContent === 'Done')?.click(),
		)
		await expect.poll(() => names(page)).not.toContain(before[0])
		await isStill(page)
		await page.mouse.up()
		await page.waitForTimeout(200)
		await expect(agreed(page)).toHaveCount(0)
		for (const spot of await spots(page).all())
			expect(await spot.evaluate((each) => each.style.translate)).toBe('')
		// And the rest can still be moved.
		const rest = await names(page)
		await carry(page, 1, 0)
		await page.mouse.up()
		await expect.poll(() => names(page)).toEqual([rest[1], rest[0], ...rest.slice(2)])
	})
})

test('the order is there after a reload, and on another device with room for more', async ({
	page,
	browser,
	browserName,
}) => {
	// What links two devices is a secure cookie, and WebKit only keeps those over https.
	test.skip(browserName === 'webkit', 'devices can’t be linked on localhost')
	await page.setViewportSize(PHONE)
	await open(page)
	await carry(page, 2, 0)
	await page.mouse.up()
	const order = await names(page)
	await expect(page.getByRole('banner').getByRole('status')).toHaveText('Saved')
	await page.reload()
	await expect(spots(page).first()).toBeVisible()
	expect(await names(page)).toEqual(order)

	const cookies = await page.context().cookies()
	const computer = await browser.newContext({ viewport: COMPUTER })
	await computer.addCookies(cookies)
	const other = await computer.newPage()
	await other.goto(page.url())
	await expect(spots(other)).toHaveCount(5)
	expect((await names(other)).slice(0, 3)).toEqual(order)
	await computer.close()
})

test('with no connection it works just the same, and is saved once there is one', async ({
	page,
	context,
	browserName,
}) => {
	await page.setViewportSize(PHONE)
	await open(page)
	await expect(page.getByRole('banner').getByRole('status')).toHaveText('Saved')
	await context.setOffline(true)
	const before = await names(page)
	await changeOrder(page).click()
	await page.keyboard.press('ArrowDown')
	const moved = [before[1], before[0], before[2]]
	expect(await names(page)).toEqual(moved)
	await context.setOffline(false)
	await expect(page.getByRole('banner').getByRole('status')).toHaveText('Saved', {
		timeout: 20_000,
	})
	// From the server this time, which WebKit can't ask for its list on localhost.
	if (browserName !== 'webkit') await page.evaluate(() => localStorage.clear())
	await page.reload()
	await expect(spots(page).first()).toBeVisible()
	expect(await names(page)).toEqual(moved)
})

test.describe('with a finger', () => {
	test.skip(
		({ browserName }) => browserName !== 'chromium',
		'Only Chromium can be given real touches',
	)
	test.use({ viewport: PHONE, ...TOUCH })

	test('a swipe that starts on a note scrolls the page, and moves nothing', async ({ page }) => {
		await open(page)
		const before = await names(page)
		const finger = await fingers(page)
		const from = await middleOf(spots(page).nth(1))
		await finger.down(from)
		await finger.slide(from, { x: from.x, y: from.y - 260 })
		await finger.up()
		await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(150)
		await page.waitForTimeout(400)
		expect(await names(page)).toEqual(before)
		await expect(agreed(page)).toHaveCount(0)
	})

	test('resting on a note picks it up, and then the page stays still', async ({ page }) => {
		await open(page)
		const before = await names(page)
		const finger = await fingers(page)
		const from = await middleOf(spots(page).nth(0))
		const to = await middleOf(spots(page).nth(2))
		await finger.down(from)
		await page.waitForTimeout(HOLD)
		await finger.slide(from, to)
		await finger.up()
		await expect.poll(() => names(page)).toEqual([before[1], before[2], before[0]])
		expect(await page.evaluate(() => window.scrollY)).toBe(0)
		await page.waitForTimeout(300)
		await expect(agreed(page)).toHaveCount(0)
	})

	for (const held of [0, 330])
		test(`a tap starts it at once, ${held ? 'even a slow one' : 'if it’s quick'}`, async ({
			page,
		}) => {
			await open(page)
			const finger = await fingers(page)
			await finger.down(await middleOf(spots(page).first()))
			if (held) await page.waitForTimeout(held)
			await finger.up()
			await expect(agreed(page)).toBeVisible()
		})

	for (const [what, interrupt] of [
		['a second finger', 'second'],
		['the phone taking the touch away', 'taken'],
	] as const)
		test(`${what} puts it back`, async ({ page }) => {
			await open(page)
			const before = await names(page)
			const finger = await fingers(page)
			const from = await middleOf(spots(page).nth(0))
			const to = await middleOf(spots(page).nth(2))
			await finger.down({ ...from, id: 0 })
			await page.waitForTimeout(HOLD)
			await finger.slide(from, to)
			if (interrupt === 'second') {
				await finger.down({ ...to, id: 0 }, { x: 40, y: 40, id: 1 })
				await page.waitForTimeout(100)
				await finger.up()
			} else await finger.takenAway()
			await isStill(page)
			await page.waitForTimeout(200)
			expect(await names(page)).toEqual(before)
			await expect(agreed(page)).toHaveCount(0)
			expect(
				await spots(page)
					.first()
					.evaluate((spot) => spot.style.translate),
			).toBe('')
		})

	test('near the edge of the screen the page comes along, so every place can be reached', async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 570 })
		await open(page, [
			'ring the council about the missing recycling bin and ask whether they can bring a new one',
			'ask the neighbours whether they would like the old garden furniture before it all goes',
			'ring the dentist about the appointment that had to be moved because of the train strike',
		])
		const before = await names(page)
		const lowest = await spots(page).last().boundingBox()
		expect((lowest?.y ?? 0) + (lowest?.height ?? 0)).toBeGreaterThan(620)
		const finger = await fingers(page)
		const from = await middleOf(spots(page).nth(0))
		const edge = { x: from.x, y: 560 }
		await finger.down(from)
		await page.waitForTimeout(HOLD)
		await finger.slide(from, edge)
		await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(50)
		await page.waitForTimeout(900)
		await finger.up()
		await expect.poll(async () => (await names(page)).at(-1)).toBe(before[0])
	})
})

test.describe('without dragging', () => {
	test('the arrow keys scroll the page until the order is being changed, even after a drag', async ({
		page,
	}) => {
		await page.setViewportSize({ width: 390, height: 600 })
		await open(page)
		await carry(page, 1, 0)
		await page.mouse.up()
		await isStill(page)
		const before = await names(page)
		await spots(page).first().getByRole('button').focus()
		await page.keyboard.press('ArrowDown')
		await expect.poll(() => page.evaluate(() => window.scrollY)).toBeGreaterThan(20)
		expect(await names(page)).toEqual(before)
	})

	test('the arrow keys move a note while changing the order, keep the keyboard, and are read out', async ({
		page,
	}) => {
		await page.setViewportSize(PHONE)
		await open(page)
		const [a = '', b = '', c = ''] = await names(page)
		await changeOrder(page).click()
		const later = page.getByRole('button', { name: `Move later: ${a}` })
		await expect(later).toBeFocused()
		await page.keyboard.press('ArrowDown')
		expect(await names(page)).toEqual([b, a, c])
		await expect(later).toBeFocused()
		const said = page.locator('p[role=status][aria-live=polite]')
		await expect(said).toHaveText(`“${a}” is now 2 of 3.`)
		await page.keyboard.press('ArrowRight')
		await page.keyboard.press('ArrowDown')
		expect(await names(page)).toEqual([b, c, a])
		await expect(said).toHaveText(`“${a}” is already last.`)
		// Reading order is what's seen: the Tab key goes on from where it is now.
		await page.keyboard.press('Shift+Tab')
		await page.keyboard.press('Shift+Tab')
		await expect(page.getByRole('button', { name: `Move later: ${c}` })).toBeFocused()
	})

	test('dragging still works while changing the order, and never selects the words', async ({
		page,
	}) => {
		await page.setViewportSize(COMPUTER)
		await open(page)
		const before = await names(page)
		await changeOrder(page).click()
		const box = await board(page).getByTestId('note-heading').first().boundingBox()
		const to = await middleOf(spots(page).nth(2))
		await page.mouse.move((box?.x ?? 0) + 4, (box?.y ?? 0) + 12)
		await page.mouse.down()
		await page.mouse.move(to.x, to.y, { steps: 12 })
		expect(await page.evaluate(() => String(getSelection()))).toBe('')
		await page.mouse.up()
		await expect.poll(() => names(page)).not.toEqual(before)
		expect(await page.evaluate(() => String(getSelection()))).toBe('')
	})

	test('single taps do it too, and a hurried second tap never moves the wrong one', async ({
		page,
	}) => {
		await page.setViewportSize(PHONE)
		await open(page)
		const [a = '', b = '', c = ''] = await names(page)
		await changeOrder(page).click()
		const down = page.getByRole('button', { name: `Move later: ${a}` })
		await expect(down).toBeFocused()
		const { x, y } = await middleOf(down)
		await page.mouse.click(x, y)
		await page.mouse.click(x, y)
		// If it's still sliding the second tap is on the same note, which goes on. It's never another one.
		const after = await names(page)
		expect(after.filter((name) => name !== a)).toEqual([b, c])
		expect(after[0]).toBe(b)
		await expect(down).toBeFocused()
		await page.waitForTimeout(600)
		if (after[2] !== a) await down.click()
		expect(await names(page)).toEqual([b, c, a])
		await expect(down).toBeFocused()
		await expect(down).toHaveAttribute('aria-disabled', 'true')
		await page.getByRole('button', { name: 'That’ll do' }).click()
		await expect(changeOrder(page)).toBeFocused()
		await board(page)
			.getByRole('button', { name: new RegExp(a) })
			.click()
		await expect(agreed(page)).toContainText(a)
	})

	test('there’s nothing to put in order with only one', async ({ page }) => {
		await open(page, ['text Jo tomorrow'])
		await expect(changeOrder(page)).toHaveCount(0)
	})

	for (const colorScheme of ['light', 'dark'] as const)
		test(`the arrows pass an accessibility check in ${colorScheme}, and are big enough`, async ({
			page,
		}) => {
			await page.emulateMedia({ colorScheme, reducedMotion: 'reduce' })
			await open(page)
			await changeOrder(page).click()
			const { violations } = await new AxeBuilder({ page }).analyze()
			expect(violations.map(({ id, nodes }) => [id, nodes.map((node) => node.html)])).toEqual([])
			for (const arrow of await board(page).getByRole('button').all()) {
				const box = await arrow.boundingBox()
				expect(Math.min(box?.width ?? 0, box?.height ?? 0)).toBeGreaterThanOrEqual(48)
			}
		})
})

test('with reduced motion the note follows the hand, and everything else is simply there', async ({
	page,
}) => {
	await page.emulateMedia({ reducedMotion: 'reduce' })
	await page.setViewportSize(PHONE)
	await open(page)
	const before = await names(page)
	await carry(page, 2, 0)
	expect(await movements(page)).toEqual([])
	await expect(board(page).getByRole('button').nth(2)).toHaveCSS('scale', 'none')
	await page.mouse.up()
	expect(await movements(page)).toEqual([])
	expect(await names(page)).toEqual([before[2], before[0], before[1]])
})

test('on a phone, every button under the notes is on the first screen', async ({ page }) => {
	await page.setViewportSize(PHONE)
	await open(page, [
		'ring the council about the missing recycling bin and ask whether they can bring a new one',
		'post the parcel',
		'water the plants',
		'buy milk',
	])
	const box = await changeOrder(page).boundingBox()
	expect((box?.y ?? 0) + (box?.height ?? 0)).toBeLessThanOrEqual(PHONE.height)
	expect(box?.height).toBeGreaterThanOrEqual(44)
	const beside = await page.getByRole('button', { name: 'Add something' }).boundingBox()
	expect(beside?.y).toBe(box?.y)
})

for (const [width, height] of [
	[900, 700],
	[1024, 768],
	[1366, 768],
] as const)
	test(`all five notes and the buttons are on the first screen, ${width} by ${height}`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height })
		await open(page)
		await expect(spots(page)).toHaveCount(5)
		await expect(changeOrder(page)).toBeInViewport({ ratio: 1 })
		await expect(spots(page).last()).toBeInViewport({ ratio: 1 })
		expect(await pageWidth(page)).toBeLessThanOrEqual(width)
	})

for (const { width, height } of [
	{ width: 320, height: 568 },
	PHONE,
	{ width: 768, height: 1024 },
	COMPUTER,
])
	for (const isBig of [false, true])
		test(`nothing is cut off or pushed off a screen ${width} wide${isBig ? ' with text at 200%' : ''}`, async ({
			page,
			browserName,
		}) => {
			test.skip(isBig && browserName !== 'chromium', 'Only Chromium can set the text size')
			await page.setViewportSize({ width, height })
			if (isBig) {
				const browser = await page.context().newCDPSession(page)
				await browser.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
			}
			await open(page, [
				'ring the council about the missing recycling bin and ask whether they can bring a new one',
				'post the parcel',
				'water the plants',
				'ring the dentist',
				'buy milk',
			])
			const before = await names(page)
			expect(await pageWidth(page)).toBeLessThanOrEqual(width)
			await changeOrder(page).click()
			await page.keyboard.press('ArrowDown')
			await isStill(page)
			expect(await names(page)).toEqual([before[1], before[0], ...before.slice(2)])
			expect(await pageWidth(page)).toBeLessThanOrEqual(width)
			for (const arrow of await board(page).getByRole('button').all()) {
				const box = await arrow.boundingBox()
				expect(box?.x).toBeGreaterThanOrEqual(0)
				expect((box?.x ?? 0) + (box?.width ?? 0)).toBeLessThanOrEqual(width)
			}
		})
