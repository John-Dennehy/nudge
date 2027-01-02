import { act, cleanup, render, screen } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SavingNote } from './SavingNote'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => {
	cleanup()
	vi.useRealTimers()
})

const note = () => screen.getByRole('status')

it('shows that a change was saved for a moment, then gets out of the way', () => {
	const { rerender } = render(<SavingNote saving="saving" />)
	expect(note()).toHaveTextContent('Saving…')
	expect(note()).not.toHaveClass('opacity-0')
	rerender(<SavingNote saving="saved" />)
	expect(note()).toHaveTextContent('Saved')
	expect(note()).not.toHaveClass('opacity-0')
	act(() => void vi.advanceTimersByTime(3000))
	expect(note()).toHaveClass('opacity-0')
	// Still there for a screen reader.
	expect(note()).toHaveTextContent('Saved')
})

it('stays out of the way when nothing was changed', () => {
	const { rerender } = render(<SavingNote saving="opening" />)
	rerender(<SavingNote saving="saved" />)
	expect(note()).toHaveClass('opacity-0')
})

it('shows that it’s saved once trouble that was said elsewhere is over', () => {
	const { rerender } = render(<SavingNote saving={null} />)
	rerender(<SavingNote saving="saved" />)
	expect(note()).toHaveTextContent('Saved')
	expect(note()).not.toHaveClass('opacity-0')
	act(() => void vi.advanceTimersByTime(3000))
	expect(note()).toHaveClass('opacity-0')
})
