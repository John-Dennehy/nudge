import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { Button } from './Button'

afterEach(cleanup)

it('is a button by its name, pressed by mouse or keyboard', async () => {
	const onClick = vi.fn()
	render(
		<Button look="quiet" onClick={onClick}>
			Not these
		</Button>,
	)
	const button = screen.getByRole('button', { name: 'Not these' })
	expect(button).toHaveAttribute('type', 'button')
	await userEvent.click(button)
	await userEvent.keyboard('{Enter}')
	await userEvent.keyboard(' ')
	expect(onClick).toHaveBeenCalledTimes(3)
})

it('does nothing when disabled, and is skipped by the keyboard', async () => {
	const onClick = vi.fn()
	render(
		<Button look="quiet" disabled onClick={onClick}>
			Not these
		</Button>,
	)
	const button = screen.getByRole('button', { name: 'Not these' })
	expect(button).toBeDisabled()
	await userEvent.click(button)
	await userEvent.tab()
	expect(button).not.toHaveFocus()
	expect(onClick).not.toHaveBeenCalled()
})

it('stays a real link when it only lends its look to one', () => {
	render(
		<Button asChild look="link">
			<a href="#everything">Full list</a>
		</Button>,
	)
	const link = screen.getByRole('link', { name: 'Full list' })
	expect(link).toHaveAttribute('href', '#everything')
	expect(link).toHaveClass('btn-link')
	expect(screen.queryByRole('button')).toBeNull()
})
