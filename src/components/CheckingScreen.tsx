import type { ReactNode } from 'react'
import { shortName } from '@/core/shortName'
import type { NudgeState } from '@/core/types'
import type { useChecking } from '@/lib/useChecking'
import { UndoSlip } from './molecules/UndoSlip'
import { CheckThings } from './organisms/CheckThings'
import { GoalForm } from './organisms/GoalForm'
import { slipWords } from './slipWords'

interface Props {
	checking: ReturnType<typeof useChecking>
	state: NudgeState
	/** Trouble with saving, which goes underneath so that it never moves what's being checked. */
	saveProblem: ReactNode
}

/** What Nudge understood, one screen at a time, or the form for putting one of them right. */
export function CheckingScreen({ checking, state, saveProblem }: Props) {
	const { fixing, slip } = checking
	return (
		<>
			<div>
				{fixing.goal && fixing.view ? (
					<GoalForm
						key={fixing.goal.id}
						name={`Put this right: “${shortName(fixing.goal.title)}”`}
						heading="What should it be?"
						{...fixing.view}
						onAnswer={fixing.answer}
						onKind={fixing.pickKind}
						saveWords={fixing.isGone ? 'Add it again' : 'That’s better'}
						onSave={checking.fixed}
						leaveWords={fixing.isGone ? 'Leave it out' : 'Back'}
						onLeave={checking.leaveForm}
						startsWith={checking.problem}
						onForget={fixing.isGone ? undefined : checking.forget}
					/>
				) : (
					<CheckThings
						things={checking.cards}
						place={checking.place}
						isLast={checking.isLast}
						isMoreAfter={checking.isMoreAfter}
						news={checking.news}
						notice={slip && <UndoSlip words={slipWords(slip, state)} onUndo={checking.undo} />}
						onYes={checking.yes}
						onFix={checking.fix}
						onLater={checking.later}
					/>
				)}
			</div>
			{saveProblem}
		</>
	)
}
