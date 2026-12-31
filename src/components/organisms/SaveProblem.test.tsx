import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import type { ComponentProps } from 'react'
import { afterEach, expect, it, vi } from 'vitest'
import { SaveProblem } from './SaveProblem'

afterEach(cleanup)

const fence = { what: '“Paint the fence”', otherwise: 'Add it again.', isNews: true }

function problem(props: Partial<ComponentProps<typeof SaveProblem>> = {}) {
	return (
		<SaveProblem
			isOffline={false}
			notSaved={null}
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

	await userEvent.click(screen.getByRole('button', { name: 'Try again' }))
	expect(onTryAgain).toHaveBeenCalledOnce()
	rerender(problem({ notSaved: fence, isTrying: true }))
	expect(screen.getByRole('button', { name: 'Trying…' })).toHaveFocus()
	rerender(problem({ notSaved: fence }))
	expect(screen.getByText('Not this time, sorry.')).toBeInTheDocument()
})

it('is one quiet line once they have been told', () => {
	render(problem({ notSaved: { ...fence, isNews: false } }))
	expect(screen.getByRole('status')).toHaveTextContent('“Paint the fence” still couldn’t be saved.')
	expect(screen.queryByText(/Nothing’s lost/)).toBeNull()
	expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument()
})

it('says so when offline, as that is the reason nothing is saving', () => {
	render(problem({ isOffline: true, notSaved: fence }))
	expect(screen.getByRole('status')).toHaveTextContent(/^Offline\. Changes are kept/)
	expect(screen.queryByRole('button')).toBeNull()
})
