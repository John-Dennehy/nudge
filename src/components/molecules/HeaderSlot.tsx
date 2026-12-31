import { createContext, type ReactNode, useContext, useState } from 'react'
import { createPortal } from 'react-dom'

const Slot = createContext<HTMLElement | null>(null)
const SetSlot = createContext<(slot: HTMLElement | null) => void>(() => {})

/** Goes around the header and the page, so that the page can put something small in the header. */
export function HeaderSlotProvider({ children }: { children: ReactNode }) {
	const [slot, setSlot] = useState<HTMLElement | null>(null)
	return (
		<SetSlot value={setSlot}>
			<Slot value={slot}>{children}</Slot>
		</SetSlot>
	)
}

/** The place in the header. */
export function HeaderSlot({ className }: { className?: string }) {
	return <div ref={useContext(SetSlot)} className={className} />
}

/** Shows what's inside in the header rather than here. */
export function InHeader({ children }: { children: ReactNode }) {
	const slot = useContext(Slot)
	return slot && createPortal(children, slot)
}
