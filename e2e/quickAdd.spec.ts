import { type BrowserContext, expect, type Page, test } from '@playwright/test'
import { expectOneLine, SMALL_PHONE } from './oneLine'

const box = (page: Page) => page.getByRole('textbox', { name: /on your mind/i })
const goal = (page: Page, title: string) =>
	page.getByRole('button', { name: new RegExp(`^${title} · `) })
const saved = (page: Page) => page.getByText('Saved', { exact: true })

async function open(context: BrowserContext) {
	const page = await context.newPage()
	await page.goto('/')
	await expect(saved(page)).toBeVisible()
	return page
}

test('one line and Enter adds one finished goal, and the box is ready for the next', async ({
	page,
}) => {
	await page.goto('/')
	await box(page).click()
	await page.keyboard.type('call Dr. Smith tomorrow')
	await page.keyboard.press('Enter')
	await expect(page.getByText('Added: Call Dr. Smith · 5 min · tomorrow')).toBeVisible()
	await expect(goal(page, 'Call Dr. Smith')).toBeVisible()
	await expect(box(page)).toHaveValue('')
	// Straight on to the next, with no click in between.
	await page.keyboard.type('water the plants')
	await page.keyboard.press('Enter')
	await expect(goal(page, 'Water the plants')).toBeVisible()
	await expect(page.getByRole('heading', { name: 'Everything (2)' })).toBeVisible()
	await expect(page.getByTestId('deck')).toHaveCount(0)
})

test('a messy dump in the same box is split, and the box stays in sight', async ({ page }) => {
	await page.goto('/')
	await box(page).click()
	await page.keyboard.type('call the bank and post the letter')
	await page.keyboard.press('Shift+Enter')
	await page.keyboard.type('- water the plants')
	await page.keyboard.press('Enter')
	await expect(page.getByText('Untangled into 3 separate things.')).toBeVisible()
	for (const title of ['Call the bank', 'Post the letter', 'Water the plants'])
		await expect(goal(page, title)).toBeVisible()

	await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
	await expect(box(page)).toBeInViewport({ ratio: 1 })
	await expect(page.getByRole('heading', { name: 'What next?' })).not.toBeInViewport()
})

test('offline, what is added stays through closing the tab and is saved later', async ({
	context,
}) => {
	const page = await open(context)
	await context.route(/_serverFn/, (route) => route.abort())
	await box(page).fill('call the bank')
	await box(page).press('Enter')
	await expect(goal(page, 'Call the bank')).toBeVisible()
	await expect(page.getByText(/^Offline/)).toBeVisible()
	await page.close()
	await context.unroute(/_serverFn/)

	const again = await open(context)
	await expect(goal(again, 'Call the bank')).toBeVisible()
	await expect(saved(again)).toBeVisible()
	await again.evaluate(() => localStorage.clear())
	await again.reload()
	await expect(goal(again, 'Call the bank')).toBeVisible()
})

test('words not added yet survive another page, a reload and a closed tab', async ({ context }) => {
	const page = await open(context)
	await box(page).fill('ring the vet')
	await page.getByRole('link', { name: 'Progress', exact: true }).click()
	await expect(page.getByRole('heading', { name: 'Progress' })).toBeVisible()
	await page.getByRole('link', { name: 'Today' }).click()
	await expect(box(page)).toHaveValue('ring the vet')
	await page.reload()
	await expect(box(page)).toHaveValue('ring the vet')

	// Another tab leaves them alone while this one is open, and takes them once it has closed.
	const other = await open(context)
	await other.waitForTimeout(300)
	await expect(box(other)).toHaveValue('')
	await expect(box(page)).toHaveValue('ring the vet')
	await page.close()
	await other.reload()
	await expect(box(other)).toHaveValue('ring the vet')
	await box(other).press('Enter')
	await expect(goal(other, 'Ring the vet')).toBeVisible()
	await other.reload()
	await expect(goal(other, 'Ring the vet')).toHaveCount(1)
	await expect(saved(other)).toBeVisible()
	await expect(box(other)).toHaveValue('')
})

test('delete everything also deletes words left behind', async ({ context }) => {
	const page = await open(context)
	await box(page).fill('ring the vet')
	await page.getByRole('link', { name: 'Progress', exact: true }).click()
	await page.getByRole('button', { name: 'Delete everything' }).click()
	await page.getByRole('button', { name: 'Yes, delete it all' }).click()
	await expect(page).toHaveURL(/:\d+\/$/)
	await expect(saved(page)).toBeVisible()
	expect(await page.evaluate(() => JSON.stringify(localStorage))).not.toContain('vet')
	await expect(box(page)).toHaveValue('')
})

test('a very long paste is all kept, and saves', async ({ page }) => {
	await page.goto('/')
	const lines = Array.from({ length: 70 }, (_, i) => `sort out the shed corner number ${i}`)
	const rambling = Array.from({ length: 300 }, (_, i) => `word${i}`).join(' ')
	await box(page).fill([...lines, rambling, 'post letter last'].join('\n'))
	await box(page).press('Enter')
	await expect(goal(page, 'Post letter last')).toBeVisible()
	await expect(saved(page)).toBeVisible()
	await page.evaluate(() => localStorage.clear())
	await page.reload()
	await expect(goal(page, 'Post letter last')).toBeVisible()
	const list = await page.getByRole('region', { name: /^Everything/ }).textContent()
	for (const word of ['number 0', 'number 69', 'Word0 ', 'word150 ', 'word299'])
		expect(list).toContain(word)
})

/** Makes the browser fail while making goals: the `after`th new id from now, and every later one. */
const breakAdding = (page: Page, after: number) =>
	page.evaluate((after) => {
		const working = crypto.randomUUID.bind(crypto)
		let made = 0
		crypto.randomUUID = () => {
			made += 1
			if (made > after) throw new Error('Made to fail')
			return working()
		}
		Object.assign(window, {
			mend: () => {
				crypto.randomUUID = working
			},
		})
	}, after)
const mend = (page: Page) => page.evaluate(() => (window as unknown as { mend(): void }).mend())
const keptWords = (page: Page) =>
	page.evaluate(() =>
		Object.keys(localStorage)
			.filter((key) => key.startsWith('nudge_typed_v1:'))
			.map((key) => JSON.parse(localStorage.getItem(key) ?? '').text),
	)
const sorry = (page: Page) => page.getByText('Not added. Your words are back.')

test('after a failed add the words are back in the box, with a message, and go in once', async ({
	context,
}) => {
	const page = await open(context)
	expect(await page.evaluate(() => 'locks' in navigator)).toBe(true)
	// The first id is for keeping the words. The next is for the goal.
	await breakAdding(page, 1)
	await box(page).fill('ring the vet')
	await box(page).press('Enter')
	await expect(sorry(page)).toBeVisible()
	await expect(box(page)).toHaveValue('ring the vet')
	await expect(goal(page, 'Ring the vet')).toHaveCount(0)
	expect(await keptWords(page)).toEqual(['ring the vet'])

	await page.reload()
	await expect(box(page)).toHaveValue('ring the vet')
	await box(page).press('Enter')
	await expect(goal(page, 'Ring the vet')).toHaveCount(1)
	await expect(sorry(page)).toHaveCount(0)
	await expect(saved(page)).toBeVisible()
	await page.reload()
	await expect(goal(page, 'Ring the vet')).toHaveCount(1)
	await expect(saved(page)).toBeVisible()
	await expect(box(page)).toHaveValue('')
	expect(await keptWords(page)).toEqual([])
})

test('a long dump that fails part way adds nothing, so trying again adds it once', async ({
	context,
}) => {
	const page = await open(context)
	const text = Array.from({ length: 20 }, (_, i) => `post letter number ${i}`).join('\n')
	// Some of its goals have been made by then, and none may be kept.
	await breakAdding(page, 18)
	await box(page).fill(text)
	await box(page).press('Enter')
	await expect(sorry(page)).toBeVisible()
	await expect(box(page)).toHaveValue(text)
	await expect(goal(page, 'Post letter number 0')).toHaveCount(0)
	await mend(page)
	await box(page).press('Enter')
	await expect(page.getByRole('heading', { name: 'Everything (20)' })).toBeVisible()
	await expect(saved(page)).toBeVisible()
	await page.reload()
	await expect(page.getByRole('heading', { name: 'Everything (20)' })).toBeVisible()
	await expect(box(page)).toHaveValue('')
})

/** A hint in an empty box can't be measured like other words, so this compares the widths. */
const hintFits = (page: Page) =>
	box(page).evaluate(async (field: HTMLTextAreaElement) => {
		await document.fonts.ready
		const style = getComputedStyle(field)
		const pen = document.createElement('canvas').getContext('2d')
		if (!pen) throw new Error('No canvas')
		pen.font = style.font
		const space =
			field.clientWidth -
			Number.parseFloat(style.paddingLeft) -
			Number.parseFloat(style.paddingRight)
		return pen.measureText(field.placeholder).width <= space
	})

test('the words around the box fit on one line on a small phone', async ({ context }) => {
	const page = await open(context)
	await page.setViewportSize(SMALL_PHONE)
	await expectOneLine(page.getByText('On your mind?', { exact: true }))
	await expectOneLine(page.getByRole('button', { name: 'Add', exact: true }))
	await expectOneLine(page.getByText('Untangled here. Nothing is sent to an AI.'))
	expect(await hintFits(page)).toBe(true)

	await breakAdding(page, 1)
	await box(page).fill('call the bank today')
	await box(page).press('Enter')
	await expectOneLine(sorry(page))
	await mend(page)
	await box(page).press('Enter')
	await expectOneLine(page.getByText('Added: Call the bank · 5 min · today'))
	expect(await hintFits(page)).toBe(true)

	await box(page).fill(Array.from({ length: 12 }, (_, i) => `post letter ${i}`).join('\n'))
	await box(page).press('Enter')
	await expectOneLine(page.getByText('Untangled into 12 separate things.'))
})

test('with nothing left to pick, saying so takes one line on a small phone', async ({ page }) => {
	await page.setViewportSize(SMALL_PHONE)
	await page.goto('/')
	await box(page).fill('call the bank')
	await box(page).press('Enter')
	await page.getByRole('button', { name: /^Remove/ }).click()
	await expectOneLine(page.getByText('Nothing ready. Add one above.'))
})

for (const width of [320, 390]) {
	test(`with text at 200% on a ${width} wide phone, the box has room and Add is under it`, async ({
		page,
		context,
	}) => {
		await page.setViewportSize({ width, height: 740 })
		const browser = await context.newCDPSession(page)
		await browser.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
		await page.goto('/')
		await box(page).fill(Array.from({ length: 12 }, (_, i) => `post letter ${i}`).join('\n'))
		await box(page).press('Enter')
		await expect(page.getByRole('heading', { name: 'Everything (12)' })).toBeVisible()
		await box(page).fill('call the dentist tomorrow')
		await box(page).press('Enter')
		await expect(page.getByText(/^Added: Call the dentist/)).toBeVisible()

		// Up the list by keyboard, with Add and what was added both under the box.
		await page.getByRole('button', { name: /^Post letter 11 · / }).focus()
		const covered: string[] = []
		for (let i = 0; i < 20; i++) {
			await page.keyboard.press('Shift+Tab')
			const hidden = await page.evaluate(() => {
				const now = document.activeElement
				const form = document.querySelector('[data-quick-add]')
				if (!now || !form || form.contains(now)) throw new Error('Not in the list')
				const under = now.getBoundingClientRect().bottom <= form.getBoundingClientRect().bottom
				return under ? now.textContent : null
			})
			if (hidden !== null) covered.push(hidden)
		}
		expect(covered).toEqual([])

		await box(page).fill('ring the vet')
		const room = await box(page).evaluate((field) => {
			const style = getComputedStyle(field)
			const sides = Number.parseFloat(style.paddingLeft) + Number.parseFloat(style.paddingRight)
			return { inside: field.clientWidth - sides, letter: Number.parseFloat(style.fontSize) }
		})
		expect(room.letter).toBe(36)
		expect(room.inside).toBeGreaterThan(width - 200)
		const field = await box(page).boundingBox()
		const add = await page.getByRole('button', { name: 'Add', exact: true }).boundingBox()
		const panel = await page.locator('[data-quick-add]').boundingBox()
		if (!field || !add || !panel) throw new Error('Nothing to look at')
		expect(add.y).toBeGreaterThanOrEqual(field.y + field.height)
		expect(add.x + add.width).toBeLessThanOrEqual(panel.x + panel.width)
		expect(panel.x + panel.width).toBeLessThanOrEqual(width)
	})
}

/** Tells the page the AI is on. Its server has none, so each call is counted, then fails. */
async function pretendAi(context: BrowserContext) {
	const asked: string[] = []
	await context.route(/_serverFn/, async (route) => {
		const request = route.request()
		if (request.method() === 'GET') {
			const response = await route.fetch()
			const body = await response.text()
			// How the server writes false and true.
			const on = body.replace('{"t":2,"s":3}', '{"t":2,"s":2}')
			expect(on).not.toBe(body)
			return route.fulfill({ response, body: on })
		}
		const body = request.postData() ?? ''
		if (body.includes('"events"')) return route.continue()
		asked.push(body)
		return route.abort()
	})
	return asked
}

test('a dump typed a line at a time makes no AI calls, and the button makes one', async ({
	context,
}) => {
	const asked = await pretendAi(context)
	const page = await open(context)
	await expect(page.getByText(/sent to Google/)).toBeVisible()
	const lines = ['ring the vet', 'post the letter', 'pay the gas bill', 'email Sam', 'buy milk']
	await box(page).click()
	for (const line of lines) {
		await page.keyboard.type(line)
		await page.keyboard.press('Enter')
	}
	await expect(page.getByRole('heading', { name: 'Everything (5)' })).toBeVisible()
	expect(asked).toHaveLength(0)

	await box(page).fill('water the plants\nwash the car')
	await page.getByRole('button', { name: 'Add', exact: true }).click()
	await expect(page.getByRole('heading', { name: 'Everything (7)' })).toBeVisible()
	expect(asked).toHaveLength(1)
	expect(asked[0]).toContain('wash the car')
})

test('with the AI on, adding works without AbortSignal.any, as in older Safari', async ({
	context,
}) => {
	await context.addInitScript(() => {
		Object.assign(AbortSignal, { any: undefined })
	})
	const asked = await pretendAi(context)
	const page = await open(context)
	await box(page).fill('ring the vet')
	await page.getByRole('button', { name: 'Add', exact: true }).click()
	await expect(goal(page, 'Ring the vet')).toHaveCount(1)
	expect(asked).toHaveLength(1)
})

for (const size of [
	{ width: 390, height: 844 },
	{ width: 1366, height: 768 },
]) {
	test.describe(`with a long list at ${size.width}`, () => {
		test.use({ viewport: size })

		test('typing in the box while scrolled down leaves the page where it was', async ({ page }) => {
			await page.goto('/')
			await box(page).fill(Array.from({ length: 30 }, (_, i) => `post letter ${i}`).join('\n'))
			await box(page).press('Enter')
			await expect(page.getByRole('heading', { name: 'Everything (30)' })).toBeVisible()
			await page.evaluate(() => (document.activeElement as HTMLElement).blur())
			await page.evaluate(() => window.scrollTo(0, 1200))
			const scrolled = () => page.evaluate(() => Math.round(window.scrollY))
			await expect.poll(scrolled).toBe(1200)
			// By position, as a person would: Playwright's own click scrolls the page first.
			const at = await box(page).boundingBox()
			if (!at) throw new Error('The box is not on the page')
			await page.mouse.click(at.x + 40, at.y + at.height / 2)
			await expect(box(page)).toBeFocused()
			const places: number[] = [await scrolled()]
			for (const letter of 'ring the vet') {
				await page.keyboard.type(letter)
				// The browser scrolls to the cursor on its next frame.
				await page.evaluate(
					() => new Promise((done) => requestAnimationFrame(() => requestAnimationFrame(done))),
				)
				places.push(await scrolled())
			}
			expect(new Set(places)).toEqual(new Set([1200]))
			await expect(box(page)).toHaveValue('ring the vet')
		})

		for (const [what, long] of [
			['thought', `ponder ${'the old mill road and '.repeat(68)}rest`],
			['link', `https://example.com/${'a'.repeat(3000)}`],
		] as const) {
			test(`after adding a very long ${what}, the box stays small and covers nothing`, async ({
				page,
			}) => {
				await page.goto('/')
				await box(page).fill(Array.from({ length: 12 }, (_, i) => `post letter ${i}`).join('\n'))
				await box(page).press('Enter')
				await expect(page.getByRole('heading', { name: 'Everything (12)' })).toBeVisible()
				await box(page).fill(long)
				await box(page).press('Enter')

				// All of it is there for a screen reader, though only two lines show.
				const status = page.getByRole('status').filter({ hasText: 'Added: ' })
				const added = `Added: ${long.charAt(0).toUpperCase()}${long.slice(1)} · `
				await expect(status).toContainText(added)
				expect(await status.ariaSnapshot()).toContain(added)
				const shown = await status.locator('span').evaluate((line) => ({
					lines: line.clientHeight / Number.parseFloat(getComputedStyle(line).lineHeight),
					tooWide: line.scrollWidth > line.clientWidth,
				}))
				expect(shown).toEqual({ lines: 2, tooWide: false })
				const form = await page.locator('[data-quick-add]').boundingBox()
				expect(form?.height).toBeLessThan(140)

				// Up the list by keyboard: the box never covers what's in focus.
				await page.getByRole('button', { name: /^Post letter 11 · / }).focus()
				const covered: string[] = []
				for (let i = 0; i < 20; i++) {
					await page.keyboard.press('Shift+Tab')
					const hidden = await page.evaluate(() => {
						const now = document.activeElement
						const form = document.querySelector('[data-quick-add]')
						if (!now || !form || form.contains(now)) return null
						const under = now.getBoundingClientRect().bottom <= form.getBoundingClientRect().bottom
						return under ? now.textContent : null
					})
					if (hidden !== null) covered.push(hidden)
				}
				expect(covered).toEqual([])
			})
		}

		for (const [what, lines] of [
			['nothing', 0],
			['a long dump', 12],
		] as const) {
			test(`with ${what} in the box, it never covers what the keyboard is on`, async ({ page }) => {
				await page.goto('/')
				await box(page).fill(Array.from({ length: 12 }, (_, i) => `post letter ${i}`).join('\n'))
				await box(page).press('Enter')
				await expect(page.getByRole('heading', { name: 'Everything (12)' })).toBeVisible()
				await box(page).fill(Array.from({ length: lines }, (_, i) => `half typed ${i}`).join('\n'))
				await page.getByRole('button', { name: /^Post letter 11 · / }).focus()

				const covered: string[] = []
				/** Moves on once. Says if that's in the box, and notes anything the box covers. */
				const move = async (key: string) => {
					await page.keyboard.press(key)
					const stop = await page.evaluate(() => {
						const now = document.activeElement
						const form = document.querySelector('[data-quick-add]')
						if (!now || !form) throw new Error('Nothing to look at')
						const hidden = now.getBoundingClientRect().bottom <= form.getBoundingClientRect().bottom
						return { name: now.textContent ?? '', hidden, inBox: form.contains(now) }
					})
					if (stop.hidden && !stop.inBox) covered.push(`${key}: ${stop.name}`)
					return stop.inBox
				}
				let back = 1
				while (!(await move('Shift+Tab'))) back += 1
				expect(back).toBeGreaterThan(20)
				// From the box down the list again, starting from far below it.
				await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
				while (await move('Tab'));
				for (let i = 0; i < 20; i++) await move('Tab')
				expect(covered).toEqual([])
			})
		}
	})
}

test('words put back after a failed add leave the cursor where it was', async ({ context }) => {
	const asked = await pretendAi(context)
	let fail = () => {}
	const failing = new Promise<void>((resolve) => {
		fail = resolve
	})
	// Holds the AI's answer back, so there's time to type the next thing.
	await context.route(/_serverFn/, async (route) => {
		const request = route.request()
		if (request.method() === 'POST' && !(request.postData() ?? '').includes('"events"'))
			await failing
		return route.fallback()
	})
	const page = await open(context)
	await box(page).fill('ring the vet')
	await page.getByRole('button', { name: 'Add', exact: true }).click()
	await page.keyboard.type('post letter')
	for (let i = 0; i < 'letter'.length; i++) await page.keyboard.press('ArrowLeft')
	await breakAdding(page, 0)
	fail()
	await expect(sorry(page)).toBeVisible()
	await page.keyboard.type('the ')
	await expect(box(page)).toHaveValue('ring the vet\npost the letter')
	expect(asked).toHaveLength(1)
})
