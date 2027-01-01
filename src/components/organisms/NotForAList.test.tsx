import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { NotForAList } from './NotForAList'

afterEach(cleanup)

const show = (about: Parameters<typeof NotForAList>[0]['about'], keptTheRest = false) => {
	const did = { onClose: vi.fn(), onNotMeant: vi.fn() }
	render(<NotForAList about={about} keptTheRest={keptTheRest} {...did} />)
	return { ...did, panel: screen.getByRole('region') }
}
const links = () => screen.getAllByRole('link').map((link) => link.getAttribute('href'))

it('gives Samaritans, Shout and 999 for a danger to someone’s life, and is read out', () => {
	const { panel } = show(['danger'])
	expect(links()).toEqual(['tel:116123', 'sms:85258?&body=SHOUT', 'tel:999'])
	expect(panel).toHaveFocus()
	expect(panel).toHaveAccessibleName('That sounds really hard, and it’s not one for a list.')
	expect(panel).toHaveAccessibleDescription(/116 123.*85258.*999.*hasn’t been saved or sent/)
})

it('gives the domestic abuse helpline instead for abuse', () => {
	show(['abuse'])
	expect(links()).toContain('tel:08082000247')
	expect(links()).not.toContain('tel:116123')
})

it('gives both when it’s both', () => {
	show(['danger', 'abuse'])
	expect(links()).toEqual(expect.arrayContaining(['tel:08082000247', 'tel:116123', 'tel:999']))
})

it('is quieter for grief', () => {
	const { panel } = show(['heavy'])
	expect(panel).toHaveAccessibleName('That’s a lot to carry. It doesn’t have to be a job.')
	expect(links()).toEqual(['tel:116123'])
})

it('says when everything else was kept, never asks anything, and lets them say it was wrong', async () => {
	const { panel, onClose, onNotMeant } = show(['danger'], true)
	expect(panel).toHaveTextContent('Everything else you wrote is on your list.')
	expect(panel).not.toHaveTextContent('?')
	await userEvent.click(screen.getByRole('button', { name: 'That’s not what I meant' }))
	expect(onNotMeant).toHaveBeenCalledOnce()
	await userEvent.click(screen.getByRole('button', { name: 'Close this' }))
	expect(onClose).toHaveBeenCalledOnce()
})
