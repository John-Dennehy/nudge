import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import { BrainDump } from './BrainDump'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

const box = () => screen.getByRole('textbox')
const kept = () => JSON.stringify(localStorage)

function show(onDump: (text: string, askAi: boolean, leaving: AbortSignal) => Promise<string>) {
	return render(<BrainDump onDump={onDump} ai={false} first={false} loggedIn />)
}

it('keeps words on their way to being goals, and frees the box for the next', async () => {
	let finish = (_note: string) => {}
	const onDump = vi.fn(
		(_text: string, _askAi: boolean, _leaving: AbortSignal) =>
			new Promise<string>((resolve) => {
				finish = resolve
			}),
	)
	show(onDump)
	await userEvent.type(box(), 'ring the vet{Enter}')
	await userEvent.type(box(), 'post')
	expect(onDump).toHaveBeenCalledOnce()
	expect(box()).toHaveValue('post')
	expect(kept()).toContain('ring the vet')
	expect(onDump.mock.calls[0]?.[2].aborted).toBe(false)
	window.dispatchEvent(new Event('pagehide'))
	expect(onDump.mock.calls[0]?.[2].aborted).toBe(true)
	await act(async () => finish('Added: Ring the vet'))
	expect(kept()).not.toContain('ring the vet')
	expect(kept()).toContain('post')
})

it('puts the words back in the box if they could not be added', async () => {
	vi.spyOn(console, 'error').mockImplementationOnce(() => {})
	show(async () => {
		throw new Error('No')
	})
	await userEvent.type(box(), 'ring the vet{Enter}')
	await waitFor(() => expect(box()).toHaveValue('ring the vet'))
})

it('asks the AI for the button or several lines, not for each line and Enter', async () => {
	const onDump = vi.fn(async (_text: string, _askAi: boolean) => '')
	show(onDump)
	await userEvent.type(box(), 'ring the vet{Enter}')
	await userEvent.type(box(), 'dentist, taxes, Sam')
	await userEvent.click(screen.getByRole('button', { name: 'Add' }))
	await userEvent.type(box(), 'dentist{Shift>}{Enter}{/Shift}taxes{Enter}')
	expect(onDump.mock.calls.map(([text, askAi]) => [text, askAi])).toEqual([
		['ring the vet', false],
		['dentist, taxes, Sam', true],
		['dentist\ntaxes', true],
	])
})

it('leaves Enter alone while it is picking a word, as in Japanese', () => {
	const onDump = vi.fn(async () => '')
	show(onDump)
	fireEvent.change(box(), { target: { value: 'かいもの' } })
	fireEvent.keyDown(box(), { key: 'Enter', isComposing: true })
	fireEvent.keyDown(box(), { key: 'Enter', keyCode: 229 })
	expect(onDump).not.toHaveBeenCalled()
	fireEvent.keyDown(box(), { key: 'Enter', keyCode: 13 })
	expect(onDump).toHaveBeenCalledOnce()
})
