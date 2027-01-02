import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { SaveProblem } from './SaveProblem'

afterEach(cleanup)

const fence = { about: 'one', what: '“Paint the fence”', whatNext: 'Add it again.', isNews: true }

function problem(props: Partial<ComponentProps<typeof SaveProblem>> = {}) {
	return (
		<SaveProblem
			isOffline={false}
			notSaved={null}
			isBrief={false}
			isTrying={false}
			onTryAgain={() => {}}
			onUnderstood={() => {}}
			{...props}
		/>
	)
}

it('says nothing when all is well', () => {
	render(problem())
	expect(screen.getByRole('status')).toBeEmptyDOMElement()
	expect(screen.queryByRole('button')).toBeNull()
})

it('names what could not be saved, says where it still is, and offers another try', async () => {
	const onTryAgain = vi.fn()
	const onUnderstood = vi.fn()
	const { rerender } = render(problem({ notSaved: fence, onTryAgain, onUnderstood }))
	expect(screen.getByRole('status')).toHaveTextContent('“Paint the fence” couldn’t be saved.')
	expect(screen.getByText(/still here on this device/)).toHaveTextContent('Add it again.')
	await userEvent.click(screen.getByRole('button', { name: 'OK, got it' }))
	expect(onUnderstood).toHaveBeenCalledOnce()
	// That button goes, so where they are on the page moves to one that stays.
	expect(screen.getByRole('button', { name: 'Try again' })).toHaveFocus()

	await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
	expect(onTryAgain).toHaveBeenCalledOnce()
	rerender(problem({ notSaved: fence, isTrying: true }))
	expect(screen.getByRole('button', { name: 'Trying…' })).toHaveFocus()
	rerender(problem({ notSaved: fence }))
	expect(screen.getByText('Not this time, sorry.')).toBeInTheDocument()
})

it('keeps it short beside a task being done, and still offers another try', () => {
	render(problem({ notSaved: fence, isBrief: true }))
	expect(screen.getByText('Nothing’s lost: it’s still here on this device.')).toBeInTheDocument()
	expect(screen.queryByText(/Add it again/)).toBeNull()
	expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
})

it('doesn’t say it failed when it will save by itself later, nor offer another try', async () => {
	const early = { ...fence, isOnlyEarly: true }
	const { rerender } = render(problem({ notSaved: early }))
	expect(screen.getByRole('status')).toHaveTextContent('“Paint the fence” can’t be saved yet.')
	expect(screen.queryByRole('button', { name: 'Try again' })).toBeNull()
	await userEvent.click(screen.getByRole('button', { name: 'OK, got it' }))
	expect(screen.getByRole('status')).toHaveFocus()
	rerender(problem({ notSaved: { ...early, isNews: false } }))
	expect(screen.getByRole('status')).toHaveTextContent(
		'“Paint the fence” will save by itself once its date comes.',
	)
})

it('never says sorry about a try that was for an earlier problem', async () => {
	const { rerender } = render(problem({ notSaved: fence }))
	await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
	expect(screen.getByText('Not this time, sorry.')).toBeInTheDocument()
	// It saved, and later something else didn't.
	rerender(problem())
	rerender(problem({ notSaved: { ...fence, about: 'two' } }))
	expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
	expect(screen.queryByText('Not this time, sorry.')).toBeNull()
})

it('is one quiet line once they have been told', () => {
	render(problem({ notSaved: { ...fence, isNews: false } }))
	expect(screen.getByRole('status')).toHaveTextContent('“Paint the fence” still couldn’t be saved.')
	expect(screen.queryByText(/Nothing’s lost/)).toBeNull()
	expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
})

it('asks for the page to be kept open when this device had no room, rather than say it’s kept there', () => {
	const { rerender } = render(problem({ isOnlyOnPage: true, isOffline: true }))
	const line = screen.getByRole('status')
	expect(line).toHaveTextContent(/^Offline\. Please keep this page open/)
	expect(line).toHaveTextContent('They’ll save by themselves once you’re back.')
	const others = [
		{ isOffline: true, isBrief: true },
		{ notSaved: fence },
		{ notSaved: fence, isBrief: true },
		{ notSaved: { ...fence, isNews: false } },
		{ notSaved: { ...fence, isNews: false, isOnlyEarly: true } },
	]
	for (const props of others) {
		rerender(problem({ isOnlyOnPage: true, ...props }))
		expect(document.body).toHaveTextContent(/keep (this page|it) open/)
		expect(document.body).not.toHaveTextContent(/on this device/)
	}
})

it('says so when offline, as that is the reason nothing is saving', () => {
	render(problem({ isOffline: true, notSaved: fence }))
	expect(screen.getByRole('status')).toHaveTextContent(/^Offline\. Changes are kept/)
	expect(screen.queryByRole('button')).toBeNull()
})
