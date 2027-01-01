import type { CSSProperties } from 'react'
import { Button } from '@/components/atoms/Button'
import { PaperCard } from '@/components/atoms/PaperCard'

interface Props {
	name: string
	onAnswer: (isAll: boolean) => void
	onNotSure: () => void
}

const LONG_NAME = 60

/** When the last step Nudge knows of is done, only the person can say if that's the whole thing. */
export function IsThatAll({ name, onAnswer, onNotSure }: Props) {
	const isLong = name.length > LONG_NAME
	return (
		<section aria-labelledby="is-that-all" className="rest-of-screen">
			<h1
				id="is-that-all"
				data-part
				className="text-headline font-bold text-balance motion-safe:animate-rise"
			>
				Is that all of it?
			</h1>
			<div data-part>
				<PaperCard colour="blue" tilt={isLong ? 0 : 2} isUnsure={false}>
					<h2
						className={`font-bold tracking-tight wrap-anywhere ${isLong ? 'text-note-title-long' : 'text-card-title'}`}
					>
						{name}
					</h2>
				</PaperCard>
			</div>
			<div
				data-part
				style={{ '--place': 2 } as CSSProperties}
				className="mt-auto grid gap-3 very-small:gap-1 motion-safe:animate-rise wide:mt-4"
			>
				<Button look="primary" className="btn-main" onClick={() => onAnswer(true)}>
					Yes, that’s all of it
				</Button>
				<Button look="quiet" className="text-card" onClick={() => onAnswer(false)}>
					There’s more to do
				</Button>
				<Button look="link" className="text-card" onClick={onNotSure}>
					Not sure yet
				</Button>
			</div>
		</section>
	)
}
