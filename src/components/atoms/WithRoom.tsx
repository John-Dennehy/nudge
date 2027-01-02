import type { ReactNode } from 'react'

/**
 * Words that can go when only a few fit across, as a small phone would have no room left for what
 * they're about. Screen readers still say them.
 */
export const WithRoom = ({ children }: { children: ReactNode }) => (
	<span className="huge-text:sr-only">{children}</span>
)
