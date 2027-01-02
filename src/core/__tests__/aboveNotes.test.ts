import { describe, expect, it } from 'vitest'
import { ABOVE_NOTES, type Above, mostImportant } from '../aboveNotes'

const only = (...names: Above[]) =>
	Object.fromEntries(ABOVE_NOTES.map((each) => [each, names.includes(each)])) as Record<
		Above,
		boolean
	>

describe('the one thing above the notes', () => {
	it('is nothing when there’s nothing to say', () => expect(mostImportant(only())).toBeNull())

	it('is always words that couldn’t be saved, whatever else there is', () =>
		expect(mostImportant(only(...ABOVE_NOTES))).toBe('notSaved'))

	it('is words that lost their place once they know something won’t save, as those are nowhere else', () => {
		expect(mostImportant(only('notSaved', 'leftOut'), true)).toBe('leftOut')
		expect(mostImportant(only('notSaved', 'leftOut'), false)).toBe('notSaved')
		expect(mostImportant(only('notSaved', 'failed'), true)).toBe('notSaved')
	})

	it('puts what failed after anything they’re in the middle of', () =>
		expect(mostImportant(only('failed', 'stillWanted', 'middleOf'))).toBe('middleOf'))
})
