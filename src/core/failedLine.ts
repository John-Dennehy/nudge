import { canLookAt } from './afterFailing'
import { parentOf } from './kinds'
import { shortName } from './shortName'
import { isSerious, type Tone, toneOf } from './tone'
import type { Goal, NudgeState } from './types'

/** More names than this would look like a list of failures. */
const FEW = 2
const listed = new Intl.ListFormat('en-GB')

/** A step's own name says nothing away from its note, so it goes by what it's for. */
function nameOf(goal: Goal, state: NudgeState): string {
	const parent = parentOf(goal, state)
	return parent ? `a step of “${shortName(parent.title)}”` : `“${shortName(goal.title)}”`
}

const capital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

const WENT: Record<Tone, string> = {
	usual: 'failed. It happens.',
	unsure: 'failed. It happens.',
	urgent: 'didn’t happen.',
	gentle: 'didn’t happen. That’s all right.',
}

/** One short line for whatever failed while they were away, however much of it there is. */
export function failedLine(goals: readonly Goal[], state: NudgeState): string {
	const names = goals.slice(0, FEW).map((goal) => nameOf(goal, state))
	const more = goals.length - names.length
	const tones = goals.map((goal) => toneOf(goal, state))
	// The gentlest of them speaks for them all.
	const tone = (['gentle', 'urgent'] as const).find((each) => tones.includes(each)) ?? 'usual'
	return `${capital(listed.format([...names, ...(more ? [`${more} more`] : [])]))} ${WENT[tone]}`
}

/** For words about it that they never finished, whatever has become of it since. */
export function halfSaidLine(goal: Goal, state: NudgeState): string {
	const went = isSerious(toneOf(goal, state)) ? 'didn’t happen' : 'failed'
	return `You’d started saying why ${nameOf(goal, state)} ${went}.`
}

/** Words half written here are never left behind, even if it was answered on another device. */
export const isHalfSaid = (goal: Goal, note: string, state: NudgeState) =>
	goal.status === 'failed' && !goal.isClosed && note.trim() !== '' && !canLookAt(goal, state)
