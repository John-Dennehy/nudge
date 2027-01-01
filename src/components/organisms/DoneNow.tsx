import type { CSSProperties } from 'react'
import { Button } from '@/components/atoms/Button'
import { UndoSlip } from '@/components/molecules/UndoSlip'

interface Props {
	/** Something true about what they did. */
	line: string
	/** Why an undo didn't work, if it didn't. */
	news: string
	/** Left out once there's nothing to undo. */
	onUndo?: () => void
	/** The bigger thing this may have been the last of. */
	mayBeAll: string | null
	onAskIfAll: () => void
	/** What to call having another go. Null when there's nothing to pick. */
	anotherWords: string | null
	onAnother: () => void
	onEnough: () => void
}

/** "Done.", stamped. */
export function DoneNow({
	line,
	news,
	onUndo,
	mayBeAll,
	onAskIfAll,
	anotherWords,
	onAnother,
	onEnough,
}: Props) {
	return (
		<section aria-labelledby="done" data-testid="done" className="one-screen overflow-x-clip">
			<h1 id="done" data-part className="text-headline font-bold text-balance wrap-anywhere">
				<span className="stamp motion-safe:animate-slam">Done. </span>
				<span style={{ '--place': 4 } as CSSProperties} className="block motion-safe:animate-rise">
					{line}
				</span>
			</h1>
			<p role="status" className="wrap-anywhere empty:hidden">
				{news}
			</p>
			<div
				data-part
				style={{ '--place': 5 } as CSSProperties}
				className="flex flex-wrap gap-x-6 motion-safe:animate-rise"
			>
				{onUndo && <UndoSlip onUndo={onUndo} />}
				{mayBeAll && (
					<Button look="link" className="text-start wrap-anywhere" onClick={onAskIfAll}>
						Is that all of {mayBeAll}?
					</Button>
				)}
			</div>
			<div
				data-part
				style={{ '--place': 6 } as CSSProperties}
				className="mt-auto grid gap-2 motion-safe:animate-rise wide:mt-4"
			>
				{anotherWords && (
					<Button look="primary" className="btn-main" onClick={onAnother}>
						{anotherWords}
					</Button>
				)}
				<Button
					look={anotherWords ? 'link' : 'primary'}
					className={anotherWords ? 'text-card' : 'btn-main'}
					onClick={onEnough}
				>
					That’ll do for now
				</Button>
			</div>
		</section>
	)
}
