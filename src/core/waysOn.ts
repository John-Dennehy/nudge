/**
 * Ways to do the same thing differently, for taskHelp.ts to pick from for each whole phrase it
 * knows. Each is a real change: less of it, another time or place, company, or another route.
 */
export interface WayOn {
	/** In the middle of a sentence: "ring the dentist" becomes "message the dentist". */
	words: (phrase: string) => string
	/** Only some of it, and that's enough. */
	isPart?: true
	/** It changes when it's done, so it's no good for something that already says when. */
	isWhen?: true
	/** It's another thing to do, which starts and ends in its own way. */
	starts?: { startWith?: string; doneWhen: string }
}

/** What goes on the end of the same words. Kept in one list, so that they can be taken off again. */
const ENDINGS = {
	music: 'with music on',
	podcast: 'with a podcast on',
	someone: 'with someone',
	help: 'with someone’s help',
	tea: 'with a cup of tea',
	telly: 'in front of the telly',
	online: 'online',
	message: 'by message',
	bank: 'by bank transfer',
	onTheWay: 'on the way to somewhere else',
	goingOut: 'next time I go out',
	kettle: 'while the kettle boils',
	breakfast: 'right after breakfast',
	upFirst: 'as soon as I’m up',
	bed: 'before bed',
	first: 'first thing',
	nightBefore: 'the night before',
	library: 'at the library',
	comfy: 'somewhere comfy',
	video: 'along with a video',
	outLoud: 'out loud, into my phone',
	oneLine: 'in just one line',
	twoLines: 'in just two lines',
	oneSong: 'for one song',
	roundTheBlock: 'just round the block',
	onePhoto: 'with one photo and two lines',
	neighbour: 'by asking a neighbour',
} as const

type Ending = keyof typeof ENDINGS

const with_ = (ending: Ending, more: Partial<WayOn> = {}): WayOn => ({
	words: (phrase) => `${phrase} ${ENDINGS[ending]}`,
	...more,
})
const instead = (words: WayOn['words'], doneWhen: string, more: Partial<WayOn> = {}): WayOn => ({
	words,
	starts: { doneWhen },
	...more,
})
const DID_THAT = 'I’ve done that bit'
const ASKED = 'I’ve asked them'

/** Stops after a few minutes, with that bit done. Shown in words of its own: see otherWays.ts. */
export const FEW_MINUTES: WayOn = { words: (phrase) => phrase, isPart: true }

export const WAYS = {
	music: with_('music'),
	podcast: with_('podcast'),
	someone: with_('someone'),
	help: with_('help'),
	tea: with_('tea'),
	telly: with_('telly'),
	online: with_('online'),
	byMessage: with_('message'),
	byBank: with_('bank'),
	onTheWay: with_('onTheWay', { isWhen: true }),
	goingOut: with_('goingOut', { isWhen: true }),
	kettle: with_('kettle', { isWhen: true }),
	breakfast: with_('breakfast', { isWhen: true }),
	upFirst: with_('upFirst', { isWhen: true }),
	bed: with_('bed', { isWhen: true }),
	first: with_('first', { isWhen: true }),
	nightBefore: with_('nightBefore', { isWhen: true }),
	library: with_('library'),
	comfy: with_('comfy'),
	video: with_('video'),
	outLoud: with_('outLoud'),
	oneLine: with_('oneLine'),
	twoLines: with_('twoLines'),
	oneSong: with_('oneSong'),
	roundTheBlock: with_('roundTheBlock', { isPart: true }),
	onePhoto: with_('onePhoto'),

	fiveDishes: instead(() => 'wash just five things', DID_THAT, { isPart: true }),
	oneLoad: instead(() => 'wash just one load', 'The machine is running', { isPart: true }),
	fiveThings: instead(() => 'put away just five things', DID_THAT, { isPart: true }),
	threeIroned: instead(() => 'iron just the next thing I’ll wear', DID_THAT, { isPart: true }),
	topOne: instead(() => 'open just the top one', DID_THAT, { isPart: true }),
	sinkWash: instead(() => 'have a quick wash at the sink', 'I’m clean and dry'),
	shower: instead(() => 'have a quick shower', 'I’m clean and dry'),
	toast: instead(() => 'have something on toast', 'The plate is empty'),
	noCooking: instead(() => 'eat something that needs no cooking', 'The plate is empty'),
	waterNearby: instead(() => 'keep a glass of water next to me', 'The glass is empty'),
	clothesOut: instead(() => 'lay my clothes out the night before', 'They’re on the chair'),
	meterPhoto: instead(() => 'take a photo of the meter', 'The photo is on my phone'),
	askSomeoneTo: instead((phrase) => `ask someone to ${phrase}`, ASKED),
	askHowTo: instead((phrase) => `ask someone who knows how to ${phrase}`, ASKED),
	lookOnline: instead((phrase) => `look online for a time to ${phrase}`, 'I have a day and a time'),
	askAround: with_('neighbour'),
	/** For a call. Nothing to send, and nothing to get wrong. */
	sayFirst: instead((phrase) => `write down what to say, then ${phrase}`, 'The call is made'),
} satisfies Record<string, WayOn>

const OURS = new RegExp(` (?:${Object.values(ENDINGS).join('|')})$`, 'iu')
/** The same words without a way that Nudge put on the end of them. */
export const withoutWayOn = (title: string) => title.replace(OURS, '')

const SAYS_WHEN =
	/\b(?:at (?:\d|noon|lunch|night|the weekend)|before|after|by|until|first thing|tonight|tomorrow|(?:mon|tues|wednes|thurs|fri|satur|sun)day|mornings?|evenings?|afternoons?|nights?|weekend|\d ?(?:am|pm))\b/i
const isWith = /^(?:with|along with|by) /

/** Whether it still reads well with what's been said already, such as "with Sam" or "at 5". */
export function readsWell(phrase: string, way: WayOn): boolean {
	if (way.isWhen && SAYS_WHEN.test(phrase)) return false
	const added = way.words(phrase).slice(phrase.length).trim()
	const isAdded = way.words(phrase).startsWith(`${phrase} `)
	return !(isAdded && isWith.test(added) && /\b(?:with|by|online)\b/i.test(phrase))
}

/** Every line here that Nudge can show. */
export const allWayText = (): string[] =>
	Object.values(WAYS).flatMap((way: WayOn) => [
		way.words('tidy up'),
		...(way.starts ? [way.starts.doneWhen] : []),
	])
