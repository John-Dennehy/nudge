import { cva } from 'class-variance-authority'
import type { NoteColour } from '@/components/atoms/NoteSurface'

const noteLook = cva(
	'col-start-1 row-start-1 flex min-h-torn border-3 px-note-side py-4 text-start very-small:py-2',
	{
		variants: {
			colour: {
				yellow: 'border-transparent bg-yellow text-near-black',
				blue: 'border-transparent bg-blue text-white',
				black: 'border-near-black bg-near-black text-white dark:border-white',
				white: 'border-near-black bg-white text-near-black',
			},
			/** Each half is the whole note, cut along the same tear, so that the words match up. */
			half: {
				left: 'torn-left motion-safe:animate-tear-left',
				right: 'torn-right motion-safe:animate-tear-right',
				none: '',
			},
		},
	},
)

interface Props {
	name: string
	/** The step it was, or what it was a step of. */
	under: string | null
	colour: NoteColour
	/** False leaves it in one piece, for when tearing it up would jar. */
	isTorn: boolean
}

const LONG_NAME = 32

/** The note they picked, torn in two. It's torn from the start, and only the tearing is animated. */
export function TornNote({ name, under, colour, isTorn }: Props) {
	const size = name.length > LONG_NAME ? 'text-note-title-long' : 'text-note-title'
	const words = (
		<span className="min-w-0 wrap-anywhere">
			<span className={`block font-bold tracking-tight ${size}`}>{name}</span>
			{under && <span className="mt-1 block">{under}</span>}
		</span>
	)
	return (
		<div
			data-testid="failed-note"
			className={`grid ${isTorn ? 'max-w-torn-note px-2 pb-5 very-small:pb-3' : ''}`}
		>
			<div className={noteLook({ colour, half: isTorn ? 'left' : 'none' })}>{words}</div>
			{isTorn && (
				<div aria-hidden className={noteLook({ colour, half: 'right' })}>
					{words}
				</div>
			)}
		</div>
	)
}
