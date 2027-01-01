import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { NOW, olderBigger, session } from '@/core/__tests__/helpers'
import { Everything, focusOnName } from './Everything'

const nothing = {
	...{ onPick: vi.fn(), onRemove: vi.fn(), onEdit: vi.fn(), onComplete: vi.fn() },
	...{ onKeepWanting: vi.fn(), onCheck: vi.fn(), onUndo: vi.fn(), slip: null, now: NOW },
}

it('still shows a step with a worrying name, to rename or take off', () => {
	const list = session(NOW, [olderBigger('Sort the loft', 'Kill myself')])
	render(<Everything state={list.state()} {...nothing} />)
	expect(screen.getByRole('button', { name: 'Remove “Kill myself”' })).toBeVisible()
	expect(screen.getByText(/Nudge is leaving/)).toHaveTextContent('one of these alone')
})

it('moves the keyboard to a name that was asked for before the list was there', () => {
	const list = session()
	list.dump('call mum\nbuy milk')
	focusOnName(list.goal('Buy milk').id)
	const { unmount } = render(<Everything state={list.state()} {...nothing} />)
	expect(document.activeElement).toHaveTextContent('Buy milk')
	// Only the once.
	unmount()
	render(<Everything state={list.state()} {...nothing} />)
	expect(document.body).toHaveFocus()
})
