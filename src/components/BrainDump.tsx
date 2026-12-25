import { type FormEvent, type KeyboardEvent, useEffect, useId, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { keepWords } from '@/lib/needsLogin'
import { type HeldWords, holdWords } from '@/lib/typedWords'

interface Props {
	/**
	 * Adds all the words as goals and says what was added, or adds none and fails. `leaving` fires
	 * if the page is closing.
	 */
	onDump: (text: string, askAi: boolean, leaving: AbortSignal) => Promise<string>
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
	const [failed, setFailed] = useState(false)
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
	}, [loggedIn, empty])

	const add = async (askAi: boolean) => {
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
		setFailed(false)
		setAdding((n) => n + 1)
		box.current?.focus()
		try {
			setNote(await onDump(words, askAi, leaving.signal))
			mine.done()
		} catch (error) {
			console.error(error)
			// Gone to another page: the next box takes them over.
			if (!box.current) return mine.letGo()
			const withWords = (typed: string) => (typed ? `${words}\n${typed}` : words)
			mine.done()
			latest.current = withWords(latest.current)
			held.current?.keep(latest.current)
			const { selectionStart, selectionEnd } = box.current
			flushSync(() => setText(withWords))
			setFailed(true)
			// New text sends the cursor to the end. Keep it where they were typing.
			if (document.activeElement === box.current) {
				const above = words.length + 1
				box.current.setSelectionRange(selectionStart + above, selectionEnd + above)
			}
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
		// Each AI call costs money. A dump typed a line at a time would make one per line, so one line
		// and Enter is left to the rules. The button, or several lines at once, asks the AI once.
		void add(text.trim().includes('\n'))
	}

	return (
		<>
			<form
				onSubmit={(e: FormEvent) => {
					e.preventDefault()
					void add(true)
				}}
				data-quick-add
				className={`panel sticky top-2 z-10 ${first ? 'p-5 sm:p-6' : 'p-3'}`}
			>
				<label
					htmlFor={id}
					className={first ? 'mb-3 block font-display text-2xl font-bold' : 'sr-only'}
				>
					{first ? 'On your mind?' : 'Anything else on your mind?'}
				</label>
				{/* Add drops underneath when both don't fit, as on a phone with large text. */}
				<div className="flex flex-wrap items-end justify-end gap-2">
					<textarea
						ref={box}
						id={id}
						value={text}
						onChange={(e) => {
							setText(e.target.value)
							setNote('')
							if (!e.target.value) setFailed(false)
						}}
						onKeyDown={onKeyDown}
						enterKeyHint="done"
						aria-describedby={`${id}-ai`}
						rows={first ? 3 : Math.min(text.split('\n').length, 6)}
						placeholder={first ? 'Call the dentist' : 'Anything else?'}
						className={`field-sizing-content max-h-[40dvh] min-w-0 flex-[1_1_9rem] resize-none rounded-2xl border border-edge bg-paper px-4 py-2 text-lg ${first ? 'min-h-24' : 'min-h-11'}`}
					/>
					<button type="submit" className="btn-primary" disabled={!text.trim()}>
						Add
					</button>
				</div>
				<p
					role="status"
					className={
						failed || note || adding
							? `mt-2 text-sm ${failed ? 'text-apricot' : 'text-muted'}`
							: 'sr-only'
					}
				>
					{failed ? (
						'Not added. Your words are back.'
					) : adding ? (
						'Untangling…'
					) : (
						// Two lines at most, as this stays in sight. A screen reader still gets all of it.
						<span className="line-clamp-2 wrap-anywhere">{note}</span>
					)}
				</p>
			</form>
			<p id={`${id}-ai`} className="-mt-3 px-1 text-sm text-muted">
				{ai
					? 'To help untangle it, what you write is sent to Google’s Gemini AI. Nothing else is shared.'
					: 'Untangled here. Nothing is sent to an AI.'}
			</p>
		</>
	)
}
