import { useState } from 'react'
import { Button } from '@/components/atoms/Button'
import {
	goesWithAdding,
	hasMore,
	type LeftOut,
	makesASecond,
	notOnList,
	saidInstead,
} from '@/core/crossed'
import { describeDue } from '@/core/dates'
import { CHANGED_MEANWHILE, type Change } from '@/core/decide'
import { FIRST_STEP, type Field, LABELS, shortKind } from '@/core/goalForm'
import { KIND_NAMES } from '@/core/kinds'
import { shortName } from '@/core/shortName'
import type { NudgeState } from '@/core/types'
import { NEWS } from './organisms/SaveProblem'

interface Props {
	leftOut: LeftOut[]
	/** This device had no room for it, so it goes if the page is closed. */
	isOnlyOnPage?: boolean
	state: NudgeState
	now: Date
	/** Returns undefined if it has changed in another tab since this was shown, and nothing was done. */
	onAddAgain: (left: LeftOut) => string | null | undefined
	onLeave: (left: LeftOut) => void
}

/** What happened, in words. The name of the thing comes first. */
const WHY = {
	finished: 'finished while it was being changed. This didn’t go in:',
	removed: 'came off your list while it was being changed. This went with it:',
	noRoom: 'was changed on another device, and has no place for this now:',
	undo: 'can go back on your list, with this:',
	changed: 'was changed on two devices at once. There was only room for one, so this was left out:',
}

type Part = keyof (typeof LABELS)['task'] | 'kind'

function inWords(change: Change, part: Part, now: Date): string | undefined {
	if (part === 'title') return change.title && `“${change.title}”`
	if (part === 'pace') return change.pace && `“${change.pace}”`
	if (part === 'kind') return change.kind && KIND_NAMES[change.kind].toLowerCase()
	const value = change.patch[part]
	if (value === undefined) return undefined
	if (part === 'dueAt') return describeDue(String(value), now)
	return part === 'minutes' ? String(value) : `“${value}”`
}

/** A step and what they'd said about it: "“Find the box”. Why it matters: “It’s in the way”". */
const stepInWords = (step: Change, now: Date) =>
	[
		inWords(step, 'title', now),
		...PARTS.flatMap((part) => {
			const words = part !== 'title' && part !== 'kind' && inWords(step, part, now)
			return words ? [`${LABELS.task[part as Field]}: ${words}`] : []
		}),
	].join('. ')

const PARTS = Object.keys({ ...LABELS.task, ...LABELS.goal }) as Part[]

/** Shows what someone typed that lost its place when two devices changed the same thing. */
export function LeftOutBox({
	leftOut,
	isOnlyOnPage = false,
	state,
	now,
	onAddAgain,
	onLeave,
}: Props) {
	const [left] = leftOut
	const [changed, setChanged] = useState<LeftOut | null>(null)
	const missing = left ? notOnList(left, state) : []
	const there = left ? saidInstead(left, state) : null
	const parts = PARTS.concat('kind').flatMap((part) => {
		const words = left && missing.includes(part) && inWords(left.change, part, now)
		if (!left || !words) return []
		const label = part === 'kind' ? 'What kind of thing' : LABELS.task[part]
		const instead = there ? inWords(there, part, now) : undefined
		const { dueAt } = left.change.patch
		const hasBeen = part === 'dueAt' && left.nowhere && dueAt && Date.parse(dueAt) <= now.getTime()
		const more = hasBeen ? '. That day has been, so Nudge will guess a new one' : ''
		return [{ label: label ?? 'A pace that suits you', words: words + more, instead }]
	})
	const gone = left ? goesWithAdding(left, state, now) : null
	if (gone) {
		const whyGone = `would go, as ${shortKind(gone.kind).toLowerCase()} has no place for it`
		for (const part of ['pace', 'minutes'] as const) {
			const words = inWords(gone.change, part, now)
			if (words)
				parts.push({
					label: LABELS.task[part] ?? 'A pace that suits you',
					words: `${words} ${whyGone}`,
					instead: undefined,
				})
		}
		if (gone.steps.length)
			parts.push({
				label: FIRST_STEP,
				words: `What you said about it ${whyGone}: ${gone.steps.map((step) => stepInWords(step, now)).join('. ')}`,
				instead: undefined,
			})
	}
	if (left?.step && missing.includes('step'))
		parts.push({ label: FIRST_STEP, words: stepInWords(left.step, now), instead: undefined })
	if (left?.note && missing.includes('note'))
		parts.push({ label: 'Your note', words: `“${left.note}”`, instead: undefined })

	// Always here, as screen readers only read out words that turn up in a place they already know.
	return (
		<div data-wide data-testid="left-out" className={left ? NEWS : 'sr-only'}>
			<p role="status" className="min-w-0 text-xl font-bold wrap-anywhere">
				{left && `“${shortName(left.title)}” ${WHY[left.nowhere ?? 'changed']}`}
				{left && changed === left && <span className="mt-3 block">{CHANGED_MEANWHILE}</span>}
			</p>
			{left && (
				<>
					<dl className="max-w-3xl space-y-2 wrap-anywhere">
						{parts.map(({ label, words, instead }) => (
							<div key={label}>
								<dt className="font-bold">{label}</dt>
								<dd>
									{words}
									{instead && `. Now it’s ${instead}`}
								</dd>
							</div>
						))}
					</dl>
					{hasMore(left, missing) && (
						<p className="max-w-3xl">
							Add it again, and everything else you’d said about it comes back too.
						</p>
					)}
					{makesASecond(left, state) && (
						<p className="max-w-3xl">
							There’s already one called that on your list. Adding it again makes a second one.
						</p>
					)}
					{isOnlyOnPage && (
						<p className="max-w-3xl">
							Please keep this page open until you’ve chosen. This device has no room to keep these
							words anywhere else.
						</p>
					)}
					<div className="flex flex-wrap items-center gap-x-4">
						<Button
							look="quiet"
							onClick={() => setChanged(onAddAgain(left) === undefined ? left : null)}
						>
							{there ? 'Use this instead' : 'Add it again'}
						</Button>
						<Button look="link" onClick={() => onLeave(left)}>
							Leave it out
						</Button>
						{leftOut.length > 1 && <p>{leftOut.length - 1} more after this</p>}
					</div>
				</>
			)}
		</div>
	)
}
