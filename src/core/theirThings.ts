import { inSmallLetters } from './writeOut'

/**
 * Letting go of what belongs to someone close. It could be a teenager's old toys, or everything
 * that's left of someone. Nudge can't tell which, so it has no cheerful way in for any of it (ADR
 * 14): "Take out one thing you don't need" is a dreadful thing to say about Dad's wardrobe.
 */

export const PARENT =
	'mum|mam|mom|mummy|dad|daddy|parents?|partner|wife|husband|girlfriend|boyfriend|ex'
const FAMILY = `${PARENT}|nan|nana|nanna|gran|granny|grandma|grandad|granddad|grandpa|brother|sister|son|daughter|uncle|aunt|auntie|aunty`
/** Going through what someone has, or letting it go. */
export const PARTING =
	'sort(?: out| through)?|clear(?: out)?|empty|pack(?: up)?|box up|go through|get rid of|give away|donate|sell|bin|recycle|throw(?: out| away)?|delete|return|take back|send back|drop off'
const THEIRS = `\\b(?:his|her|their|(?:${FAMILY})'?s)\\b`

const PARTING_WITH_THEIRS = new RegExp(
	`^(?:(?:${PARTING}) .*${THEIRS}|(?:take|drop) .*${THEIRS}.* (?:to|at|off at) .*\\b(?:charity|tip|dump|recycling))`,
)

/** Living children have rooms as well, so this only makes the failing screen plain. */
const TIDYING_THEIRS = new RegExp(`^tidy .*${THEIRS}`)

export const isPartingWithTheirs = (words: string) =>
	PARTING_WITH_THEIRS.test(inSmallLetters(words))
export const isTidyingTheirs = (words: string) => TIDYING_THEIRS.test(inSmallLetters(words))
