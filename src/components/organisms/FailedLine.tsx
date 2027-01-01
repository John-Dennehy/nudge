import { Button } from '@/components/atoms/Button'

interface Props {
	/** What failed, or the words about it that they never finished. */
	words: string
	about: 'one' | 'several' | 'halfSaid'
	onLook: () => void
	onPutBack: () => void
	onLetGo: () => void
	onNotNow: () => void
}

/** One short line above the notes, with what they can do about it. */
export function FailedLine({ words, about, onLook, onPutBack, onLetGo, onNotNow }: Props) {
	return (
		<div data-wide data-testid="failed-line" className="wrap-anywhere">
			<p>{words}</p>
			<div className="flex flex-wrap gap-x-5">
				{about === 'several' ? (
					<>
						<Button look="link" onClick={onPutBack}>
							Keep them
						</Button>
						<Button look="link" onClick={onLetGo}>
							Let them go
						</Button>
					</>
				) : (
					<Button look="link" onClick={onLook}>
						{about === 'one' ? 'What next?' : 'Finish it'}
					</Button>
				)}
				<Button look="ghost" className="px-0" onClick={onNotNow}>
					Not now
				</Button>
			</div>
		</div>
	)
}
