import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, expect, it } from 'vitest'
import { NothingToPick } from './NothingToPick'

afterEach(cleanup)

it('says kindly that nothing is ready, and what could help', () => {
	render(<NothingToPick resting={[]} fullListHref="#all" />)
	expect(screen.getByRole('heading', { name: 'Nothing to pick just now.' })).toBeInTheDocument()
	expect(screen.getByText(/Got something in your head/)).toBeInTheDocument()
	expect(screen.queryByText(/rest/)).toBeNull()
})

it.each([
	[['Get fit'], '“Get fit” is having a rest. There’s a small step for it'],
	[['Get fit', 'Sort the garage'], '“Get fit” and “Sort the garage” are having a rest.'],
	[['a', 'b', 'c', 'd'], '4 bigger things are having a rest.'],
])('mentions what’s resting: %s', (resting, words) => {
	render(<NothingToPick resting={resting} fullListHref="#all" />)
	expect(screen.getByText(/having a rest/)).toHaveTextContent(words)
	expect(screen.getByRole('link', { name: 'in your list' })).toHaveAttribute('href', '#all')
})
