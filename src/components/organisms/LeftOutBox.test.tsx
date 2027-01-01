import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import type { LeftOut } from '@/core/crossed'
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
	render(<LeftOutBox leftOut={[WHY]} now={now} onAddAgain={onAddAgain} onLeave={onLeave} />)
	expect(screen.getByRole('status')).toHaveTextContent(
		'“Call the plumber” was changed on two devices at once.',
	)
	expect(screen.getByText('Why it matters')).toBeVisible()
	expect(screen.getByText(/The ceiling is dripping/)).toHaveTextContent(
		'“The ceiling is dripping”. Now it’s “Mum asked me to”',
	)
	await userEvent.click(screen.getByRole('button', { name: 'Use this instead' }))
	expect(onAddAgain).toHaveBeenCalledWith(WHY)
	await userEvent.click(screen.getByRole('button', { name: 'Leave it out' }))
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
	render(<LeftOutBox leftOut={[gone, WHY]} now={now} onAddAgain={vi.fn()} onLeave={vi.fn()} />)
	expect(screen.getByRole('status')).toHaveTextContent('came off your list')
	expect(screen.getByText('“twice a week”')).toBeVisible()
	expect(screen.getByRole('button', { name: 'Add it again' })).toBeVisible()
	expect(screen.getByText('1 more after this')).toBeVisible()
})

it('says nothing when nothing was left out', () => {
	render(<LeftOutBox leftOut={[]} now={now} onAddAgain={vi.fn()} onLeave={vi.fn()} />)
	expect(screen.getByRole('status')).toBeEmptyDOMElement()
	expect(screen.queryByRole('button')).toBeNull()
})
