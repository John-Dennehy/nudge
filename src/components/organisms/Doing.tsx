import type { CSSProperties } from 'react'
import { Button } from '@/components/atoms/Button'
import type { NoteColour } from '@/components/atoms/NoteSurface'

/** What a picked note's heading grows into. */
export const DOING_ID = 'doing'

interface Props {
	/** The note's own. The whole page takes it on: see styles.css. */
	colour: NoteColour
	heading: string
	/** They've been away for a while, and come back to it. */
	cameBack: boolean
	/** The bigger thing it's for, if the heading doesn't say. */
	towards: string | null
	/** Null when one of the links is the way to begin. */
	firstStep: string | null
	/** What they typed themselves, one tap away: a number, an address or a page. */
	contacts: { label: string; href: string; isAnotherPage: boolean }[]
	opener: { label: string; words: string } | null
	doneWhen: string | null
	onDone: () => void
	onNotThisTime: () => void
	onFailed: () => void
}

const LONG_HEADING = 60

/** The one thing being done, with what helps to begin and how to know it's finished. No clock. */
export function Doing({
	colour,
	heading,
	cameBack,
	towards,
	firstStep,
	contacts,
	opener,
	doneWhen,
	onDone,
	onNotThisTime,
	onFailed,
}: Props) {
	return (
		<section
			aria-labelledby={DOING_ID}
			data-doing={colour}
			data-testid="agreed"
			className="rest-of-screen text-card"
		>
			<div data-part className="space-y-3 very-small:space-y-1">
				<p>{cameBack ? 'You’d started this. Still fancy it?' : 'Doing now'}</p>
				<h1
					id={DOING_ID}
					className={`font-bold wrap-anywhere ${heading.length > LONG_HEADING ? 'text-card-title' : 'text-headline text-balance'}`}
				>
					{heading}
				</h1>
				{towards && <p className="wrap-anywhere">A step towards “{towards}”</p>}
			</div>
			<div
				data-part
				style={{ '--place': 4 } as CSSProperties}
				className="space-y-4 very-small:space-y-2 motion-safe:animate-rise"
			>
				{firstStep && <p className="text-first-step font-bold wrap-anywhere">{firstStep}</p>}
				{contacts.map(({ label, href, isAnotherPage }) => (
					<Button key={href} asChild look="primary" className="btn-main w-full">
						<a
							href={href}
							className="wrap-anywhere"
							{...(isAnotherPage ? { target: '_blank', rel: 'noreferrer' } : {})}
						>
							{label}
							{isAnotherPage && <span className="sr-only"> (opens beside Nudge)</span>}
						</a>
					</Button>
				))}
				{opener && (
					<p className="wrap-anywhere">
						{opener.label}
						<br />
						{opener.words}
					</p>
				)}
				{doneWhen && <p className="wrap-anywhere">{doneWhen}</p>}
			</div>
			<div
				data-part
				style={{ '--place': 6 } as CSSProperties}
				className="mt-auto grid gap-2 very-small:gap-0 motion-safe:animate-rise wide:mt-4"
			>
				<Button look="quiet" className="btn-main" onClick={onDone}>
					Done
				</Button>
				<div className="flex flex-wrap justify-center gap-x-6">
					<Button look="link" className="text-card" onClick={onNotThisTime}>
						Not this time
					</Button>
					<Button look="ghost" className="text-base" onClick={onFailed}>
						It failed
					</Button>
				</div>
			</div>
		</section>
	)
}
