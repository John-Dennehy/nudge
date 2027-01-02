import { type CSSProperties, useId, useState } from 'react'
import { Button } from '@/components/atoms/Button'
import { GrowingBox } from '@/components/atoms/GrowingBox'

export type Reason = 'too-big' | 'too-tired' | 'distracted' | 'not-wanted'

const REASONS: [Reason, string][] = [
	['too-big', 'Too big'],
	['too-tired', 'Too tired'],
	['distracted', 'Got distracted'],
	['not-wanted', 'Don’t want to'],
]

interface Props {
	/** Words of their own, if they want to add any. They're kept as they're typed. */
	note: string
	onType: (note: string) => void
	onPick: (reason: Reason) => void
	/** Their own words are all there is to say. */
	onSaid: () => void
}

const MAX_NOTE = 1000

/** One tap says it. Typing is there for anyone who wants it, and never in the way. */
export function GotInTheWay({ note, onType, onPick, onSaid }: Props) {
	const [isOpen, setIsOpen] = useState(note !== '')
	const boxId = useId()
	return (
		<section aria-labelledby="why" data-testid="why" className="rest-of-screen">
			<h1
				id="why"
				data-part
				className="text-headline font-bold text-balance motion-safe:animate-rise"
			>
				What got in the way?
			</h1>
			<div data-part className="grid gap-3 very-small:gap-2">
				{REASONS.map(([reason, words], i) => (
					<Button
						key={reason}
						look="quiet"
						style={{ '--place': i + 1 } as CSSProperties}
						className="btn-main motion-safe:animate-rise"
						onClick={() => onPick(reason)}
					>
						{words}
					</Button>
				))}
			</div>
			{isOpen ? (
				<form
					data-part
					className="grid gap-2"
					onSubmit={(event) => {
						event.preventDefault()
						if (note.trim()) onSaid()
					}}
				>
					<label htmlFor={boxId} className="font-bold">
						In your own words
					</label>
					<GrowingBox
						id={boxId}
						// They've just asked for it. Coming back to words already there leaves the page alone.
						autoFocus={note === ''}
						isOneAnswer
						value={note}
						maxLength={MAX_NOTE}
						className="p-3"
						onChange={(event) => onType(event.target.value)}
					/>
					<Button type="submit" look="primary" disabled={!note.trim()}>
						That’s what it was
					</Button>
				</form>
			) : (
				<Button data-part look="link" className="self-start" onClick={() => setIsOpen(true)}>
					Say it in my own words
				</Button>
			)}
		</section>
	)
}
