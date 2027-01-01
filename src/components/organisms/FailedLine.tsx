import { Button } from '@/components/atoms/Button'

interface Props {
	/** What failed, the latest first. */
	names: string[]
	/** With just one, and it's hard news. */
	isGentle: boolean
	onLook: () => void
	onPutBack: () => void
	onLetGo: () => void
	onNotNow: () => void
}

/** More names than this would look like a list of failures. */
const FEW = 2

const listed = new Intl.ListFormat('en-GB')

/** One short line above the notes for whatever failed, however much of it there is. */
export function FailedLine({ names, isGentle, onLook, onPutBack, onLetGo, onNotNow }: Props) {
	if (!names.length) return null
	const quoted = names.slice(0, FEW).map((name) => `“${name}”`)
	const more = names.length - quoted.length
	const all = listed.format([...quoted, ...(more ? [`${more} more`] : [])])
	const isOne = names.length === 1
	return (
		<div data-wide data-testid="failed-line" className="wrap-anywhere">
			<p>
				{all} {isOne && isGentle ? 'didn’t happen. That’s all right.' : 'failed. It happens.'}
			</p>
			<div className="flex flex-wrap gap-x-5">
				{isOne ? (
					<Button look="link" onClick={onLook}>
						What next?
					</Button>
				) : (
					<>
						<Button look="link" onClick={onPutBack}>
							Keep them
						</Button>
						<Button look="link" onClick={onLetGo}>
							Let them go
						</Button>
					</>
				)}
				<Button look="ghost" className="px-0" onClick={onNotNow}>
					Not now
				</Button>
			</div>
		</div>
	)
}
