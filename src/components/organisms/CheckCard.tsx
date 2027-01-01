import { type CSSProperties, useState } from 'react'
import { Button } from '@/components/atoms/Button'
import type { NoteColour } from '@/components/atoms/NoteSurface'
import { PaperCard } from '@/components/atoms/PaperCard'
import { GuessedPart } from '@/components/molecules/GuessedPart'

interface Part {
	label: string
	words: string
	doubt: string
}

export interface ThingToCheck {
	goalId: string
	name: string
	/** What kind of thing it is, in words. */
	kind: string
	isKindUnsure: boolean
	shown: Part[]
	/** One tap away. */
	rest: Part[]
}

interface Props {
	thing: ThingToCheck
	/** Which screen this is, from 1. */
	place: number
	howMany: number
	/** What changed while they were looking, if anything did. */
	news: string
	/** True for a moment after it shows, so that the second tap of a double tap does nothing. */
	isSettling: boolean
	/** Says whether the rest was in view. */
	onYes: (isRestOpen: boolean) => void
	onFix: () => void
	onLater: () => void
}

const COLOURS: NoteColour[] = ['yellow', 'blue', 'black']
/** In degrees. Small, as a tall card swings further out at its corners. */
const TILTS = [-1.5, 1, -1, 1.5]

const LONG_NAME = 60

const lowerFirst = (words: string) => words.charAt(0).toLowerCase() + words.slice(1)

/** One thing Nudge understood: is that right? */
export function CheckCard({
	thing,
	place,
	howMany,
	news,
	isSettling,
	onYes,
	onFix,
	onLater,
}: Props) {
	const [isRestOpen, setIsRestOpen] = useState(false)
	const { name, kind, isKindUnsure, shown, rest } = thing
	return (
		<section aria-labelledby="check" className="one-screen">
			<div
				data-part
				className="flex flex-wrap items-baseline justify-between gap-x-4 motion-safe:animate-rise"
			>
				<h1 id="check" className="text-headline font-bold">
					Is that right?
				</h1>
				{howMany > 1 && (
					<p>
						{place} of {howMany}
					</p>
				)}
			</div>
			<p role="status" className="font-bold wrap-anywhere empty:hidden">
				{news}
			</p>
			<div data-part>
				<PaperCard
					colour={COLOURS[(place - 1) % COLOURS.length] ?? 'yellow'}
					tilt={TILTS[(place - 1) % TILTS.length] ?? 0}
					isUnsure={isKindUnsure}
					className="space-y-3 very-small:space-y-1.5"
				>
					<h2
						className={`font-bold tracking-tight wrap-anywhere ${name.length > LONG_NAME ? 'text-note-title-long' : 'text-note-title'}`}
					>
						{name}
					</h2>
					<p>{isKindUnsure ? `Not sure: maybe ${lowerFirst(kind)}?` : kind}</p>
					<dl className="space-y-2 very-small:space-y-1">
						{shown.map((part) => (
							<GuessedPart key={part.label} {...part} />
						))}
					</dl>
					{rest.length > 0 && (
						<details
							open={isRestOpen}
							onToggle={(event) => setIsRestOpen(event.currentTarget.open)}
						>
							<summary className="min-h-12 cursor-pointer content-center font-bold underline underline-offset-4 focus-visible:outline-current">
								{rest.map(({ label }, i) => (i ? lowerFirst(label) : label)).join(', and ')}
							</summary>
							<dl className="space-y-2 pt-1">
								{rest.map((part) => (
									<GuessedPart key={part.label} {...part} />
								))}
							</dl>
						</details>
					)}
				</PaperCard>
			</div>
			{/* Only taps and clicks wait: a key press here is never the end of a double tap. */}
			<div
				data-part
				style={{ '--place': 2 } as CSSProperties}
				className={`mt-auto grid gap-3 very-small:grid-cols-2 very-small:gap-x-2 very-small:gap-y-0 motion-safe:animate-rise wide:mt-4 ${isSettling ? 'pointer-events-none' : ''}`}
			>
				<Button look="primary" className="text-xl" onClick={() => onYes(isRestOpen)}>
					Yes
				</Button>
				<Button look="quiet" onClick={onFix}>
					Not quite
				</Button>
				<Button look="link" className="very-small:col-span-2" onClick={onLater}>
					{place < howMany ? 'Leave the rest for later' : 'Leave it for later'}
				</Button>
			</div>
		</section>
	)
}
