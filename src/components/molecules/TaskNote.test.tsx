import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { TaskNote } from './TaskNote'

afterEach(cleanup)

it('says what tapping it does, how long it takes and why it is here', async () => {
	const onStart = vi.fn()
	render(
		<TaskNote
			title="Text Jo"
			minutes={60}
			reason="Due today."
			colour="yellow"
			tilt={-3}
			onStart={onStart}
		/>,
	)
	const note = screen.getByRole('button', { name: /^Start:\s*Text Jo\s*An hour\. Due today\.$/ })
	await userEvent.click(note)
	expect(onStart).toHaveBeenCalledOnce()
})
