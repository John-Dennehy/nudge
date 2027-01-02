import { expect, type Locator, type Page, test } from '@playwright/test'
import { add, tipOut } from './tipOut'

/** Text at 200%, as set in the browser. */
async function doubleText(page: Page) {
	const browser = await page.context().newCDPSession(page)
	await browser.send('Page.setFontSizes', { fontSizes: { standard: 32 } })
}

/** The places the words of the menu and the name take up, and the width of the page. */
const readTop = (page: Page) =>
	page.locator('header').evaluate(async (header) => {
		await document.fonts.ready
		const words = (link: Element) => {
			const range = document.createRange()
			range.selectNodeContents(link)
			const { left, right, top, bottom } = range.getBoundingClientRect()
			return { left, right, top, bottom }
		}
		return { links: [...header.querySelectorAll('a')].map(words), width: window.innerWidth }
	})

for (const width of [320, 355, 390, 540, 600, 640, 768]) {
	test(`with text at 200%, the menu never covers the name at ${width} wide`, async ({ page }) => {
		await page.setViewportSize({ width, height: 740 })
		await doubleText(page)
		await page.goto('/progress')
		await expect(page.getByRole('link', { name: 'Progress' })).toBeVisible()
		const { links, width: room } = await readTop(page)
		expect(links).toHaveLength(3)
		for (const [i, a] of links.entries()) {
			expect(a.left).toBeGreaterThanOrEqual(0)
			expect(a.right).toBeLessThanOrEqual(room)
			for (const b of links.slice(i + 1)) {
				const apart =
					a.right <= b.left || b.right <= a.left || a.bottom <= b.top || b.bottom <= a.top
				expect(apart).toBe(true)
			}
		}
	})
}

test('at normal text size on a small phone, the name and the menu share one line', async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 640 })
	await page.goto('/progress')
	await expect(page.getByRole('link', { name: 'Progress' })).toBeVisible()
	const { links } = await readTop(page)
	const middles = links.map((link) => (link.top + link.bottom) / 2)
	expect(Math.max(...middles) - Math.min(...middles)).toBeLessThan(5)
})

for (const width of [320, 330, 335, 360]) {
	test(`with text at 200%, the "Progress" heading fits the screen at ${width} wide`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 740 })
		await doubleText(page)
		await page.goto('/progress')
		const heading = page.getByRole('heading', { name: 'Progress', exact: true })
		await expect(heading).toBeVisible()
		const { left, right, loaded } = await heading.evaluate(async (h1) => {
			await document.fonts.ready
			const range = document.createRange()
			range.selectNodeContents(h1)
			const { left, right } = range.getBoundingClientRect()
			return { left, right, loaded: [...document.fonts].some((f) => f.status === 'loaded') }
		})
		// Other lettering can be wider than Nudge's own.
		test.skip(!loaded, 'Nudge’s own lettering did not load')
		expect(left).toBeGreaterThanOrEqual(0)
		expect(right).toBeLessThanOrEqual(width)
	})
}

for (const width of [320, 340, 355, 390]) {
	test(`with text at 200%, nothing pokes out of "Your space" at ${width} wide`, async ({
		page,
	}) => {
		await page.setViewportSize({ width, height: 740 })
		await doubleText(page)
		await page.goto('/progress')
		const panel = page.getByRole('region', { name: 'Your space' })
		const pokingOut = () =>
			panel.evaluate(async (section) => {
				await document.fonts.ready
				const edge = section.getBoundingClientRect()
				if (edge.right > window.innerWidth || edge.left < 0) return ['the panel itself']
				return [...section.querySelectorAll('button, input, h2, h3, p, label')]
					.filter((part) => {
						const range = document.createRange()
						range.selectNodeContents(part)
						const right = Math.max(
							part.getBoundingClientRect().right,
							range.getBoundingClientRect().right,
						)
						return right > edge.right
					})
					.map((part) => part.textContent)
			})
		const start = panel.getByRole('button', { name: 'Delete everything' })
		await expect(start).toBeVisible()
		expect(await pokingOut()).toEqual([])
		await start.click()
		await expect(panel.getByRole('button', { name: 'Yes, delete it all' })).toBeVisible()
		expect(await pokingOut()).toEqual([])
	})
}

test('with text at 200% on a small phone, what failed never pushes the first note off the screen', async ({
	page,
}) => {
	await page.setViewportSize({ width: 320, height: 640 })
	await doubleText(page)
	await page.clock.setSystemTime(Date.now() - 2 * 24 * 60 * 60_000)
	await page.goto('/')
	await add(page, 'ring the garage today\ntidy the desk')
	const note = page.getByRole('list', { name: 'Suggestions' }).getByRole('button').first()
	await expect(note).toBeVisible()
	await page.clock.setSystemTime(Date.now())
	await page.reload()
	await expect(page.getByTestId('failed-line')).toContainText('“Ring the garage” failed.')
	await expect(note).toBeInViewport({ ratio: 0.5 })
})

for (const name of [
	// One that's torn, and one that isn't.
	'ring the garage about the car and the van and the bike and the other car and the MOT',
	'take the extraordinarily uncharacteristically long sertraline every single morning',
])
	test(`with text at 200% on a small phone, a long name never makes the page wider: ${name.slice(0, 20)}`, async ({
		page,
	}) => {
		await page.setViewportSize({ width: 320, height: 568 })
		await doubleText(page)
		await page.goto('/')
		await add(page, name)
		await page.getByRole('list', { name: 'Suggestions' }).getByRole('button').first().click()
		await page.waitForTimeout(600)
		await page.getByRole('button', { name: 'It failed', exact: true }).click()
		await expect(page.getByTestId('failed-note')).toBeVisible()
		await page.waitForTimeout(1200)
		const size = await page.evaluate(() => [
			document.documentElement.scrollWidth,
			window.innerWidth,
		])
		expect(size).toEqual([320, 320])
	})

for (const [width, height] of [
	[320, 568],
	[360, 640],
	[390, 844],
] as const)
	for (const [what, words, name] of [
		['a doubtful one', 'kitchen', 'Kitchen'],
		['a clear one', 'learn spanish', 'Learn spanish'],
		['many', 'call mum\nbuy milk\npost the letter\nwater the plants', 'Call mum'],
	] as const)
		test(`with text at 200%, checking ${what} starts with its name and "Yes" on a ${width} by ${height} phone`, async ({
			page,
		}) => {
			await page.setViewportSize({ width, height })
			await page.emulateMedia({ reducedMotion: 'reduce' })
			await doubleText(page)
			await page.goto('/')
			await tipOut(page, words)
			const yes = page.getByRole('button', { name: /^Yes/ })
			await expect(yes).toBeInViewport({ ratio: 1 })
			expect(await page.evaluate(() => window.scrollY)).toBe(0)
			const isUncovered = (part: Locator) =>
				part.evaluate((el) => {
					const { left, top, width, height } = el.getBoundingClientRect()
					const there = document.elementFromPoint(left + width / 2, top + height / 2)
					return there !== null && el.contains(there)
				})
			// Nothing can be tapped for a moment after the screen shows.
			await expect.poll(() => isUncovered(page.getByText(name, { exact: true }))).toBe(true)
			// However far the keyboard goes, what it's on is never behind the button.
			const last = page.getByRole('button', { name: /^Leave/ })
			const isLast = () => last.evaluate((el) => el === document.activeElement)
			for (let i = 0; i < 20 && !(await isLast()); i++) {
				await page.keyboard.press('Tab')
				expect(await isUncovered(page.locator(':focus'))).toBe(true)
			}
			expect(await isLast()).toBe(true)
		})
