import { type BrowserContext, expect, type Page, test } from '@playwright/test'

const box = (page: Page) => page.getByRole('textbox', { name: /on your mind/ })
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
const sorry = (page: Page) => page.getByText(/^That couldn’t be added/)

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
	// Saved as 15 goals and then 5, so this fails in the second part.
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

test('going back up the list, a long dump in the box never covers what the keyboard is on', async ({
	page,
}) => {
	await page.goto('/')
	await box(page).fill(Array.from({ length: 12 }, (_, i) => `post letter ${i}`).join('\n'))
	await box(page).press('Enter')
	await expect(page.getByRole('heading', { name: 'Everything (12)' })).toBeVisible()
	await box(page).fill(Array.from({ length: 12 }, (_, i) => `half typed ${i}`).join('\n'))
	await page.getByRole('button', { name: /^Post letter 11 · / }).focus()
	const covered: string[] = []
	for (let i = 0; i < 40; i++) {
		await page.keyboard.press('Shift+Tab')
		const stop = await page.evaluate(() => {
			const now = document.activeElement
			const form = document.querySelector('[data-quick-add]')
			if (!now || !form || form.contains(now)) return null
			const hidden = now.getBoundingClientRect().bottom <= form.getBoundingClientRect().bottom
			return { name: now.textContent ?? '', hidden: hidden && !now.closest('header, nav') }
		})
		if (!stop) break
		if (stop.hidden) covered.push(stop.name)
	}
	expect(covered).toEqual([])
})
