import { Button } from '@/components/atoms/Button'

interface Props {
	name: string
	isSettling: boolean
	onAnswer: (isAll: boolean) => void
}

/** When the last step Nudge knows of is done, only the person can say if that's the whole job. */
export function IsThatAll({ name, isSettling, onAnswer }: Props) {
	return (
		<section aria-labelledby="is-that-all" className="panel space-y-4 p-5 sm:p-6">
			<h2 id="is-that-all" className="text-2xl font-bold wrap-anywhere">
				Is that all of “{name}”?
			</h2>
			<div className={`flex flex-wrap gap-3 ${isSettling ? 'pointer-events-none' : ''}`}>
				<Button look="primary" onClick={() => onAnswer(true)}>
					That’s all of it
				</Button>
				<Button look="quiet" onClick={() => onAnswer(false)}>
					There’s more to do
				</Button>
			</div>
		</section>
	)
}
