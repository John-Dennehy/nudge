import type { CSSProperties, ReactNode } from 'react'
import { Button } from '@/components/atoms/Button'
import { WithRoom } from '@/components/atoms/WithRoom'
import type { ThingToCheck } from './CheckCard'

interface Props {
	things: ThingToCheck[]
	/** True when others came first, each on a screen of its own. */
	isTheRest: boolean
	news: string
	/** Something else to say above it. */
	notice?: ReactNode
	onYes: () => void
	/** Opens one of them, to put it right. */
	onFix: (goalId: string) => void
	onLater: () => void
}

/**
 * The small, clear things, all on one screen with one yes. Ten of them one by one would be a chore,
 * when there's next to nothing to check. However many there are, the ways on stay in reach.
 */
export function CheckTogether({ things, isTheRest, news, notice, onYes, onFix, onLater }: Props) {
	return (
		<section aria-labelledby="check" className="one-screen">
			<div data-part className="space-y-2 motion-safe:animate-rise">
				{isTheRest && <p className="text-card">Nearly there</p>}
				<h1 id="check" className="text-headline font-bold text-balance">
					{isTheRest ? 'And these. All right?' : 'Are these right?'}
				</h1>
				{/* Just fits on one line of a small phone with huge text, so the first of them shows. */}
				<p className="huge-text:tracking-tight">Tap any that isn’t.</p>
			</div>
			<p role="status" className="font-bold empty:hidden">
				{news}
			</p>
			{notice}
			<ul
				className="huge-text:-mt-3 motion-safe:animate-rise"
				style={{ '--place': 1 } as CSSProperties}
			>
				{things.map(({ goalId, name, minutes, day }) => (
					<li key={goalId} data-part className="border-b-2 border-edge last:border-0">
						{/* Scrolls clear of the buttons at the foot when the keyboard gets here. */}
						<button
							type="button"
							className="flex min-h-12 w-full scroll-mb-40 flex-wrap items-baseline justify-between gap-x-4 py-2.5 text-start wrap-anywhere active:opacity-80"
							onClick={() => onFix(goalId)}
						>
							<span className="sr-only">Change </span>
							<span className="min-w-0 text-xl font-bold">{name}</span>
							<span>
								{minutes}
								{day && `, by ${day}`}
							</span>
						</button>
					</li>
				))}
			</ul>
			<div
				data-part
				className="mt-auto grid gap-1 bg-paper pt-3 tall-enough:sticky tall-enough:bottom-0 tall-enough:pb-3 huge-text:contents wide:mt-4"
			>
				<Button look="primary" className="btn-main stays-in-sight" onClick={onYes}>
					<span>
						Yes, all<WithRoom> of them</WithRoom>
					</span>
				</Button>
				<Button look="link" className="text-card" onClick={onLater}>
					Leave these for later
				</Button>
			</div>
		</section>
	)
}
