import { createFileRoute } from '@tanstack/react-router'
import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { progressLines } from '@/components/QuietProgress'
import { describeDue } from '@/core/dates'
import { exportFileName, exportJournal } from '@/core/exportJournal'
import { listGoals } from '@/core/journal'
import { parentOf } from '@/core/kinds'
import { wordsFor } from '@/core/noteWords'
import { whatLearningDoes } from '@/core/nudges'
import { howItWent, quietProgress } from '@/core/progress'
import { shortName } from '@/core/shortName'
import type { Goal, NudgeState } from '@/core/types'
import { leaveSpace, oneTabAtATime } from '@/lib/browserCopy'
import { downloadText } from '@/lib/download'
import { forgetAll, forgetAnswers } from '@/lib/keptHere'
import { firstVersionTasks } from '@/lib/legacy'
import { useJournal } from '@/lib/useJournal'
import { useLeanings } from '@/lib/useLeanings'
import { useNoteCount } from '@/lib/useNoteCount'
import { createPairCode, deleteEverything, joinWithCode } from '@/server/journal'

export const Route = createFileRoute('/progress')({
	ssr: false,
	head: () => ({ meta: [{ title: 'Progress · Nudge' }] }),
	component: ProgressPage,
})

/** For when the server can't be reached, or a web page answered in its place. */
const FAILED = 'That didn’t work. Try again.'
/** A call can go unanswered for good, so after this long another press tries again. */
const WAIT_MS = 15_000

/**
 * Its name, with what it was for: "Book the car MOT: give it just two minutes", or "Go for a
 * 10-minute walk, for “Get fit”".
 */
function fullName(goal: Goal, state: NudgeState) {
	const { heading, wayIn } = wordsFor(goal, state)
	if (wayIn) return `${heading}: ${wayIn.charAt(0).toLowerCase()}${wayIn.slice(1)}`
	const parent = parentOf(goal, state)
	return parent ? `${heading}, for “${shortName(parent.title)}”` : heading
}

function ProgressPage() {
	const { state, events, calibration, gatherAll, goesIfLinked, inBox, leftOut } = useJournal()
	const now = useMemo(() => new Date(), [])
	const progress = useMemo(
		() => quietProgress(events, state, new Date(new Date(now).setHours(0, 0, 0, 0))),
		[events, state, now],
	)
	const recent = listGoals(state, (g) => g.status === 'succeeded' || g.status === 'failed')
		.sort((a, b) => Date.parse(b.finishedAt ?? '') - Date.parse(a.finishedAt ?? ''))
		.slice(0, 12)
	const lines = progressLines(progress.allTime)
	const leanings = useLeanings(events, state, now)
	const count = useNoteCount()
	const learned = useMemo(
		() => whatLearningDoes(state, now, leanings, count),
		[state, now, leanings, count],
	)

	return (
		<div className="@container mx-auto max-w-3xl space-y-10 pt-4">
			<section className="space-y-3">
				<h1 className="text-4xl font-bold @max-[8.5rem]:-ml-2">Progress</h1>
				<p className="text-lg text-muted">
					The work that’s easy to miss. Wins and misses both count: every miss is something learned.
				</p>
				<ul className="grid gap-3 sm:grid-cols-2">
					{(lines.length ? lines : ['Nothing yet. It all starts with one brain dump.']).map(
						(line) => (
							<li
								key={line}
								className="rounded-3xl bg-yellow text-near-black p-5 text-lg font-bold"
							>
								{line}
							</li>
						),
					)}
				</ul>
			</section>

			<section aria-labelledby="learned" className="panel space-y-4 p-6">
				<h2 id="learned" className="text-2xl font-bold">
					What Nudge has learned
				</h2>
				{calibration.results < 5 ? (
					<p className="text-muted">
						After {5 - calibration.results} more{' '}
						{5 - calibration.results === 1 ? 'thing finishes' : 'things finish'}, done or not, Nudge
						will start adjusting how big and how soon it pitches goals.
					</p>
				) : calibration.notes.length ? (
					<ul className="list-disc space-y-1 pl-5">
						{calibration.notes.map((note) => (
							<li key={note}>{note}</li>
						))}
					</ul>
				) : (
					<p>
						Goals are pitched about right: you get most of them done, but not all. That’s the sweet
						spot.
					</p>
				)}
				{learned && <p>{learned}</p>}
				{calibration.results > 0 && (
					<table className="w-full text-left">
						<caption className="sr-only">How often goals of each size got done</caption>
						<thead>
							<tr className="eyebrow">
								<th className="py-2 font-bold">Size</th>
								<th className="py-2 font-bold">Done</th>
							</tr>
						</thead>
						<tbody>
							{calibration.bySize
								.filter((s) => s.total > 0)
								.map((s) => (
									<tr key={s.label} className="border-t border-edge">
										<td className="py-2">{s.label}</td>
										<td className="py-2">
											{s.done} of {s.total}
										</td>
									</tr>
								))}
						</tbody>
					</table>
				)}
			</section>

			{recent.length > 0 && (
				<section aria-labelledby="recent" className="space-y-3">
					<h2 id="recent" className="text-2xl font-bold">
						Recently
					</h2>
					<ul className="space-y-2">
						{recent.map((goal) => (
							<li
								key={goal.id}
								className="flex flex-wrap justify-between gap-2 rounded-2xl bg-surface px-4 py-3"
							>
								<span className="min-w-0 font-bold wrap-anywhere">{fullName(goal, state)}</span>
								<span className={goal.status === 'succeeded' ? 'text-accent' : 'text-ink'}>
									{howItWent(goal)}
									{goal.finishedAt && `, ${describeDue(goal.finishedAt, now)}`}
								</span>
							</li>
						))}
					</ul>
				</section>
			)}

			<Devices {...{ gatherAll, goesIfLinked, inBox, events, leftOut }} />
		</div>
	)
}

type DevicesProps = Pick<
	ReturnType<typeof useJournal>,
	'gatherAll' | 'goesIfLinked' | 'inBox' | 'events' | 'leftOut'
>

function Devices({ gatherAll, goesIfLinked, inBox, events, leftOut }: DevicesProps) {
	const [code, setCode] = useState<{ code: string; expiresAt: string } | null>(null)
	const [entered, setEntered] = useState('')
	const [message, setMessage] = useState<string | null>(null)
	/** What they've been told would go if they link this device. */
	const [going, setGoing] = useState<string[]>([])
	const question = useRef<HTMLDivElement>(null)
	const linkButton = useRef<HTMLButtonElement>(null)
	const codeInput = useRef<HTMLInputElement>(null)
	const [confirming, setConfirming] = useState(false)
	const [copying, setCopying] = useState(false)
	const [copyNote, setCopyNote] = useState('')
	const inputId = useId()
	const [failed, setFailed] = useState<'code' | 'delete' | null>(null)
	const waitUntil = useRef({ code: 0, delete: 0 })

	/**
	 * Pressing again while waiting does nothing. Only the newest press can show a failure, and never
	 * once a try has worked.
	 */
	const press = (what: 'code' | 'delete', work: () => Promise<void>) => {
		if (performance.now() < waitUntil.current[what]) return
		const until = performance.now() + WAIT_MS
		waitUntil.current[what] = until
		setFailed(null)
		work().then(
			() => {
				waitUntil.current[what] = performance.now() + WAIT_MS
				setFailed((now) => (now === what ? null : now))
			},
			() => {
				if (waitUntil.current[what] !== until) return
				waitUntil.current[what] = 0
				setFailed(what)
			},
		)
	}

	/** Nudge keeps only the newest code, so once another press is sent, this one's reply is ignored. */
	const getCode = async () => {
		const pressed = waitUntil.current.code
		const answer = await oneTabAtATime(() => createPairCode())
		if (typeof answer?.code !== 'string' || waitUntil.current.code !== pressed) throw answer
		setCode(answer)
	}

	/** Without leaving anyone who was on one of its buttons at the top of the page. */
	const closeQuestion = () => {
		if (question.current?.contains(document.activeElement)) linkButton.current?.focus()
		setGoing([])
	}

	// Something can be saved, or come out of the box, while the question is open.
	// biome-ignore lint/correctness/useExhaustiveDependencies: looks again as the list or the box changes
	useEffect(() => {
		if (!going.length) return
		const goes = goesIfLinked()
		if (goes.length) setGoing((now) => (now.join('\n') === goes.join('\n') ? now : goes))
		else {
			closeQuestion()
			setMessage('That’s all sorted now. Nothing would be lost, so you can link this device.')
		}
	}, [events, leftOut])

	/** `told` is what they've said is fine to lose. Another tab may have changed more since. */
	const join = async (told: string[] = []) => {
		const goes = goesIfLinked()
		const isToTell = goes.some((name) => !told.includes(name))
		if (isToTell) {
			setGoing(goes)
			return
		}
		closeQuestion()
		const result = await leaveSpace(() => joinWithCode({ data: { code: entered } }), {
			takeUnsaved: true,
		})
		if (result.ok) {
			forgetAnswers()
			window.location.assign('/')
		} else {
			setMessage('That code didn’t work. Codes last 15 minutes and can be used once.')
			codeInput.current?.focus()
		}
	}

	const remove = async () => {
		await leaveSpace(() => deleteEverything())
		forgetAll()
		window.location.assign('/')
	}

	const download = async () => {
		if (copying) return
		setCopying(true)
		setCopyNote('')
		const all = await gatherAll()
		setCopying(false)
		if (!all) return
		const old = firstVersionTasks()
		const box = inBox()
		if (all.events.length || old.length || box.length) {
			const now = new Date()
			downloadText(
				exportFileName(now),
				JSON.stringify(exportJournal(all.events, now, old, box), null, 2),
			)
			if (!all.complete) {
				// Only what's in this browser: other devices may have saved more.
				setCopyNote('Might not be all. Don’t delete yet.')
			}
		} else {
			setCopyNote(
				all.complete ? 'There’s nothing to download yet.' : 'Couldn’t get your goals. Try again.',
			)
		}
	}

	return (
		<section
			aria-labelledby="devices"
			className="panel space-y-6 p-6 @max-[18rem]:-mx-2 @max-[18rem]:p-3 @max-[18rem]:wrap-anywhere @max-[18rem]:[&_button]:px-3"
		>
			<div>
				<h2 id="devices" className="text-2xl font-bold">
					Your space
				</h2>
				<p className="mt-1 text-muted">
					There’s no account. Your list lives in a private space linked to this browser.
				</p>
			</div>

			<div className="space-y-2">
				<h3 className="text-lg font-bold">Use Nudge on another device</h3>
				{code ? (
					<p>
						On the other device, open Progress and enter{' '}
						<strong className="font-mono text-lg">{code.code}</strong>. It works once, for 15
						minutes.
					</p>
				) : (
					<button type="button" className="btn-quiet" onClick={() => press('code', getCode)}>
						Get a linking code
					</button>
				)}
				{failed === 'code' && (
					<p role="alert" className="text-sm font-bold text-ink">
						{FAILED}
					</p>
				)}
			</div>

			<form
				onSubmit={(e) => {
					e.preventDefault()
					setMessage(null)
					join().catch(() => setMessage(FAILED))
				}}
				className="space-y-2"
			>
				<label htmlFor={inputId} className="block text-lg font-bold">
					Have a code from another device?
				</label>
				<p className="text-sm text-muted">This swaps this browser over to that device’s list.</p>
				<div className="flex flex-col gap-2 sm:flex-row">
					<input
						id={inputId}
						ref={codeInput}
						value={entered}
						onChange={(e) => {
							setEntered(e.target.value)
							setMessage(null)
							setGoing([])
						}}
						placeholder="maple-otter-42"
						className="min-h-11 flex-1 border-2 border-edge bg-paper px-4"
						autoComplete="off"
					/>
					<button
						ref={linkButton}
						type="submit"
						className="btn-quiet"
						disabled={entered.trim().length < 3}
					>
						Link this device
					</button>
				</div>
				{message && (
					<p role="alert" className="text-sm font-bold text-ink">
						{message}
					</p>
				)}
				{going.length > 0 && (
					<div ref={question} role="alert" className="space-y-3 pt-2">
						<p className="font-bold">
							Linking would lose some changes you’ve made here. They can’t come along to the other
							list:
						</p>
						<ul className="list-disc space-y-1 pl-5">
							{going.map((name) => (
								<li key={name} className="wrap-anywhere">
									{name}
								</li>
							))}
						</ul>
						<p>To keep them, press “Not now”. “Download everything” below gives you a copy.</p>
						<div className="flex flex-wrap gap-3">
							<button
								type="button"
								className="btn-quiet"
								onClick={() => join(going).catch(() => setMessage(FAILED))}
							>
								Link anyway
							</button>
							<button type="button" className="btn-ghost" onClick={closeQuestion}>
								Not now
							</button>
						</div>
					</div>
				)}
			</form>

			<div className="space-y-2">
				<h3 className="text-lg font-bold">Keep a copy</h3>
				<p className="text-sm text-muted">All your goals. Keep it private.</p>
				<button type="button" className="btn-quiet" aria-disabled={copying} onClick={download}>
					{copying ? 'Getting everything…' : 'Download everything'}
				</button>
				<p role="status" className="text-sm text-ink">
					{copyNote}
				</p>
			</div>

			<div className="space-y-2">
				<h3 className="text-lg font-bold">Delete everything</h3>
				{confirming ? (
					<div className="flex flex-wrap items-center gap-3">
						<p>This can’t be undone. All goals, reflections and progress will go.</p>
						<button
							type="button"
							className="btn bg-ink text-paper"
							onClick={() => press('delete', remove)}
						>
							Yes, delete it all
						</button>
						<button
							type="button"
							className="btn-ghost"
							onClick={() => {
								setFailed(null)
								setConfirming(false)
							}}
						>
							Keep it
						</button>
					</div>
				) : (
					<button type="button" className="btn-quiet" onClick={() => setConfirming(true)}>
						Delete everything
					</button>
				)}
				{failed === 'delete' && (
					<p role="alert" className="text-sm font-bold text-ink">
						{FAILED}
					</p>
				)}
			</div>
		</section>
	)
}
