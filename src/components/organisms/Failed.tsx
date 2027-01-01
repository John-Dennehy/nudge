import type { CSSProperties } from 'react'
import { Button } from '@/components/atoms/Button'
import type { NoteColour } from '@/components/atoms/NoteSurface'
import { type ContactLink, ContactLinks } from '@/components/molecules/ContactLinks'
import { TornNote } from '@/components/molecules/TornNote'

interface Props {
	name: string
	/** The step, if the name is the bigger thing's. */
	wayIn: string | null
	/** The bigger thing, if the name is the step's. */
	towards: string | null
	colour: NoteColour
	heading: string
	/** Which go it was. */
	line: string
	/** What may have got in the way. Null when Nudge has nothing to go by. */
	guess: string | null
	/** Something different to try, to go after "Next time". Null without a good idea. */
	otherWay: string | null
	canBeSmaller: boolean
	/**
	 * Usual is for everyday things, the only ones torn up. Unsure is anything Nudge doesn't know, so
	 * it has to be right for all of them. Gentle is for loss and illness, and urgent for danger,
	 * health and money.
	 */
	tone: 'usual' | 'unsure' | 'urgent' | 'gentle'
	/** "Try again now" comes first. */
	canBeNow: boolean
	/** A number they typed, for when it can't wait. */
	contacts: ContactLink[]
	/** Why an undo didn't work, if it didn't. */
	news: string
	onOtherWay: () => void
	onSmaller: () => void
	onAgain: () => void
	onNow: () => void
	onAskWhy: () => void
	onLetGo: () => void
	/** Left out once there's nothing to undo. */
	onUndo?: () => void
}

const at = (place: number) => ({ '--place': place }) as CSSProperties

/** Something failed. It says so, guesses why, and offers a way on. */
export function Failed({
	name,
	wayIn,
	towards,
	colour,
	heading,
	line,
	guess,
	otherWay,
	canBeSmaller,
	tone,
	canBeNow,
	contacts,
	news,
	onOtherWay,
	onSmaller,
	onAgain,
	onNow,
	onAskWhy,
	onLetGo,
	onUndo,
}: Props) {
	const isSerious = tone === 'gentle' || tone === 'urgent'
	const againWords = isSerious ? 'Keep it for another day' : 'Same again, another day'
	return (
		<section aria-labelledby="failed" data-testid="failed" className="rest-of-screen">
			<div data-part className="space-y-2 very-small:space-y-1 motion-safe:animate-rise">
				<h1 id="failed" className="text-headline font-bold text-balance">
					{heading}
				</h1>
				<p className="text-card">{line}</p>
			</div>
			<div data-part>
				<TornNote
					name={name}
					under={wayIn ?? (towards && `For “${towards}”`)}
					colour={colour}
					look={tone === 'usual' ? 'torn' : isSerious ? 'straight' : 'tilted'}
				/>
			</div>
			<p role="status" className="wrap-anywhere empty:hidden">
				{news}
			</p>
			{!isSerious && (
				<div
					data-part
					style={at(5)}
					className="space-y-3 text-card wrap-anywhere very-small:space-y-1 motion-safe:animate-rise"
				>
					{guess ? (
						<p>
							My guess:
							<strong className="block text-card-title font-bold">{guess}</strong>
						</p>
					) : (
						<p>{otherWay ? 'I can’t tell why.' : 'I can’t tell why, and that’s fine.'}</p>
					)}
					<p>{otherWay ? `Next time: ${otherWay}?` : 'What would help?'}</p>
				</div>
			)}
			<div
				data-part
				style={at(6)}
				className="mt-auto grid gap-2 very-small:gap-1 motion-safe:animate-rise wide:mt-4"
			>
				<ContactLinks contacts={contacts} look="quiet" />
				{canBeNow && (
					<Button look="primary" className="btn-main" onClick={onNow}>
						Try again now
					</Button>
				)}
				{otherWay ? (
					<Button look="primary" className="btn-main" onClick={onOtherWay}>
						Try it that way
					</Button>
				) : (
					<>
						{canBeSmaller && (
							<Button look="primary" className="btn-main" onClick={onSmaller}>
								Make it smaller
							</Button>
						)}
						<Button
							look={canBeSmaller || canBeNow ? 'quiet' : 'primary'}
							className="btn-main"
							onClick={onAgain}
						>
							{againWords}
						</Button>
					</>
				)}
				{otherWay && (
					<Button look="quiet" className="btn-main" onClick={onAskWhy}>
						{guess ? 'It was something else' : 'I know why'}
					</Button>
				)}
				<div className="flex flex-wrap justify-center gap-x-6">
					{!otherWay && (
						<Button look="link" onClick={onAskWhy}>
							I know why
						</Button>
					)}
					<Button look="link" onClick={onLetGo}>
						Let it go
					</Button>
					{onUndo && (
						<Button look="ghost" onClick={onUndo}>
							Undo
						</Button>
					)}
				</div>
			</div>
		</section>
	)
}
