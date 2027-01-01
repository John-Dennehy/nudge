import { type FormEvent, useEffect, useRef } from 'react'
import { Button } from '@/components/atoms/Button'
import { GrowingBox } from '@/components/atoms/GrowingBox'

/** For moving straight to the box, ready to type in. */
export const NEW_THOUGHT_ID = 'new-thought'

/** The most the server takes in one go (core/events.ts). */
const MOST_LETTERS = 4000

interface Props {
	/** What's in the box. It's kept outside, so that it outlasts this screen. */
	text: string
	onType: (text: string) => void
	onDone: () => void
	isReading: boolean
	/** What came of "I'm done", when there's anything to say. */
	news: string
	/** Where the words go to be read. Null until that's known. */
	privacy: string | null
	/** Back to the notes, when there are any. What's typed stays. */
	onBack?: () => void
}

/**
 * A place to empty your head. It listens: nothing on here changes, suggests or counts until the
 * person says they're done, however long they pause.
 */
export function TipOut({ text, onType, onDone, isReading, news, privacy, onBack }: Props) {
	const box = useRef<HTMLTextAreaElement>(null)
	// The box can be typed in from the moment it shows, which is before this runs for the first time.
	// biome-ignore lint/correctness/useExhaustiveDependencies: only for what was there first
	useEffect(() => {
		if (box.current?.value && !text) onType(box.current.value)
	}, [])

	const submit = (event: FormEvent) => {
		event.preventDefault()
		onDone()
	}

	return (
		<form onSubmit={submit} className="one-screen" aria-label="What’s in your head?">
			<h1 data-part className="text-headline font-bold">
				<label htmlFor={NEW_THOUGHT_ID}>What’s in your head?</label>
			</h1>
			<p data-part id="how-to-tip-out">
				One thing or twenty, as messy as you like.
			</p>
			<div data-part>
				<GrowingBox
					ref={box}
					id={NEW_THOUGHT_ID}
					value={text}
					onChange={(event) => onType(event.target.value)}
					onKeyDown={(event) => {
						if (event.key === 'Enter' && (event.metaKey || event.ctrlKey)) onDone()
					}}
					readOnly={isReading}
					maxLength={MOST_LETTERS}
					autoComplete="off"
					aria-describedby="how-to-tip-out"
					className="min-h-44 scroll-mt-16 p-4 text-xl leading-relaxed very-small:min-h-28"
				/>
			</div>
			<div data-part className="mt-auto space-y-3 wide:mt-0">
				<p role="status" className="font-bold empty:hidden">
					{news}
				</p>
				<Button type="submit" look="primary" aria-disabled={isReading} className="w-full text-xl">
					{isReading ? 'Just reading it…' : 'I’m done'}
				</Button>
				{onBack && (
					<Button look="link" className="w-full" onClick={onBack}>
						Back
					</Button>
				)}
				{/* Room is held for it, so that nothing moves when it turns up. */}
				<p className="min-h-10 text-center text-sm text-muted">{privacy}</p>
			</div>
		</form>
	)
}
