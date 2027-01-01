import { useState } from 'react'
import { Button } from '@/components/atoms/Button'

interface Props {
	/** What ran out of time on its own, and hasn't been put back or let go. */
	names: string[]
	onPutBack: () => void
	onLetGo: () => void
}

/** More names than this would look like a list of failures. */
const FEW = 3

const listed = new Intl.ListFormat('en-GB')

/** One calm line for everything else whose day went by, until the person says what to do with it. */
export function WentBy({ names, onPutBack, onLetGo }: Props) {
	const [areNamed, setAreNamed] = useState(false)
	if (!names.length) return null
	const quoted = listed.format(names.map((name) => `“${name}”`))
	const isMany = names.length > FEW
	const them = names.length === 1 ? 'it' : 'them'
	return (
		<div data-testid="went-by" className="px-1 wrap-anywhere">
			<p>
				{isMany ? (
					<>
						<Button look="link" aria-expanded={areNamed} onClick={() => setAreNamed(!areNamed)}>
							{names.length} things
						</Button>{' '}
					</>
				) : (
					`${quoted} `
				)}
				didn’t happen in time. That’s fine.
			</p>
			{isMany && areNamed && <p>{quoted}</p>}
			<div className="flex flex-wrap gap-x-4">
				<Button look="link" onClick={onPutBack}>
					Put {them} back on my list
				</Button>
				<Button look="link" onClick={onLetGo}>
					Let {them} go
				</Button>
			</div>
		</div>
	)
}
