interface Props {
	/** Names of what Nudge has stopped bringing up steps for, for a while. */
	resting: string[]
	fullListHref: string
}

/** More names than this are only counted. */
const FEW = 3

const listed = new Intl.ListFormat('en-GB')

/** Stands in for the notes when no goal is ready to start. */
export function NothingToPick({ resting, fullListHref }: Props) {
	const names = listed.format(resting.map((name) => `“${name}”`))
	return (
		<section aria-labelledby="nothing-to-pick" className="space-y-3 wrap-anywhere">
			<h1 id="nothing-to-pick" className="text-headline font-bold">
				Nothing to pick just now.
			</h1>
			{resting.length > 0 && (
				<p>
					{resting.length > FEW ? `${resting.length} bigger things` : names}{' '}
					{resting.length === 1 ? 'is' : 'are'} having a rest. There’s a small step{' '}
					{resting.length === 1 ? 'for it' : 'for each'} whenever you want one,{' '}
					<a className="underline" href={fullListHref}>
						in your list
					</a>
					.
				</p>
			)}
			<p>Got something in your head? Pop it in below.</p>
		</section>
	)
}
