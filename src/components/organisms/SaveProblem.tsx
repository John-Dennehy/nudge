import { useRef, useState } from 'react'
import { Button } from '@/components/atoms/Button'

export interface NotSaved {
	/** Differs for each problem, so that words about one never turn up beside another. */
	about: string
	/** Starts a sentence, such as “Paint the fence” or Your change to “Paint the fence”. */
	what: string
	/** Why, if that's known, and what happens next or what the person can do about it. */
	whatNext: string
	/** It has a date that hasn't come yet, and will save by itself once it has. */
	isOnlyEarly?: boolean
	/** False once they've been told, on this visit or an earlier one. */
	isNews: boolean
}

/** How news looks that's hard to miss. */
export const NEWS = 'space-y-3 border-3 border-near-black bg-yellow p-5 text-near-black'

interface Props {
	isOffline: boolean
	notSaved: NotSaved | null
	/** Something more important is above the notes, so the header says they're offline instead. */
	isOutranked?: boolean
	/** Keeps the news short, to leave room for the task being done just below it. */
	isBrief: boolean
	isTrying: boolean
	onTryAgain: () => void
	onUnderstood: () => void
}

/**
 * Says when changes aren't reaching the server, what that means and what to do about it. Something
 * the server won't take is hard to miss at first, and one quiet line after that.
 */
export function SaveProblem({
	isOffline,
	notSaved,
	isOutranked = false,
	isBrief,
	isTrying,
	onTryAgain,
	onUnderstood,
}: Props) {
	const [triedAbout, setTriedAbout] = useState<string | null>(null)
	const tryAgainButton = useRef<HTMLButtonElement>(null)
	const line = useRef<HTMLParagraphElement>(null)
	const isNews = !isOffline && notSaved?.isNews
	const tryAgain = () => {
		setTriedAbout(notSaved?.about ?? null)
		onTryAgain()
	}

	let words = ''
	if (isOffline && !isOutranked)
		words = isBrief
			? 'Offline. It’s all kept on this device.'
			: 'Offline. Changes are kept on this device and saved when you’re back.'
	else if (isOffline) words = ''
	else if (isNews)
		words = `${notSaved?.what} ${notSaved?.isOnlyEarly ? 'can’t be saved yet' : 'couldn’t be saved'}.`
	else if (notSaved?.isOnlyEarly)
		words = `${notSaved.what} will save by itself once its date comes. Until then it’s only on this device.`
	else if (notSaved) words = `${notSaved.what} still couldn’t be saved. It’s only on this device.`

	let look = 'sr-only'
	if (isNews) look = NEWS
	else if (words) look = 'flex flex-wrap items-center gap-x-2'

	// Always here, as screen readers only read out words that turn up in a place they already know.
	return (
		<div data-wide className={look}>
			<p
				ref={line}
				role="status"
				tabIndex={-1}
				className={`min-w-0 wrap-anywhere ${isNews ? 'text-xl font-bold' : ''}`}
			>
				{words}
			</p>
			{isNews && (
				<p className="max-w-3xl">
					{isBrief
						? 'Nothing’s lost: it’s still here on this device.'
						: `Nothing’s lost: it’s still here on this device, just not on your others. ${notSaved?.whatNext}`}
				</p>
			)}
			{!isOffline && notSaved && (
				<div className="flex flex-wrap items-center gap-x-4">
					{/* It can't go any sooner, so there's nothing to try. */}
					{!notSaved.isOnlyEarly && (
						<Button
							ref={tryAgainButton}
							look={isNews ? 'quiet' : 'link'}
							aria-disabled={isTrying}
							onClick={tryAgain}
						>
							{isTrying ? 'Trying…' : 'Try again'}
						</Button>
					)}
					{isNews && (
						<Button
							look={notSaved.isOnlyEarly ? 'quiet' : 'link'}
							onClick={() => {
								// This button is about to go. The one beside it stays, or else the words above.
								const stays = tryAgainButton.current ?? line.current
								stays?.focus()
								onUnderstood()
							}}
						>
							OK, got it
						</Button>
					)}
					{triedAbout === notSaved.about && !isTrying && <p role="status">Not this time, sorry.</p>}
				</div>
			)}
		</div>
	)
}
