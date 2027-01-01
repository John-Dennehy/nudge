import { shorten, shortName } from '@/core/shortName'
import type { useFailed } from '@/lib/useFailed'
import { useKept } from '@/lib/useKept'
import { Failed } from './organisms/Failed'
import { GotInTheWay } from './organisms/GotInTheWay'

interface Props {
	failed: ReturnType<typeof useFailed>
	isAskingWhy: boolean
	news: string
	onUndo?: () => void
}

const MOST = 70

/** After something failed: what Nudge makes of it, and what got in the way. */
export default function FailedScreens({ failed, isAskingWhy, news, onUndo }: Props) {
	const { colour } = useKept()
	const { goal, words } = failed
	if (!goal || !words) return null
	if (isAskingWhy)
		return (
			<GotInTheWay
				key={goal.id}
				note={failed.note}
				onType={failed.typeNote}
				onPick={failed.because}
				onSaid={failed.inTheirWords}
			/>
		)
	return (
		<Failed
			key={goal.id}
			{...words}
			// With nothing torn there's room for all of it, and what an urgent call is about matters.
			name={words.tone === 'usual' ? shortName(words.name) : shorten(words.name, MOST)}
			wayIn={words.wayIn && shortName(words.wayIn)}
			towards={words.towards && shortName(words.towards)}
			colour={colour}
			news={news}
			onOtherWay={() => failed.goOn('other-way')}
			onSmaller={() => failed.goOn('smaller')}
			onAgain={() => failed.goOn('again')}
			onNow={failed.tryNow}
			onAskWhy={failed.askWhy}
			onLetGo={() => failed.goOn('let-go')}
			onUndo={onUndo}
		/>
	)
}
