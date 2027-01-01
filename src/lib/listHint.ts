/** The keys browserCopy.ts keeps the list under. */
const LIST_KEYS = ['nudge_copy_v3', 'nudge_journal_v2']

/**
 * Runs before anything shows. The page comes with the box for new thoughts already in it, so a first
 * visit needn't wait for anything. If this browser has a list, that's what's coming instead, and the
 * class has styles.css hide the box until the list is open. Every change in a list has a type.
 */
export const HINT_AT_LIST = `try{if(${JSON.stringify(LIST_KEYS)}.some(function(key){return(localStorage.getItem(key)||'').indexOf('"type":')>0}))document.documentElement.classList.add('has-list')}catch(e){}`
