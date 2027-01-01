import { Button } from '@/components/atoms/Button'

interface Props {
	/** What happened. Left out where the screen already says. */
	words?: string
	onUndo: () => void
}

/**
 * After something that could have been a slip. It stays until they do something else, so there's no
 * rush to undo it.
 */
export function UndoSlip({ words, onUndo }: Props) {
	return (
		<p data-slip tabIndex={-1} className="flex flex-wrap items-center gap-x-3 wrap-anywhere">
			{words}
			<Button look="link" onClick={onUndo}>
				Undo
			</Button>
		</p>
	)
}
