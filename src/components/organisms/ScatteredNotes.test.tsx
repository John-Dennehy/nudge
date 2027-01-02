import { cleanup, fireEvent, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type NoteToPick, ScatteredNotes } from './ScatteredNotes'

// jsdom draws nothing, so nothing moves. Movement and dragging are tested in e2e.
beforeEach(() => void vi.stubGlobal('matchMedia', () => ({ matches: true })))
afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

const plants = {
	id: 'a',
	heading: 'Water the plants',
	smallPrint: '2 minutes. A tiny one.',
	dealtPlace: 0,
}
const dentist = {
	id: 'b',
	heading: 'Ring the dentist',
	smallPrint: '5 minutes. Due today.',
	dealtPlace: 1,
}

function show(notes: NoteToPick[], { canDealAgain = true, moreDue = null as string | null } = {}) {
	const onStart = vi.fn()
	const onDealAgain = vi.fn()
	const onAdd = vi.fn()
	const onMove = vi.fn()
	const onAtTheEnd = vi.fn()
	render(
		<ScatteredNotes
			notes={notes}
			moreDue={moreDue}
			canDealAgain={canDealAgain}
			onDealAgain={onDealAgain}
			onStart={onStart}
			onMove={onMove}
			onAtTheEnd={onAtTheEnd}
			startsInId="doing"
			hasNudged={false}
			onNudged={() => {}}
			fullListHref="#everything"
			addWords="Add something"
			onAdd={onAdd}
		/>,
	)
	return { onStart, onDealAgain, onAdd, onMove, onAtTheEnd }
}

it('offers each note in order, and starts the one that is tapped', async () => {
	const { onStart, onDealAgain } = show([plants, dentist])
	expect(screen.getByRole('heading', { name: 'Fancy one of these?' })).toBeInTheDocument()
	const notes = within(screen.getByRole('list', { name: 'Suggestions' })).getAllByRole('button')
	expect(notes).toHaveLength(2)
	expect(notes[0]).toHaveAccessibleName(/Water the plants/)
	await userEvent.click(screen.getByRole('button', { name: /Ring the dentist/ }))
	expect(onStart).toHaveBeenCalledWith('b', 'blue')
	await userEvent.click(screen.getByRole('button', { name: 'Not these' }))
	expect(onDealAgain).toHaveBeenCalledOnce()
})

it('leads to the full list and to adding something', async () => {
	const { onAdd } = show([plants])
	expect(screen.getByRole('link', { name: 'Full list' })).toHaveAttribute('href', '#everything')
	await userEvent.click(screen.getByRole('button', { name: 'Add something' }))
	expect(onAdd).toHaveBeenCalledOnce()
})

it('has no "Not these" when there is nothing else to offer', () => {
	show([plants], { canDealAgain: false })
	expect(screen.queryByRole('button', { name: 'Not these' })).toBeNull()
})

it('says how many more are due soon, and leads to them', () => {
	show([plants], { moreDue: '2 more due today' })
	expect(screen.getByRole('link', { name: '2 more due today' })).toHaveAttribute(
		'href',
		'#everything',
	)
})

const names = { first: /Water the plants/, last: /Ring the dentist/ }

it('leaves the arrow keys to the page until the order is being changed', async () => {
	const { onMove, onAtTheEnd } = show([plants, dentist])
	const note = screen.getByRole('button', { name: names.first })
	note.focus()
	const wasLeftAlone = fireEvent.keyDown(note, { key: 'ArrowDown' })
	expect(wasLeftAlone).toBe(true)
	expect(onMove).not.toHaveBeenCalled()
	expect(onAtTheEnd).not.toHaveBeenCalled()
})

it('moves a note with the arrow keys while changing the order, and only as far as it goes', async () => {
	const { onMove, onAtTheEnd } = show([plants, dentist])
	await userEvent.click(screen.getByRole('button', { name: 'Change the order' }))
	expect(screen.getByRole('button', { name: 'Move later: Water the plants' })).toHaveFocus()
	await userEvent.keyboard('{ArrowDown}')
	expect(onMove).toHaveBeenLastCalledWith('a', 1)
	await userEvent.keyboard('{ArrowUp}')
	expect(onAtTheEnd).toHaveBeenLastCalledWith('a', 'first')
	// With another key held it belongs to the browser, such as Alt and left for going back.
	await userEvent.keyboard('{Alt>}{ArrowRight}{/Alt}')
	expect(onMove).toHaveBeenCalledOnce()
})

it('moves a note with single taps, and gives the keyboard back afterwards', async () => {
	const { onMove, onAtTheEnd, onStart } = show([plants, dentist])
	await userEvent.click(screen.getByRole('button', { name: 'Change the order' }))
	const down = screen.getByRole('button', { name: 'Move later: Water the plants' })
	expect(down).toHaveFocus()
	await userEvent.click(down)
	expect(onMove).toHaveBeenCalledWith('a', 1)
	const last = screen.getByRole('button', { name: 'Move later: Ring the dentist' })
	expect(last).toHaveAttribute('aria-disabled', 'true')
	last.focus()
	await userEvent.keyboard('{Enter}')
	expect(onAtTheEnd).toHaveBeenCalledWith('b', 'last')
	await userEvent.click(screen.getByRole('button', { name: 'That’ll do' }))
	expect(screen.getByRole('button', { name: 'Change the order' })).toHaveFocus()
	expect(onStart).not.toHaveBeenCalled()
})

it('takes a hurried second tap as meant for the note that has just moved away', async () => {
	const { onMove } = show([plants, dentist])
	await userEvent.click(screen.getByRole('button', { name: 'Change the order' }))
	await userEvent.click(screen.getByRole('button', { name: 'Move later: Water the plants' }))
	await userEvent.click(screen.getByRole('button', { name: 'Move earlier: Ring the dentist' }))
	expect(onMove).toHaveBeenCalledOnce()
})

it('has no order to change with only one note', async () => {
	const { onMove, onAtTheEnd } = show([plants])
	expect(screen.queryByRole('button', { name: 'Change the order' })).toBeNull()
	screen.getByRole('button', { name: names.first }).focus()
	await userEvent.keyboard('{ArrowDown}')
	expect(onMove).not.toHaveBeenCalled()
	expect(onAtTheEnd).not.toHaveBeenCalled()
})
