import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { NotForAList, SomeoneToTalkTo } from './NotForAList'

afterEach(cleanup)

type Props = ComponentProps<typeof NotForAList>
const show = (about: Props['about'], more: Partial<Props> = {}) => {
	const did = { onClose: vi.fn(), onNotMeant: vi.fn(), onPutBack: vi.fn() }
	const rest = { keptTheRest: false, hasOthers: false, isAgain: false, ...did, ...more }
	render(<NotForAList about={about} {...rest} />)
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
	const { panel, onClose, onNotMeant } = show(['danger'], { keptTheRest: true })
	expect(panel).toHaveTextContent('Everything else you wrote is on your list.')
	expect(panel).not.toHaveTextContent('?')
	await userEvent.click(screen.getByRole('button', { name: 'That’s not what I meant' }))
	expect(onNotMeant).toHaveBeenCalledOnce()
	await userEvent.click(screen.getByRole('button', { name: 'Close this' }))
	expect(onClose).toHaveBeenCalledOnce()
})

it('never says everything was kept when it wasn’t, and gives the others back', async () => {
	const { panel, onPutBack } = show(['danger'], { keptTheRest: true, hasOthers: true })
	expect(panel).toHaveTextContent('I’ve left a few other things off too.')
	expect(panel).not.toHaveTextContent('Everything else')
	await userEvent.click(screen.getByRole('button', { name: 'Put those back in the box' }))
	expect(onPutBack).toHaveBeenCalledOnce()
	expect(panel).toHaveFocus()
	expect(screen.getByRole('status')).toHaveTextContent('back in the box')
})

it('suggests other words the second time, rather than going round again', async () => {
	const { panel, onNotMeant } = show(['danger'], { isAgain: true })
	expect(panel).toHaveTextContent('Try putting it another way.')
	expect(screen.queryByRole('button', { name: 'That’s not what I meant' })).toBeNull()
	await userEvent.click(screen.getByRole('button', { name: 'Change the words' }))
	expect(onNotMeant).toHaveBeenCalledOnce()
})

it('is there for anyone who asks, saying nothing about what was typed', async () => {
	const onClose = vi.fn()
	render(<SomeoneToTalkTo onClose={onClose} />)
	const panel = screen.getByRole('region', { name: 'That sounds really hard.' })
	expect(panel).toHaveFocus()
	expect(panel).toHaveAccessibleDescription(/116 123.*85258.*0808 2000 247.*999/)
	expect(panel).not.toHaveTextContent(/typed|wrote|saved|\blist\b/)
	expect(screen.getAllByRole('button')).toHaveLength(1)
	await userEvent.click(screen.getByRole('button', { name: 'Close this' }))
	expect(onClose).toHaveBeenCalledOnce()
})

it('says so when it was on the first version’s list', () => {
	const { panel } = show(['danger'], { isFromBefore: true })
	expect(panel).toHaveTextContent('It hasn’t been brought over.')
	expect(panel).not.toHaveTextContent('saved or sent')
})
