/**
 * Everything that can turn up above the notes, the most important first (ADR 14). There's only ever
 * one of them, so that "Fancy one of these?" and the first note are on a phone's first screen.
 */
export const ABOVE_NOTES = [
	/** Something that couldn't be saved. Nothing may ever hide this. */
	'notSaved',
	/** Words that lost their place when two devices changed the same thing. */
	'leftOut',
	/** What happened elsewhere, or why something they just asked for didn't work. */
	'news',
	/** What came of what they just said about something that failed, with its undo. */
	'undo',
	/** Something they've started. */
	'middleOf',
	/** No connection. Everything is kept on this device, and the header says so too. */
	'offline',
	/** What failed while they were away. */
	'failed',
	/** Something whose guessed days have run out. */
	'stillWanted',
] as const

export type Above = (typeof ABOVE_NOTES)[number]

export const mostImportant = (is: Record<Above, boolean>): Above | null =>
	ABOVE_NOTES.find((each) => is[each]) ?? null
