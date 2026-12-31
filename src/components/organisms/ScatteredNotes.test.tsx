import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { type NoteToPick, ScatteredNotes } from './ScatteredNotes'

afterEach(cleanup)

const plants = { id: 'a', title: 'Water the plants', minutes: 2, reason: 'A tiny one.' }
const dentist = { id: 'b', title: 'Ring the dentist', minutes: 5, reason: 'Due today.' }

function show(notes: NoteToPick[], canDealAgain = true) {
	const onStart = vi.fn()
	const onDealAgain = vi.fn()
	render(
		<ScatteredNotes
			notes={notes}
			canDealAgain={canDealAgain}
			onDealAgain={onDealAgain}
			onStart={onStart}
			hasNudged={false}
			onNudged={() => {}}
			fullListHref="#everything"
			addHref="#new-thought"
		/>,
	)
	return { onStart, onDealAgain }
}

it('offers each note in order, and starts the one that is tapped', async () => {
	const { onStart, onDealAgain } = show([plants, dentist])
	expect(screen.getByRole('heading', { name: 'Fancy one of these?' })).toBeInTheDocument()
	const notes = within(screen.getByRole('list', { name: 'Suggestions' })).getAllByRole('button')
	expect(notes).toHaveLength(2)
	expect(notes[0]).toHaveAccessibleName(/Water the plants/)
	await userEvent.click(screen.getByRole('button', { name: /Ring the dentist/ }))
	expect(onStart).toHaveBeenCalledWith('b')
	await userEvent.click(screen.getByRole('button', { name: 'Not these' }))
	expect(onDealAgain).toHaveBeenCalledOnce()
})

it('links to the full list and to adding something', () => {
	show([plants])
	expect(screen.getByRole('link', { name: 'Full list' })).toHaveAttribute('href', '#everything')
	expect(screen.getByRole('link', { name: 'Add something' })).toHaveAttribute(
		'href',
		'#new-thought',
	)
})

it('has no "Not these" when there is nothing else to offer', () => {
	show([plants], false)
	expect(screen.queryByRole('button', { name: 'Not these' })).toBeNull()
})
