import { act, render } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { SecondTapGuard } from './SecondTapGuard'

beforeEach(() => void vi.useFakeTimers())
afterEach(() => void vi.useRealTimers())

const aMoment = () => act(() => vi.advanceTimersByTime(600))

it('takes taps for a moment after something else turns up under the finger', () => {
	const { container, rerender } = render(<SecondTapGuard shown="one" />)
	expect(container).toBeEmptyDOMElement()
	rerender(<SecondTapGuard shown="two" />)
	expect(container).not.toBeEmptyDOMElement()
	aMoment()
	expect(container).toBeEmptyDOMElement()
	rerender(<SecondTapGuard shown="three" />)
	expect(container).not.toBeEmptyDOMElement()
})

it('never holds up the first tap after the page opens', () => {
	const { container, rerender } = render(<SecondTapGuard shown={null} />)
	rerender(<SecondTapGuard shown="a list" />)
	expect(container).toBeEmptyDOMElement()
	// What comes next may be only moments later.
	rerender(<SecondTapGuard shown="another" />)
	expect(container).not.toBeEmptyDOMElement()
})
