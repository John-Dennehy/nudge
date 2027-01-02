import { cleanup, render, screen } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { afterEach, expect, it, vi } from 'vitest'
import { session } from '@/core/__tests__/helpers'
import type { LeftOut } from '@/core/crossed'
import { emptyState, listGoals } from '@/core/journal'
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

/** The plumber on the list, with something else said about it. */
function withPlumber(relevant = 'Mum asked me to') {
	const s = session(now)
	s.dump('call the plumber')
	const goalId = s.goal('Call the plumber').id
	s.run({ type: 'edit', goalId, patch: { relevant } })
	return { state: s.state(), left: { ...WHY, goalId } }
}

it('shows what was typed, what’s there instead, and both choices', async () => {
	const onAddAgain = vi.fn()
	const onLeave = vi.fn()
	const { state, left } = withPlumber()
	render(
		<LeftOutBox
			state={state}
			leftOut={[left]}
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
	expect(onAddAgain).toHaveBeenCalledWith(left)
	screen.getByRole('button', { name: 'Leave it out' }).focus()
	await userEvent.keyboard('{Enter}')
	expect(onLeave).toHaveBeenCalledWith(left)
})

it('says so first when adding it again makes a second one with that name, and not otherwise', () => {
	const gone: LeftOut = { ...WHY, goalId: null, instead: { patch: {} }, nowhere: 'removed' }
	const second = /already one called that on your list. Adding it again makes a second one/
	const box = (left: LeftOut, state = withPlumber().state) => (
		<LeftOutBox {...{ state, leftOut: [left], now, onAddAgain: vi.fn(), onLeave: vi.fn() }} />
	)
	const { rerender } = render(box(gone))
	expect(screen.getByText(second)).toBeVisible()
	expect(screen.getByRole('button', { name: 'Add it again' })).toBeVisible()
	expect(screen.queryByText(/Now it’s/)).toBeNull()
	rerender(box({ ...gone, title: 'call the plumber' }))
	expect(screen.getByText(second)).toBeVisible()
	rerender(box(gone, emptyState()))
	expect(screen.queryByText(second)).toBeNull()
	rerender(box(withPlumber().left))
	expect(screen.queryByText(second)).toBeNull()
	// This only ever goes back in the box for typing in.
	rerender(box({ ...gone, nowhere: 'noRoom' }))
	expect(screen.queryByText(second)).toBeNull()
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

it('offers what an undo couldn’t bring back, with what they’d said about its step', () => {
	const gone: LeftOut = {
		goalId: null,
		title: 'Sort the garage',
		change: { kind: 'job', patch: { relevant: 'I can’t find the bikes' } },
		instead: { patch: {} },
		nowhere: 'undo',
		step: { title: 'Move the boxes', patch: { relevant: 'They’re in the way' } },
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
	expect(screen.getByRole('status')).toHaveTextContent(
		'“Sort the garage” can go back on your list, with this:',
	)
	expect(screen.getByText('“I can’t find the bikes”')).toBeVisible()
	expect(screen.getByText('First small step').nextSibling).toHaveTextContent(
		'“Move the boxes”. Why it matters: “They’re in the way”',
	)
	expect(screen.getByRole('button', { name: 'Add it again' })).toBeVisible()
})

it('lists only what was typed, and says the rest comes back too', () => {
	const gone: LeftOut = {
		...WHY,
		goalId: null,
		change: { patch: { relevant: 'The ceiling is dripping', measurable: 'It’s dry' } },
		typed: ['measurable'],
		instead: { patch: {} },
		nowhere: 'removed',
	}
	const box = (left: LeftOut) => (
		<LeftOutBox
			{...{ state: emptyState(), leftOut: [left], now, onAddAgain: vi.fn(), onLeave: vi.fn() }}
		/>
	)
	const { rerender } = render(box(gone))
	expect(screen.getByText(/It’s dry/)).toBeVisible()
	expect(screen.queryByText(/The ceiling is dripping/)).toBeNull()
	expect(screen.getByText(/everything else you’d said about it comes back too/)).toBeVisible()
	// Nothing else to bring back, so nothing to say about it.
	rerender(box({ ...gone, change: { patch: { measurable: 'It’s dry' } } }))
	expect(screen.queryByText(/everything else/)).toBeNull()
})

it('asks for the page to be kept open only when there was no room to store the words', () => {
	const { state, left } = withPlumber()
	const props = { state, leftOut: [left], now, onAddAgain: vi.fn(), onLeave: vi.fn() }
	const { rerender } = render(<LeftOutBox {...props} />)
	expect(screen.queryByText(/keep this page open/)).toBeNull()
	rerender(<LeftOutBox {...props} isOnlyOnPage />)
	expect(screen.getByText(/keep this page open until you’ve chosen/)).toBeVisible()
})

it('says what they’d said about a step that goes, when using it makes a quick task', () => {
	const s = session(now)
	s.dump('sort the garage')
	const { id: goalId } = s.goal('Sort the garage')
	s.run({ type: 'edit', goalId, patch: { relevant: 'We need the space' } })
	const step = listGoals(s.state(), ({ parentId }) => parentId === goalId)[0]
	s.run({ type: 'edit', goalId: step?.id ?? '', patch: { relevant: 'The car is rusting' } })
	// Nobody has said what kind of thing it is, so another name alone makes it a quick task.
	const change = { title: 'Ring the skip firm', patch: {} }
	const left = { ...WHY, goalId, title: 'Sort the garage', change }
	render(
		<LeftOutBox
			{...{ state: s.state(), leftOut: [left], now, onAddAgain: vi.fn(), onLeave: vi.fn() }}
		/>,
	)
	expect(screen.getByText(/What you said about it would go/)).toHaveTextContent(
		`What you said about it would go, as a quick task has no place for it: “${step?.title}”. Why it matters: “The car is rusting”`,
	)
})
