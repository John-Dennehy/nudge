import { expect, it } from 'vitest'
import type { NudgeState } from '@/core/types'
import { withNotesBack } from './notesBack'

const saved = (note: string) =>
	({ goals: { old: { reflection: { note } } } }) as unknown as NudgeState
const typed = { new: { reflection: { note: 'They were shut, again' } } }
const lost = [{ was: 'old', now: 'new' }]

it('gives back what was typed after an undo that didn’t hold', () =>
	expect(withNotesBack(typed, lost, saved('They were shut'))).toEqual({
		old: { reflection: { note: 'They were shut, again' } },
	}))

it('leaves it when it’s saved there already', () =>
	expect(withNotesBack(typed, lost, saved('They were shut, again'))).toEqual({}))
