import { useJustAppeared } from '@/lib/useJustAppeared'

/**
 * Takes the second tap of a double tap, for a moment after something else has moved up under the
 * finger. The keyboard isn't held up, as a key press is never the end of a double tap.
 */
export function SecondTapGuard() {
	return useJustAppeared() && <div data-wide className="fixed inset-0 z-10 m-0!" />
}
