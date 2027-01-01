import type { Slip } from '@/lib/useUndo'

/** What happened, beside its undo. */
export const slipWords = ({ name, what }: Slip) =>
	({
		done: `${name} is done.`,
		failed: `${name} is down as failed.`,
		removed: `${name} is off your list.`,
		becameATask: `${name} is a quick task now, so its steps have gone.`,
	})[what]
