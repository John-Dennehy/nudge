import { ideasFor, needsAName } from './playbooks'

/**
 * Names for steps that Nudge used before ADR 10. They're still in saved lists, and none of them
 * says what it's for, so they're shown under the name of their goal.
 */

export const JUST_TWO_MINUTES = 'Give it just two minutes'

const SAY_NOTHING = new Set([
	JUST_TWO_MINUTES,
	'Write down the very first step',
	'Do the first step and stop there',
	'Put on a song and clear one surface',
	'Fill one bag with things to throw away',
	'Do one small corner and stop there',
	'Find the paperwork',
	'Write down the one number or date I need',
	'Open the website or app and log in',
	'Reply to the one message that matters most',
	'Archive everything older than a month',
	'Write a two-line reply and send it as is',
	'Open a blank page and write a title',
	'Write three bullet points, badly on purpose',
	'Write the messiest possible first paragraph',
	'Save one job listing that looks interesting',
	'Update the top line of my CV',
	'Write the first sentence of a cover letter',
	'Open it and read where I left off',
	'Write down the next three small changes',
	'Fix or finish the smallest thing on the list',
	'Open the lesson or book where I left off',
	'Do one short exercise or page',
	'Write down one thing I want to understand',
	'Write the list of what I need',
	'Put everything I need by the door',
	'Check the opening times',
	'Find the phone number or booking page',
	'Write down what I want to say or ask',
	'Make the call or booking',
])

/** How steps with a goal's words in them could read, and the same step without. */
const WORDED: [RegExp, string][] = [
	[/^Spend two minutes looking at (.+)$/, JUST_TWO_MINUTES],
	[/^Find where the paperwork for (.+) is$/, 'Find the paperwork'],
	[/^Open the website or app for (.+) and log in$/, 'Open the website or app and log in'],
	[/^Open a blank page and give (.+) a title$/, 'Open a blank page and write a title'],
	[/^Open (.+) and read where I left off$/, 'Open it and read where I left off'],
	[/^Do just the dishes or laundry part of (.+)$/, 'Do one small corner and stop there'],
]

export const JUST_START = 'Just start: '

/**
 * How to begin on a goal, if this step of it is one of Nudge's that doesn't say what it's about.
 * That includes older ones that read badly, such as "Spend two minutes looking at book the car
 * MOT". Null for a step that says what it's about.
 */
export function wayInto(step: string, goal: string): string | null {
	// A second try at a step that never got started.
	if (step.startsWith(JUST_START)) {
		const again = step.slice(JUST_START.length)
		return wayInto(again.charAt(0).toUpperCase() + again.slice(1), goal)
	}
	if (SAY_NOTHING.has(step) || needsAName(step)) return step
	const readsWell = ideasFor(goal, 'job').steps.some(({ title }) => title === step)
	if (readsWell) return null
	for (const [worded, plain] of WORDED) {
		const words = worded.exec(step)?.[1]
		if (words && goal.toLowerCase().includes(words.toLowerCase())) return plain
	}
	return null
}
