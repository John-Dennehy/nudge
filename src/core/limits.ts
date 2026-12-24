/**
 * The most a saved change can hold. The add box takes 4,000 characters, and whatever it makes of
 * them has to fit: a change the server refuses is never saved.
 */

/** One thought can fill the box. The rest is room for Nudge's own words around it. */
export const MAX_TEXT = 5000
/** 2,000 ideas of one letter each, each with a first step. */
export const MAX_GOALS = 4000
/** The longest guess is 10 hours, and half as much again if things often take longer. */
export const MAX_MINUTES = 900
/**
 * The most one save can hold, in bytes as JSON. The biggest dump the box can make is about 1 MB.
 * It's sent as up to twice that, and the host turns away anything over 4.5 MB.
 */
export const MAX_SAVE_BYTES = 1_500_000

export const sizeOf = (value: unknown) => new TextEncoder().encode(JSON.stringify(value)).length
