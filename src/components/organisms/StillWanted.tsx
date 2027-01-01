import { Button } from '@/components/atoms/Button'

interface Props {
	/** In its quotation marks. */
	name: string
	/** What it's a step of, if it is one. Letting go of a step never lets go of that. */
	stepOf: string | null
	onKeep: () => void
	onLetGo: () => void
	onNotNow: () => void
}

/** Asked once, after the days Nudge guessed have gone by a few times. */
export function StillWanted({ name, stepOf, onKeep, onLetGo, onNotNow }: Props) {
	return (
		<div data-wide data-testid="still-wanted" className="wrap-anywhere">
			<p>
				Still want to do {name}
				{stepOf && `, for ${stepOf}`}?
			</p>
			<div className="flex flex-wrap gap-x-5">
				<Button look="link" onClick={onKeep}>
					Yes, keep it
				</Button>
				<Button look="link" onClick={onLetGo}>
					{stepOf ? 'Try another step' : 'Let it go'}
				</Button>
				<Button look="ghost" className="px-0" onClick={onNotNow}>
					Not now
				</Button>
			</div>
		</div>
	)
}
