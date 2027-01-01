import { render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { expect, it, vi } from 'vitest'
import { BrainDump } from './BrainDump'

it('says so and keeps the words when they can’t be added', async () => {
	const onType = vi.fn()
	const onDump = async () => 'Nudge couldn’t add that. Nothing has been saved.'
	render(<BrainDump text="buy milk" onType={onType} onDump={onDump} ai={false} first />)
	await userEvent.click(screen.getByRole('button', { name: 'Untangle it' }))
	expect(await screen.findByRole('alert')).toHaveTextContent('Nothing has been saved')
	expect(screen.getByRole('textbox')).toHaveValue('buy milk')
	expect(onType).not.toHaveBeenCalled()
})
