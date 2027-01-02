import { type ComponentProps, type CSSProperties, type ReactNode, useState } from 'react'
import { Button } from '@/components/atoms/Button'
import type { NoteColour } from '@/components/atoms/NoteSurface'
import { PaperCard } from '@/components/atoms/PaperCard'
import { WithRoom } from '@/components/atoms/WithRoom'

interface Line {
	label: string
	words: string
	/** It reads clearly without its label, which is then only for screen readers. */
	isClear?: boolean
}

export interface ThingToCheck {
	goalId: string
	name: string
	/** Said once, in the heading, with a dashed card. */
	isUnsure: boolean
	lines: Line[]
	/** One tap away. */
	more: Line[]
	/** How long it takes, and the day if they gave one, for when it's one of many. */
	minutes: string
	day: string | null
}

interface Props {
	thing: ThingToCheck
	/** Which screen this is, for its colour and its tilt. */
	place: number
	/** There were others, and this is the last. */
	isLast: boolean
	/** There are more after this. */
	isMoreAfter: boolean
	/** What changed while they were looking, if anything did. */
	news: string
	/** Something else to say above it. */
	notice?: ReactNode
	/** Says whether the rest was in view. */
	onYes: (isMoreOpen: boolean) => void
	onFix: () => void
	onLater: () => void
}

const COLOURS: NoteColour[] = ['black', 'blue', 'white', 'yellow']
/** In degrees. */
const TILTS = [-3, 2, -1.5, 1.5, -2]

const LONG_NAME = 60

const Lines = ({ lines, ...rest }: { lines: Line[] } & ComponentProps<'dl'>) => (
	<dl className="wrap-anywhere" {...rest}>
		{lines.map(({ label, words, isClear }) => (
			<div key={label}>
				<dt className={isClear ? 'sr-only' : 'inline'}>{label}: </dt>
				<dd className="inline">{words}</dd>
			</div>
		))}
	</dl>
)

/** One thing Nudge understood: is that right? */
export function CheckCard({
	thing,
	place,
	isLast,
	isMoreAfter,
	news,
	notice,
	onYes,
	onFix,
	onLater,
}: Props) {
	const [isMoreOpen, setIsMoreOpen] = useState(false)
	const { name, isUnsure, lines, more } = thing
	const isLong = name.length > LONG_NAME
	return (
		<section aria-labelledby="check" className="one-screen">
			<div data-part className="motion-safe:animate-rise">
				{isLast && <p className="mb-3 text-card very-small:mb-1">Nearly there</p>}
				<h1 id="check" className="text-headline font-bold text-balance">
					{isUnsure ? (
						<>
							Not sure<WithRoom> about this one</WithRoom>.
						</>
					) : (
						'Is that right?'
					)}
				</h1>
			</div>
			<p role="status" className="font-bold wrap-anywhere empty:hidden">
				{news}
			</p>
			{notice}
			<div data-part>
				<PaperCard
					colour={COLOURS[place % COLOURS.length] ?? 'yellow'}
					// A tall one would lean off the side of a phone.
					tilt={isLong || isMoreOpen ? 0 : (TILTS[place % TILTS.length] ?? 0)}
					isUnsure={isUnsure}
					className="space-y-4 text-card very-small:space-y-1.5"
				>
					<h2
						className={`font-bold tracking-tight wrap-anywhere ${isLong ? 'text-note-title-long' : 'text-card-title'}`}
					>
						{name}
					</h2>
					<Lines lines={lines} />
					{isMoreOpen ? (
						// The link they pressed has gone, so the keyboard carries on from here.
						<Lines lines={more} tabIndex={-1} ref={(rest) => rest?.focus()} />
					) : (
						<button
							type="button"
							className="-mb-3 min-h-11 text-base underline underline-offset-4 focus-visible:outline-current"
							onClick={() => setIsMoreOpen(true)}
						>
							More about this
						</button>
					)}
				</PaperCard>
			</div>
			<div
				data-part
				style={{ '--place': 2 } as CSSProperties}
				className="mt-auto grid gap-3 very-small:grid-cols-2 very-small:gap-x-2 very-small:gap-y-0 huge-text:contents motion-safe:animate-rise wide:mt-4"
			>
				<Button
					look="primary"
					className="btn-main stays-in-sight"
					onClick={() => onYes(isMoreOpen)}
				>
					{/* One piece, or the button puts a gap between the parts. */}
					<span>Yes{isUnsure && <WithRoom>, that’s it</WithRoom>}</span>
				</Button>
				<Button look="quiet" className="text-card" onClick={onFix}>
					Not quite
				</Button>
				<Button look="link" className="text-card very-small:col-span-2" onClick={onLater}>
					{isMoreAfter ? 'Leave the rest for later' : 'Leave it for later'}
				</Button>
			</div>
		</section>
	)
}
