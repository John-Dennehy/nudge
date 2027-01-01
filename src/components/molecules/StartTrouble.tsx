/**
 * For when the rest of Nudge is slow to load, or can't. It's in the page from the start, as nothing
 * could add it later, and a class on the page shows the one that's true (lib/starting.ts).
 */
export function StartTrouble({ isList = false }: { isList?: boolean }) {
	const safe = isList ? 'Your list is safe.' : 'What you’ve typed is still in the box.'
	return (
		<div role="alert" className="font-bold">
			<p className="hidden slow-start:block">
				Nudge is taking a while to load. {safe} Keep this page open, and it’ll carry on when it can.
			</p>
			<p className="hidden failed-start:block">
				Part of Nudge didn’t load. {safe}{' '}
				{isList ? 'Try loading this page again.' : 'Copy it before you load this page again.'}
			</p>
		</div>
	)
}
