import type { CSSProperties } from 'react'
import { Button } from '@/components/atoms/Button'
import type { ThingToCheck } from './CheckCard'

/** With more than this, the way out goes at the top, so nobody has to go past them all for it. */
const FITS_A_SCREEN = 6

interface Props {
	things: ThingToCheck[]
	/** True when others came first, each on a screen of its own. */
	isTheRest: boolean
	news: string
	/** True for a moment after it shows, so that the second tap of a double tap does nothing. */
	isSettling: boolean
	onYes: () => void
	/** Opens one of them, to put it right. */
	onFix: (goalId: string) => void
	onLater: () => void
}

/**
 * The small, clear things, all on one screen with one yes. Ten of them one by one would be a chore,
 * when there's next to nothing to check.
 */
export function CheckTogether({
	things,
	isTheRest,
	news,
	isSettling,
	onYes,
	onFix,
	onLater,
}: Props) {
	const isLong = things.length > FITS_A_SCREEN
	const later = (
		<Button look="link" onClick={onLater}>
			Leave these for later
		</Button>
	)
	return (
		<section aria-labelledby="check" className="one-screen">
			<div data-part className="space-y-2 motion-safe:animate-rise">
				<h1 id="check" className="text-headline font-bold text-balance">
					{isTheRest ? 'And these. All right?' : 'Are these right?'}
				</h1>
				<p>Tap any that isn’t.</p>
				{isLong && later}
			</div>
			<p role="status" className="font-bold empty:hidden">
				{news}
			</p>
			<ul
				className={`space-y-3 motion-safe:animate-rise ${isSettling ? 'pointer-events-none' : ''}`}
				style={{ '--place': 1 } as CSSProperties}
			>
				{things.map(({ goalId, name, kind, isKindUnsure, shown }) => (
					<li key={goalId} data-part>
						<button
							type="button"
							className={`springy w-full min-w-0 border-3 border-edge bg-surface px-4 py-3 text-start wrap-anywhere active:opacity-80 motion-safe:active:scale-98 ${isKindUnsure ? 'border-dashed' : ''}`}
							onClick={() => onFix(goalId)}
						>
							<span className="sr-only">Change </span>
							<span className="block text-xl font-bold">{name}</span>
							{isKindUnsure && (
								<span className="block">
									{`Not sure: maybe ${kind.charAt(0).toLowerCase()}${kind.slice(1)}?`}
								</span>
							)}
							<span className="flex flex-wrap gap-x-3 gap-y-1.5 pt-1">
								{shown.map(({ label, words, doubt }) => (
									<span
										key={label}
										className={doubt ? 'border-2 border-dashed border-current px-1.5' : ''}
									>
										{label}: {words}
										{doubt && <span className="sr-only">. {doubt}</span>}
									</span>
								))}
							</span>
						</button>
					</li>
				))}
			</ul>
			<div
				data-part
				className={`mt-auto grid gap-3 wide:mt-4 ${isSettling ? 'pointer-events-none' : ''}`}
			>
				<p className="text-center text-sm text-muted">
					A dashed outline means Nudge is only guessing.
				</p>
				<Button look="primary" className="text-xl" onClick={onYes}>
					Yes, all of them
				</Button>
				{!isLong && later}
			</div>
		</section>
	)
}
