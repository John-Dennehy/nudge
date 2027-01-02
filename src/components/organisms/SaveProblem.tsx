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

/** For when the server can't be reached, whether that's the connection or the server itself. */
const OFFLINE = {
	onDevice: {
		brief: 'Offline. It’s all kept on this device.',
		full: 'Offline. Changes are kept on this device and saved when you’re back.',
	},
	onPage: {
		brief: 'Offline. Please keep this page open, and it’ll all save once you’re back.',
		full: 'Offline. Please keep this page open: this device has no room to keep your latest changes. They’ll save by themselves once you’re back.',
	},
}

interface Props {
	isOffline: boolean
	/** This device had no room for some of it, so it goes if the page is closed. */
	isOnlyOnPage?: boolean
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
	isOnlyOnPage = false,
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

	const place = isOnlyOnPage ? 'this page, so please keep it open' : 'this device'
	let words = ''
	if (isOffline && !isOutranked)
		words = OFFLINE[isOnlyOnPage ? 'onPage' : 'onDevice'][isBrief ? 'brief' : 'full']
	else if (isOffline) words = ''
	else if (isNews)
		words = `${notSaved?.what} ${notSaved?.isOnlyEarly ? 'can’t be saved yet' : 'couldn’t be saved'}.`
	else if (notSaved?.isOnlyEarly)
		words = `${notSaved.what} will save by itself once its date comes. Until then it’s only on ${place}.`
	else if (notSaved) words = `${notSaved.what} still couldn’t be saved. It’s only on ${place}.`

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
					{isOnlyOnPage
						? 'Nothing’s lost, but it’s only on this page for now, so please keep it open.'
						: `Nothing’s lost: it’s still here on this device${isBrief ? '' : ', just not on your others'}.`}
					{!isBrief && ` ${notSaved?.whatNext}`}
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
