import type { ReactNode } from 'react'
import { beginningFor } from '@/core/begin'
import { callIt } from '@/core/distress'
import { enoughLine } from '@/core/doneLine'
import { minutesOf } from '@/core/kinds'
import { readyGoals } from '@/core/nudges'
import { shortName } from '@/core/shortName'
import type { NudgeState } from '@/core/types'
import type { useDoing } from '@/lib/useDoing'
import type { useFailed } from '@/lib/useFailed'
import { useKept } from '@/lib/useKept'
import FailedScreens from './FailedScreens'
import { Doing } from './organisms/Doing'
import { DoneNow } from './organisms/DoneNow'
import { Enough } from './organisms/Enough'
import { IsThatAll } from './organisms/IsThatAll'

interface Props {
	doing: ReturnType<typeof useDoing>
	failed: ReturnType<typeof useFailed>
	state: NudgeState
	doneToday: number
	news: string
	canUndo: boolean
	/** Trouble with saving. */
	saveProblem: ReactNode
}

const LITTLE_MINUTES = 15

/** From starting something to stopping for now. */
export function DoingScreens(props: Props) {
	const { doing, failed, state, doneToday, news, canUndo, saveProblem } = props
	const { colour } = useKept()
	const { screen, asked, finished } = doing
	const ready = readyGoals(state)
	const isAnyLittle = ready.some((goal) => minutesOf(goal) <= LITTLE_MINUTES)
	const anotherWords = isAnyLittle ? 'Another little one?' : ready.length ? 'Something else?' : null
	return (
		<div className="one-screen">
			{saveProblem}
			{screen === 'doing' && doing.doing && (
				<Doing
					key={doing.doing.id}
					colour={colour}
					cameBack={doing.cameBack}
					{...beginningFor(doing.doing, state)}
					onDone={doing.done}
					onNotThisTime={doing.notThisTime}
					onFailed={doing.failed}
				/>
			)}
			{screen === 'done' && finished && (
				<DoneNow
					key={finished.id}
					line={doing.lineFor(doneToday)}
					news={news}
					onUndo={canUndo ? doing.undo : undefined}
					mayBeAll={doing.nextToAsk ? callIt(doing.nextToAsk, state) : null}
					onAskIfAll={() => doing.nextToAsk && doing.askIfAll(doing.nextToAsk.id)}
					anotherWords={anotherWords}
					onAnother={doing.another}
					onEnough={doing.enough}
				/>
			)}
			{(screen === 'failed' || screen === 'why') && (
				<FailedScreens
					failed={failed}
					isAskingWhy={screen === 'why'}
					news={news}
					onUndo={canUndo ? doing.undo : undefined}
				/>
			)}
			{screen === 'enough' && <Enough {...enoughLine(doneToday)} onBack={doing.another} />}
			{screen === 'isThatAll' && asked && (
				<IsThatAll
					name={shortName(asked.title)}
					onAnswer={doing.answerIfAll}
					onNotSure={doing.another}
				/>
			)}
		</div>
	)
}
