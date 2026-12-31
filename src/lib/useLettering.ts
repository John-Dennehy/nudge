import { useEffect } from 'react'
import lettering from '@/assets/bricolage-grotesque-english.woff2?url'

/** styles.css uses Nudge's own lettering once the page has this class. */
const CLASS = 'own-lettering'

/**
 * Runs before anything shows. If this browser still has the lettering from an earlier visit, it's
 * used from the start, so nothing changes shape. This only looks: it never fetches it.
 */
export const USE_KEPT_LETTERING = `fetch('${lettering}',{cache:'only-if-cached',mode:'same-origin'}).then(function(kept){if(kept.ok)document.documentElement.classList.add('${CLASS}')},function(){})`

/**
 * Fetches Nudge's own lettering once the app has opened. Any sooner, and on a slow phone it would
 * hold up the app, which has to come down the same connection. Words show in a close match until then.
 */
export function useLettering() {
	useEffect(() => document.documentElement.classList.add(CLASS), [])
}
