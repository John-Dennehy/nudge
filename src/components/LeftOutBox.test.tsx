import { act, cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import type { LeftOut } from '@/core/crossed'
import { emptyState } from '@/core/journal'
import { LeftOutBox } from './LeftOutBox'

afterEach(cleanup)

const WHY: LeftOut = {
	goalId: 'g1',
	title: 'Call the plumber',
	change: { patch: { relevant: 'The ceiling is dripping' } },
	instead: { patch: { relevant: 'Mum asked me to' } },
	nowhere: null,
}
const now = new Date(2026, 0, 7, 10)

it('shows what was typed, what’s there instead, and both choices', async () => {
	const onAddAgain = vi.fn()
	const onLeave = vi.fn()
	render(
		<LeftOutBox
			state={emptyState()}
			leftOut={[WHY]}
			now={now}
			onAddAgain={onAddAgain}
			onLeave={onLeave}
		/>,
	)
	expect(screen.getByRole('status')).toHaveTextContent(
		'“Call the plumber” was changed on two devices at once.',
	)
	expect(screen.getByText('Why it matters')).toBeVisible()
	expect(screen.getByText(/The ceiling is dripping/)).toHaveTextContent(
		'“The ceiling is dripping”. Now it’s “Mum asked me to”',
	)
	// Keys, as taps wait for a moment after it shows.
	screen.getByRole('button', { name: 'Use this instead' }).focus()
	await userEvent.keyboard('{Enter}')
	expect(onAddAgain).toHaveBeenCalledWith(WHY)
	screen.getByRole('button', { name: 'Leave it out' }).focus()
	await userEvent.keyboard('{Enter}')
	expect(onLeave).toHaveBeenCalledWith(WHY)
})

it('offers to add it again when the thing itself has gone', () => {
	const gone: LeftOut = {
		...WHY,
		goalId: null,
		change: { ...WHY.change, pace: 'twice a week' },
		instead: { patch: {} },
		nowhere: 'removed',
	}
	render(
		<LeftOutBox
			state={emptyState()}
			leftOut={[gone, WHY]}
			now={now}
			onAddAgain={vi.fn()}
			onLeave={vi.fn()}
		/>,
	)
	expect(screen.getByRole('status')).toHaveTextContent('came off your list')
	expect(screen.getByText('“twice a week”')).toBeVisible()
	expect(screen.getByRole('button', { name: 'Add it again' })).toBeVisible()
	expect(screen.getByText('1 more after this')).toBeVisible()
})

it('only takes a double tap as one, however many are waiting', async () => {
	vi.useFakeTimers()
	const onLeave = vi.fn()
	const box = (leftOut: LeftOut[]) => (
		<LeftOutBox
			state={emptyState()}
			leftOut={leftOut}
			now={now}
			onAddAgain={vi.fn()}
			onLeave={onLeave}
		/>
	)
	const { rerender } = render(box([WHY, { ...WHY, title: 'Buy milk' }]))
	const buttons = () => screen.getByRole('button', { name: 'Leave it out' }).parentElement
	act(() => vi.advanceTimersByTime(600))
	expect(buttons()).not.toHaveClass('pointer-events-none')
	rerender(box([{ ...WHY, title: 'Buy milk' }]))
	expect(buttons()).toHaveClass('pointer-events-none')
	act(() => vi.advanceTimersByTime(600))
	expect(buttons()).not.toHaveClass('pointer-events-none')
	vi.useRealTimers()
})

it('says nothing when nothing was left out', () => {
	render(
		<LeftOutBox
			state={emptyState()}
			leftOut={[]}
			now={now}
			onAddAgain={vi.fn()}
			onLeave={vi.fn()}
		/>,
	)
	expect(screen.getByRole('status')).toBeEmptyDOMElement()
	expect(screen.queryByRole('button')).toBeNull()
})

it('says so when a day has been, as adding it again can’t keep it', () => {
	const gone: LeftOut = {
		...WHY,
		goalId: null,
		change: { patch: { dueAt: new Date(2026, 0, 6, 23, 59).toISOString() } },
		instead: { patch: {} },
		nowhere: 'finished',
	}
	render(
		<LeftOutBox
			state={emptyState()}
			leftOut={[gone]}
			now={now}
			onAddAgain={vi.fn()}
			onLeave={vi.fn()}
		/>,
	)
	expect(screen.getByText(/yesterday/)).toHaveTextContent('so Nudge will guess a new one')
})
