import { useEffect, useState } from 'react'

interface Props {
	/** Null when there's nothing to say, or it's said somewhere clearer. */
	saving: 'opening' | 'saving' | 'saved' | 'offline' | null
}

const WORDS = {
	opening: 'Opening your list…',
	saving: 'Saving…',
	saved: 'Saved',
	offline: 'Offline',
}

/** Long enough to notice, short enough not to be one more thing on the screen. */
const SHOW_SAVED_MS = 2500

/**
 * Says that a change is being saved, then for a moment that it was. After that it can't be seen,
 * but screen readers can still find it.
 */
export function SavingNote({ saving }: Props) {
	const [isShown, setIsShown] = useState(false)

	useEffect(() => {
		if (saving === 'saving') setIsShown(true)
		if (saving !== 'saved') return
		const timer = setTimeout(() => setIsShown(false), SHOW_SAVED_MS)
		return () => clearTimeout(timer)
	}, [saving])

	return (
		<p
			role="status"
			className={`text-xs whitespace-nowrap text-muted fades ${isShown || saving === 'offline' ? '' : 'opacity-0'}`}
		>
			{saving && WORDS[saving]}
		</p>
	)
}
