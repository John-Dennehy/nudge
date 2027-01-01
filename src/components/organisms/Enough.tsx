import type { CSSProperties } from 'react'
import { Button } from '@/components/atoms/Button'

interface Props {
	/** How many they've done today, or "No rush." */
	heading: string
	words: string
	onBack: () => void
}

/** Stopping for now. There's nothing to do here but go. */
export function Enough({ heading, words, onBack }: Props) {
	return (
		<section aria-labelledby="enough" className="rest-of-screen">
			<h1 id="enough" data-part className="text-headline font-bold motion-safe:animate-rise">
				{heading}
			</h1>
			<p
				data-part
				style={{ '--place': 1 } as CSSProperties}
				className="text-2xl motion-safe:animate-rise"
			>
				{words}
			</p>
			<Button
				data-part
				look="primary"
				style={{ '--place': 3 } as CSSProperties}
				className="btn-main mt-auto motion-safe:animate-rise wide:mt-4"
				onClick={onBack}
			>
				Back to my notes
			</Button>
		</section>
	)
}
