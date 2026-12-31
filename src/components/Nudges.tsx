import { type AnimationEvent, type CSSProperties, useMemo, useState } from 'react'
import type { Calibration } from '@/core/calibration'
import { describeMinutes } from '@/core/dates'
import { curateNudges, passOver, readyGoals } from '@/core/nudges'
import type { NudgeState } from '@/core/types'
import { useNoteCount } from '@/lib/useNoteCount'
import { NEW_THOUGHT_ID } from './BrainDump'
import { FULL_LIST_ID } from './Everything'

interface Props {
	state: NudgeState
	calibration: Calibration
	now: Date
	/** True once a note has given its one small nudge since Nudge was opened. */
	hasNudged: boolean
	onNudged: () => void
	onPick: (goalId: string) => void
	onDealAgain: () => void
}

const TILTS = [-3, 2, -1.5, 1.5, -2]
const YELLOW = 'bg-yellow text-near-black'
const BLUE = 'bg-blue text-white'
const BETWEEN = [
	'bg-near-black text-white dark:border-white',
	'bg-white text-near-black border-near-black',
	YELLOW,
]
/** A name longer than this is written smaller, to fit on its note. */
const LONG_TITLE = 32

/** The tiny starter is yellow and the frog is blue, with a mix in between. */
function colourAt(place: number, howMany: number): string {
	if (place === 0) return YELLOW
	return place === howMany - 1 ? BLUE : (BETWEEN[(place - 1) % BETWEEN.length] ?? YELLOW)
}

const startWithCapital = (words: string) => words.charAt(0).toUpperCase() + words.slice(1)

/** A few scattered notes to pick from, from a tiny starter to the frog. Tapping one starts it. */
export function Nudges({
	state,
	calibration,
	now,
	hasNudged,
	onNudged,
	onPick,
	onDealAgain,
}: Props) {
	const count = useNoteCount()
	const [passedOver, setPassedOver] = useState<string[]>([])
	const [deal, setDeal] = useState({ number: 0, nudges: !hasNudged })
	const [arriving, setArriving] = useState(true)
	const notes = useMemo(
		() => curateNudges(state, calibration, now, { count, passedOver }),
		[state, calibration, now, count, passedOver],
	)
	const ready = readyGoals(state).map((goal) => goal.id)

	if (notes.length === 0) {
		return (
			<section aria-labelledby="pick" className="space-y-3">
				<h1 id="pick" className="text-4xl font-bold">
					Nothing to pick just now.
				</h1>
				<p>Got something in your head? Pop it in below.</p>
			</section>
		)
	}

	const nudgingPlace = Math.min(1, notes.length - 1)

	const dealAgain = () => {
		setPassedOver(
			passOver(
				passedOver,
				notes.map((note) => note.goalId),
				ready,
			),
		)
		if (deal.nudges) onNudged()
		setDeal({ number: deal.number + 1, nudges: false })
		setArriving(true)
		onDealAgain()
	}

	/** Once the last movement ends, nothing can set the notes moving again until the next deal. */
	const settle = (event: AnimationEvent<HTMLUListElement>) => {
		if (event.animationName === 'note-nudge') {
			onNudged()
			setArriving(false)
		} else if (!deal.nudges && event.target === event.currentTarget.lastElementChild) {
			setArriving(false)
		}
	}

	return (
		<section
			aria-labelledby="pick"
			data-wide
			className="flex min-h-[calc(100dvh-7.5rem)] flex-col gap-3"
		>
			<h1
				id="pick"
				className="text-[clamp(1.75rem,1rem+4.6vw,3.5rem)] leading-none font-bold text-balance"
			>
				{notes.length === 1 ? 'Fancy this one?' : 'Fancy one of these?'}
			</h1>
			<ul
				key={deal.number}
				className={arriving ? 'notes notes-arriving' : 'notes'}
				aria-label="Suggestions"
				onAnimationEnd={settle}
			>
				{notes.map((note, place) => {
					const goal = state.goals[note.goalId]
					if (!goal) return null
					const nudging = deal.nudges && place === nudgingPlace
					return (
						<li key={note.goalId} style={{ '--place': place } as CSSProperties}>
							<button
								type="button"
								className={`note ${colourAt(place, notes.length)} ${nudging ? 'note-nudging' : ''}`}
								style={{ '--tilt': `${TILTS[place % TILTS.length]}deg` } as CSSProperties}
								onClick={() => onPick(goal.id)}
							>
								<span className="sr-only">Start: </span>
								<span
									className={
										goal.title.length > LONG_TITLE ? 'note-title note-title-long' : 'note-title'
									}
								>
									{goal.title}
								</span>
								<span className="wrap-anywhere">
									{startWithCapital(describeMinutes(goal.smart.minutes ?? 15))}. {note.reason}
								</span>
							</button>
						</li>
					)
				})}
			</ul>
			<div className="mt-auto flex flex-wrap items-center justify-center gap-x-4 gap-y-1">
				{ready.length > notes.length && (
					<button type="button" className="btn-quiet" onClick={dealAgain}>
						Not these
					</button>
				)}
				<a href={`#${FULL_LIST_ID}`} className="btn px-1 underline underline-offset-4">
					Full list
				</a>
				<a href={`#${NEW_THOUGHT_ID}`} className="btn px-1 underline underline-offset-4">
					Add something
				</a>
			</div>
		</section>
	)
}
