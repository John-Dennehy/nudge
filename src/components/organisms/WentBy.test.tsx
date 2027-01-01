import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { WentBy } from './WentBy'

afterEach(cleanup)

const show = (names: string[]) => {
	const did = { onPutBack: vi.fn(), onLetGo: vi.fn() }
	render(<WentBy names={names} {...did} />)
	return did
}

it('names up to three, and offers to put them back or let them go', async () => {
	const { onPutBack, onLetGo } = show(['Call mum', 'Buy milk', 'Pay the gas bill'])
	expect(screen.getByTestId('went-by')).toHaveTextContent(
		'“Call mum”, “Buy milk” and “Pay the gas bill” didn’t happen in time. That’s fine.',
	)
	await userEvent.click(screen.getByRole('button', { name: 'Put them back on my list' }))
	expect(onPutBack).toHaveBeenCalledOnce()
	await userEvent.click(screen.getByRole('button', { name: 'Let them go' }))
	expect(onLetGo).toHaveBeenCalledOnce()
})

it('only counts more than that, until they’re asked for', async () => {
	show(['Call mum', 'Buy milk', 'Pay the gas bill', 'Text Jo'])
	const line = screen.getByTestId('went-by')
	expect(line).toHaveTextContent('4 things didn’t happen in time. That’s fine.')
	expect(line).not.toHaveTextContent('Call mum')
	await userEvent.click(screen.getByRole('button', { name: '4 things' }))
	expect(line).toHaveTextContent('“Call mum”, “Buy milk”, “Pay the gas bill” and “Text Jo”')
})

it('says nothing when nothing went by', () => {
	show([])
	expect(screen.queryByTestId('went-by')).toBeNull()
})
