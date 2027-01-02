import { names, several, type Whole } from './phrases'

/**
 * The small parts that whole phrases are put together from, for taskHelp.ts and playbooks.ts. They're
 * what makes "the", "my old" and "at Nan's" fit in the same way wherever they turn up.
 */

/** Little words that would make what comes before them something else. */
const LITTLE =
	'of|and|or|but|to|in|into|on|onto|for|with|without|from|not|no|out|off|up|down|over|under|behind|round|around|through|about|after|before|away|at|by|that|than|as|is|are'
export const A_WORD = `(?!(?:${LITTLE})\\b)[\\p{L}\\d'’-]+`
const WHOSE = `(?:(?:the|my|our) )?(?:\\p{L}+['’]s|\\p{L}+s['’])`
export const THE = `(?:(?:(?:all|both) )?(?:the|my|our|his|her|their|this|that|these|those|${WHOSE}) )`
const SOME =
	'(?:(?:a|an|some|any|more|another|a few|a couple of|\\d+|two|three|four|five|six) )?(?:(?:pint|loaf|bag|box|pack|packet|bottle|tin|jar|pair|bar|bunch|carton|roll|tube)s? of )?'
export const LOOKS = `(?:${A_WORD} ){0,3}`
/** Where, when or who for never changes what there is to do. Who with can: "wipe the floor with Sam". */
const AND_SO_ON = `(?: (?:upstairs|downstairs|outside))?(?: (?:for|from|at|in|on|before|after|by) [^,;:]{1,40})?`
const WITH_SOMEONE = `(?: with [^,;:]{1,40})?`

/** Any of these things, or several of them: "my red shoes and a coat". */
export const things = (list: string) => several(`(?:${THE}|${SOME})${LOOKS}${names(list)}`)
/** The same, but only as "the" or "my" something. "Mend fences" isn't "mend the fence". */
export const the = (list: string) => `(?:${THE}|an? )${LOOKS}${names(list)}`
export const whole = (phrases: string): Whole => ({ phrases })
export const withSomeone = (phrases: string): Whole => ({
	phrases,
	after: WITH_SOMEONE + AND_SO_ON,
})
export const andSoOn = (phrases: string): Whole => ({ phrases, after: AND_SO_ON })
