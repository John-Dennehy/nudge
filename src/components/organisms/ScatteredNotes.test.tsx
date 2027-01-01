import { cleanup, render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { type NoteToPick, ScatteredNotes } from './ScatteredNotes'

// jsdom draws nothing, so nothing moves. The movement is tested in e2e/pickANote.spec.ts.
beforeEach(() => void vi.stubGlobal('matchMedia', () => ({ matches: true })))
afterEach(() => {
	cleanup()
	vi.unstubAllGlobals()
})

const plants = { id: 'a', heading: 'Water the plants', smallPrint: '2 minutes. A tiny one.' }
const dentist = { id: 'b', heading: 'Ring the dentist', smallPrint: '5 minutes. Due today.' }

function show(notes: NoteToPick[], { canDealAgain = true, moreDue = null as string | null } = {}) {
	const onStart = vi.fn()
	const onDealAgain = vi.fn()
	const onAdd = vi.fn()
	render(
		<ScatteredNotes
			notes={notes}
			moreDue={moreDue}
			canDealAgain={canDealAgain}
			onDealAgain={onDealAgain}
			onStart={onStart}
			startsInId="doing"
			hasNudged={false}
			onNudged={() => {}}
			fullListHref="#everything"
			addWords="Add something"
			onAdd={onAdd}
		/>,
	)
	return { onStart, onDealAgain, onAdd }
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
