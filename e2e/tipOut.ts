import { expect, type Page } from '@playwright/test'

export const box = (page: Page) => page.getByRole('textbox', { name: 'What’s in your head?' })
export const done = (page: Page) => page.getByRole('button', { name: 'I’m done' })
export const leaveChecking = (page: Page) =>
	page.getByRole('button', { name: /^Leave (?:it|these|the rest) for later$/ })
const addButton = (page: Page) =>
	page.getByRole('button', { name: /^(?:Add something|Carry on typing)$/ })

/** Goes to the box for new thoughts, which an empty list already shows. */
export async function openBox(page: Page) {
	await expect(box(page).or(addButton(page))).toBeVisible()
	if (await addButton(page).isVisible()) await addButton(page).click()
	await expect(box(page)).toBeVisible()
}

/** Types it and presses "I'm done", which leads to checking what Nudge understood. */
export async function tipOut(page: Page, text: string) {
	await openBox(page)
	await box(page).fill(text)
	await done(page).click()
}

/** Puts it on the list and goes back to the notes, without checking what Nudge guessed. */
export async function add(page: Page, text: string) {
	await tipOut(page, text)
	await leaveChecking(page).click()
}
