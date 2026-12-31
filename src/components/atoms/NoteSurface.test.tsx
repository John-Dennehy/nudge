import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { NoteSurface } from './NoteSurface'

afterEach(cleanup)

it('is a button by its name, that the keyboard can reach and press', async () => {
	const onClick = vi.fn()
	render(<NoteSurface onClick={onClick}>Water the plants</NoteSurface>)
	await userEvent.tab()
	expect(screen.getByRole('button', { name: 'Water the plants' })).toHaveFocus()
	await userEvent.keyboard('{Enter}')
	expect(onClick).toHaveBeenCalledOnce()
})

it('does nothing when disabled', async () => {
	const onClick = vi.fn()
	render(
		<NoteSurface disabled onClick={onClick}>
			Water the plants
		</NoteSurface>,
	)
	const note = screen.getByRole('button', { name: 'Water the plants' })
	expect(note).toBeDisabled()
	await userEvent.click(note, { pointerEventsCheck: 0 })
	expect(onClick).not.toHaveBeenCalled()
})
