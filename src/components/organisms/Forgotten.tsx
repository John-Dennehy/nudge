import { Button } from '@/components/atoms/Button'

/** After "Forget this one". It stays until they do something else, so there's no rush to undo it. */
export function Forgotten({ name, onUndo }: { name: string | null; onUndo: () => void }) {
	return (
		name && (
			<p className="flex flex-wrap items-center gap-x-3 wrap-anywhere">
				“{name}” is gone.
				<Button look="link" onClick={onUndo}>
					Undo
				</Button>
			</p>
		)
	)
}
