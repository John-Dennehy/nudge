import { render, screen } from '@testing-library/react'
import { expect, it } from 'vitest'
import { NothingToPick } from './NothingToPick'

it('says kindly that nothing is ready, and what could help', () => {
	render(<NothingToPick />)
	expect(screen.getByRole('heading', { name: 'Nothing to pick just now.' })).toBeInTheDocument()
	expect(screen.getByText(/Pop it in below/)).toBeInTheDocument()
})
