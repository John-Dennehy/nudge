import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { keepWords } from '@/lib/needsLogin'
import { type HeldWords, holdWords } from '@/lib/typedWords'

interface Props {
	/** Adds the words as goals and says what was added. `leaving` fires if the page is closing. */
	onDump: (text: string, leaving: AbortSignal) => Promise<string>
	ai: boolean
	/** Shown big while the list is empty. */
	first: boolean
	/** The server has answered this page, so whoever is here is logged in. */
	loggedIn: boolean
}

/** The one box for everything: a line and Enter for one thing, or a whole messy dump. */
export function BrainDump({ onDump, ai, first, loggedIn }: Props) {
	const [text, setText] = useState('')
	const [adding, setAdding] = useState(0)
	const [note, setNote] = useState('')
	const [putBack, setPutBack] = useState(0)
	const box = useRef<HTMLTextAreaElement>(null)
	const held = useRef<HeldWords | null>(null)
	const latest = useRef(text)
	latest.current = text
	const onTheirWay = useRef(new Set<AbortController>())
	const id = useId()

	useEffect(() => {
		const words = holdWords()
		held.current = words
		const waiting = onTheirWay.current
		const finishNow = () => {
			for (const leaving of waiting) leaving.abort()
		}
		window.addEventListener('pagehide', finishNow)
		return () => {
			window.removeEventListener('pagehide', finishNow)
			finishNow()
			words.letGo()
		}
	}, [])

	useEffect(() => {
		held.current?.keep(text)
		return keepWords(() => held.current?.keep(text) ?? false)
	}, [text])

	// Only into an empty box, so nothing typed since is lost.
	const empty = !text
	// biome-ignore lint/correctness/useExhaustiveDependencies: words put back need taking up again
	useEffect(() => {
		if (!loggedIn || !empty) return
		let gone = false
		void held.current
			?.takeOver(() => !gone && !latest.current)
			.then((words) => {
				if (words) setText((typed) => (typed ? `${words}\n${typed}` : words))
			})
		return () => {
			gone = true
		}
	}, [loggedIn, empty, putBack])

	const submit = async (e?: FormEvent) => {
		e?.preventDefault()
		const words = text.trim()
		if (!words) return
		// Kept apart from the box, which is free for the next thing straight away.
		const mine = holdWords()
		mine.keep(words)
		const stopKeeping = keepWords(() => mine.keep(words))
		const leaving = new AbortController()
		onTheirWay.current.add(leaving)
		setText('')
		setNote('')
		setAdding((n) => n + 1)
		box.current?.focus()
		try {
			setNote(await onDump(words, leaving.signal))
			mine.done()
		} catch (error) {
			console.error(error)
			mine.letGo()
			setPutBack((n) => n + 1)
		} finally {
			stopKeeping()
			onTheirWay.current.delete(leaving)
			setAdding((n) => n - 1)
		}
	}

	const onKeyDown = (e: KeyboardEvent) => {
		if (e.key !== 'Enter' || e.shiftKey) return
		e.preventDefault()
		// This Enter only picks a word, in languages typed that way. Safari needs the second check.
		if (e.nativeEvent.isComposing || e.keyCode === 229) return
		void submit()
	}

	return (
		<>
			<form
				onSubmit={submit}
				data-quick-add
				className={`panel sticky top-2 z-10 ${first ? 'p-5 sm:p-6' : 'p-3'}`}
			>
				<label
					htmlFor={id}
					className={first ? 'mb-3 block font-display text-2xl font-bold' : 'sr-only'}
				>
					{first ? "What's on your mind?" : 'Anything else on your mind?'}
				</label>
				<div className="flex items-end gap-2">
					<textarea
						ref={box}
						id={id}
						value={text}
						onChange={(e) => {
							setText(e.target.value)
							setNote('')
						}}
						onKeyDown={onKeyDown}
						enterKeyHint="done"
						aria-describedby={`${id}-ai`}
						rows={first ? 3 : Math.min(text.split('\n').length, 6)}
						placeholder={first ? 'Call the dentist, reply to Sam…' : 'Anything else?'}
						className={`field-sizing-content max-h-[40dvh] w-full min-w-0 flex-1 resize-none rounded-2xl border border-edge bg-paper px-4 py-2 text-lg ${first ? 'min-h-24' : 'min-h-11'}`}
					/>
					<button type="submit" className="btn-primary" disabled={!text.trim()}>
						Add
					</button>
				</div>
				<p role="status" className={note || adding ? 'mt-2 px-1 text-sm text-muted' : 'sr-only'}>
					{adding ? 'Untangling…' : note}
				</p>
			</form>
			<p id={`${id}-ai`} className="-mt-3 px-1 text-sm text-muted">
				{ai
					? 'To help untangle it, what you write is sent to Google’s Gemini AI. Nothing else is shared.'
					: 'Untangled right here, by Nudge’s own rules. Nothing is sent to an AI.'}
			</p>
		</>
	)
}
