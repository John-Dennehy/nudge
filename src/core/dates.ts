/**
 * Plain-language dates. Everything works in the person's local time: "by Friday" means the end
 * of their Friday.
 */

import { couldBeIn } from './writeOut'

const WEEKDAYS = ['sunday', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday', 'saturday']
const DAY = 24 * 60 * 60 * 1000
/** Further off than this, a day needs its year to be clear. */
const MOST_OF_A_YEAR = 300

export function endOfDay(date: Date, plusDays = 0): Date {
	const end = new Date(date)
	end.setDate(end.getDate() + plusDays)
	end.setHours(23, 59, 0, 0)
	return end
}

const MONTHS = [
	'january',
	'february',
	'march',
	'april',
	'may',
	'june',
	'july',
	'august',
	'september',
	'october',
	'november',
	'december',
]

/** The day each season starts and ends in the UK, as month and day. Winter ends in the next year. */
const SEASONS: Record<string, { starts: [number, number]; ends: [number, number] }> = {
	spring: { starts: [2, 1], ends: [4, 31] },
	summer: { starts: [5, 1], ends: [7, 31] },
	autumn: { starts: [8, 1], ends: [10, 30] },
	winter: { starts: [11, 1], ends: [13, 28] },
}

const NUMBER_WORDS: Record<string, number> = {
	a: 1,
	an: 1,
	one: 1,
	two: 2,
	'a couple of': 2,
	three: 3,
	'a few': 3,
	four: 4,
	five: 5,
	six: 6,
	seven: 7,
	eight: 8,
	nine: 9,
	ten: 10,
	eleven: 11,
	twelve: 12,
}

/** "the twelfth", "the 20th", "the twenty-first". */
const TENS = [
	'',
	'first',
	'second',
	'third',
	'fourth',
	'fifth',
	'sixth',
	'seventh',
	'eighth',
	'ninth',
]
const ORDINALS = [
	...TENS,
	...['tenth', 'eleventh', 'twelfth', 'thirteenth', 'fourteenth', 'fifteenth', 'sixteenth'],
	...['seventeenth', 'eighteenth', 'nineteenth', 'twentieth'],
	...TENS.slice(1).map((ones) => `twenty[- ]${ones}`),
	...['thirtieth', 'thirty[- ]first'],
]
const ORDINAL = `(?:\\d{1,2}(?:st|nd|rd|th)|${ORDINALS.slice(1).reverse().join('|')})`
/** "On the second floor" and "for the first time" aren't days. */
const NOT_A_DAY =
	'(?! (?:floor|time|page|street|birthday|go|half|year|week|class|chapter|one|attempt)\\b)'
const dayNumber = (said: string) =>
	Number.parseInt(said, 10) || ORDINALS.findIndex((word) => new RegExp(`^${word}$`, 'i').test(said))

const TOMORROW = 'tomorrow|tomorow|tommorow|tommorrow|tmrw|tmw|tomoz'

/** "Score 7/10", "got 4/5 in maths", "7/10 on the quiz". */
const A_SCORE =
	'(?<=\\b(?:scor(?:e|ed|ing)|rat(?:e|ed|ing)|got|get|give|gave)(?: \\w+)? )\\d+\\/(?:5|10)\\b|\\d+\\/10 on (?:the|my|a)\\b'

const LEAD = '(?:by|before|on|for|due|until|from|in|at)\\s+(?:the\\s+)?'
const MUST_LEAD = '(?:by|before|on|for|due|until)\\s+(?:the\\s+)?'
const MONTH = `(?:${MONTHS.map((m) => (m.length > 4 ? `${m.slice(0, 3)}${m === 'september' ? 't?' : ''}(?:${m.slice(3)})?` : m)).join('|')})`
const WEEKDAY = '(?:sun|mon|tues|wednes|thurs|fri|satur)day'
const SHORT_WEEKDAY = '(?:mon|tues?|weds?|thur?s?|fri|sat|sun)(?! (?:nav|cream|hat|lounger)s?\\b)'
const COUNT = `\\d{1,2}|${Object.keys(NUMBER_WORDS)
	.sort((a, b) => b.length - a.length)
	.join('|')}`
/** "Saturday night" and "tomorrow at 3pm" are still that day, and the time is worth keeping. */
const PART_OF_DAY = '(?:\\s+(?<part>morning|afternoon|evening|night|lunchtime))?'

interface Rule {
	pattern: RegExp
	read: (match: RegExpExecArray, now: Date) => Date | null
	/** Words such as "by summer" stay true however late it gets, so they stay in the name. */
	lasting?: true
}

const phrase = (words: string) => new RegExp(`(?<![\\w’'-])${words}(?![\\w’'-])`, 'gi')

const daysToSunday = (now: Date) => (7 - now.getDay()) % 7
const lastDayOf = (year: number, month: number) => endOfDay(new Date(year, month + 1, 0))

/** That day this year, or next year if it has gone. */
function nextTime(month: number, day: number, now: Date): Date {
	const thisYear = endOfDay(new Date(now.getFullYear(), month, day))
	return thisYear > now ? thisYear : endOfDay(new Date(now.getFullYear() + 1, month, day))
}

/**
 * A day and a month, this year or next if no year was given. Null for the 31st of February, which
 * would otherwise quietly become the 3rd of March.
 */
function realDay(day: number, month: number, year: string | undefined, now: Date): Date | null {
	const due = year
		? endOfDay(new Date(2000 + (Number(year) % 100), month, day))
		: nextTime(month, day, now)
	return due.getDate() === day && due.getMonth() === month ? due : null
}

const monthIndex = (word: string) =>
	MONTHS.findIndex((month) => month.startsWith(word.toLowerCase().slice(0, 3)))

function weekdayIndex(word: string): number {
	return WEEKDAYS.findIndex((day) => day.startsWith(word.toLowerCase().slice(0, 3)))
}

function nextWeekday(word: string, isNext: boolean, now: Date): Date {
	const ahead = (weekdayIndex(word) - now.getDay() + 7) % 7 || 7
	return endOfDay(now, isNext && ahead < 7 ? ahead + 7 : ahead)
}

/** Easter Sunday, by the usual sum (Meeus). */
function easterSunday(year: number): Date {
	const a = year % 19
	const b = Math.floor(year / 100)
	const c = year % 100
	const d =
		(19 * a + b - Math.floor(b / 4) - Math.floor((b - Math.floor((b + 8) / 25) + 1) / 3) + 15) % 30
	const e = (32 + 2 * (b % 4) + 2 * Math.floor(c / 4) - d - (c % 4)) % 7
	const f = d + e - 7 * Math.floor((a + 11 * d + 22 * e) / 451) + 114
	return endOfDay(new Date(year, Math.floor(f / 31) - 1, (f % 31) + 1))
}

function readSeason(season: string, isWhole: boolean, now: Date): Date {
	const { starts, ends } = SEASONS[season.toLowerCase()] as (typeof SEASONS)[string]
	const [month, day] = isWhole ? ends : starts
	// The winter that began last year can still be going.
	const first = now.getFullYear() - (month > 11 ? 1 : 0)
	const due = endOfDay(new Date(first, month, day))
	return due > now ? due : endOfDay(new Date(first + 1, month, day))
}

/** How Nudge reads a day, tried in this order. */
const RULES: Rule[] = [
	{
		pattern: phrase(
			`(?:${LEAD})?(today|tonight|${TOMORROW}|this (?:morning|afternoon|evening))${PART_OF_DAY}`,
		),
		read: ([, named = ''], now) => endOfDay(now, /^to?mo?[mr]|^tmw/i.test(named) ? 1 : 0),
	},
	{
		// "18/1", "by 1/2/27", day first as in the UK. By itself, "1/2" is more likely to be a half,
		// and "score 7/10 on the quiz" is a score.
		pattern: phrase(
			`(?:(${LEAD})|(?!1\\/[234]|2\\/3|3\\/4|24\\/7|${A_SCORE}))(\\d{1,2})\\/(\\d{1,2})(?:\\/((?:20)?\\d\\d))?(?! (?:of|a|cup)\\b)`,
		),
		read: ([, , day = '', month = '', year], now) =>
			realDay(Number(day), Number(month) - 1, year, now),
	},
	{
		// "31 January", "the 3rd of May", "the twelfth of June".
		pattern: phrase(
			`(?:${LEAD})?(?:the\\s+)?(?:(${ORDINAL}|\\d{1,2})\\s+(?:of\\s+)?(${MONTH})|(${MONTH})\\s+(?:the\\s+)?(\\d{1,2})(?:st|nd|rd|th)?)(?:\\s+(20\\d\\d))?`,
		),
		read: ([, dayFirst, monthAfter, monthFirst, dayAfter, year], now) => {
			const day = dayNumber(dayFirst ?? dayAfter ?? '')
			return realDay(day, monthIndex(monthAfter ?? monthFirst ?? ''), year, now)
		},
	},
	{
		pattern: phrase(`(?:by|before|on|for|due|until|from)\\s+(?:the\\s+)?(${ORDINAL})${NOT_A_DAY}`),
		read: ([, day = ''], now) => {
			const wanted = dayNumber(day)
			for (let ahead = 0; ahead < 3 && wanted <= 31; ahead++) {
				const due = endOfDay(new Date(now.getFullYear(), now.getMonth() + ahead, wanted))
				if (due.getDate() === wanted && due > now) return due
			}
			return null
		},
	},
	{
		pattern: phrase(`(?:${LEAD})?(?:the\\s+)?end of (?:the\\s+)?(week|month|year)`),
		read: ([, span = ''], now) => {
			if (span.toLowerCase() === 'week') return endOfDay(now, daysToSunday(now))
			return lastDayOf(now.getFullYear(), span.toLowerCase() === 'year' ? 11 : now.getMonth())
		},
	},
	{
		pattern: phrase(`(?:${LEAD})?((?:this |the |next )?weekend|(?:this |next )(?:week|month))`),
		read: ([, named = ''], now) => {
			const span = named.toLowerCase()
			const isNext = span.startsWith('next')
			if (span.endsWith('month'))
				return lastDayOf(now.getFullYear(), now.getMonth() + (isNext ? 1 : 0))
			return endOfDay(now, daysToSunday(now) + (isNext ? 7 : 0))
		},
	},
	{
		pattern: phrase(
			`(?:with)?in (?:about |the next )?(${COUNT}) (day|week|fortnight|month|year)s?(?:'|’)?(?: time)?`,
		),
		read: ([, count = '', unit = ''], now) => {
			const amount = NUMBER_WORDS[count.toLowerCase()] ?? Number(count)
			const span = unit.toLowerCase()
			const days = { day: 1, week: 7, fortnight: 14 }[span]
			if (days) return endOfDay(now, amount * days)
			const months = now.getMonth() + (span === 'year' ? amount * 12 : amount)
			const last = new Date(now.getFullYear(), months + 1, 0).getDate()
			return endOfDay(new Date(now.getFullYear(), months, Math.min(now.getDate(), last)))
		},
	},
	{
		// "a week on Friday"
		pattern: phrase(`(?:a )?week on (${WEEKDAY})`),
		read: ([, day = ''], now) => endOfDay(nextWeekday(day, false, now), 7),
	},
	{
		// Short forms need a word such as "by" or "this" in front: "sun cream" and "sat nav" aren't days.
		pattern: phrase(
			`(?:(?:${LEAD})?(this |next )?(${WEEKDAY})|(?:${MUST_LEAD}|(?=this |next ))(this |next )?(${SHORT_WEEKDAY}))${PART_OF_DAY}`,
		),
		read: ([, which, day, whichShort, shortDay], now) =>
			nextWeekday(day ?? shortDay ?? '', /next/i.test(which ?? whichShort ?? ''), now),
	},
	{
		pattern: phrase(
			// "due end of Jan" and "end of Jan" need no other word, but "march" and "may" by themselves do.
			`(?=(?:by|before|in|until|due|end|start|beginning|middle)\\b)(?:(by|before|in|until|due)\\s+)?(?:the\\s+)?((?:end|start|beginning|middle) of\\s+)?(${MONTH})(?:\\s+(20\\d\\d))?`,
		),
		lasting: true,
		read: ([, lead = '', part = '', month = '', year], now) => {
			const index = monthIndex(month)
			const isBefore = lead.toLowerCase() === 'before' || /start|beginning/i.test(part)
			const dayIn = (inYear: number) =>
				isBefore
					? endOfDay(new Date(inYear, index, part ? 1 : 0))
					: /middle/i.test(part)
						? endOfDay(new Date(inYear, index, 15))
						: lastDayOf(inYear, index)
			if (year) return dayIn(Number(year))
			const due = dayIn(now.getFullYear())
			return due > now ? due : dayIn(now.getFullYear() + 1)
		},
	},
	{
		pattern: phrase(
			`(?:(?:by|before|in|until|for)\\s+(?:the\\s+)?(end of\\s+)?(?:the\\s+)?|(this\\s+|next\\s+))(spring|summer|autumn|winter)`,
		),
		lasting: true,
		read: ([said = '', end, which = '', season = ''], now) => {
			const due = readSeason(season, Boolean(end || which || /^in\s/i.test(said)), now)
			if (!/next/i.test(which) || due.getFullYear() > now.getFullYear()) return due
			return endOfDay(new Date(due.getFullYear() + 1, due.getMonth(), due.getDate()))
		},
	},
	{
		pattern: phrase(
			`(?:by|before|until|for|in time for|this|next)\\s+(christmas|xmas|new year|easter|halloween)`,
		),
		lasting: true,
		read: ([, day = ''], now) => {
			const name = day.toLowerCase()
			if (name === 'easter') {
				const easter = easterSunday(now.getFullYear())
				return easter > now ? easter : easterSunday(now.getFullYear() + 1)
			}
			if (name === 'halloween') return nextTime(9, 31, now)
			return name === 'new year' ? nextTime(11, 31, now) : nextTime(11, 24, now)
		},
	},
	{
		pattern: phrase(
			`(?:(by |before )?(this|next) year|(?:by|before|in|until)\\s+(?:the end of\\s+)?(20\\d\\d))`,
		),
		lasting: true,
		read: ([said = '', by, which, year], now) => {
			// "By next year" means before it starts.
			const isAllOfNext = which?.toLowerCase() === 'next' && !by
			if (which) return lastDayOf(now.getFullYear() + (isAllOfNext ? 1 : 0), 11)
			const isStart = /^(?:by|before)\s+20/i.test(said)
			return lastDayOf(Number(year) - (isStart ? 1 : 0), 11)
		},
	},
]

/** Every way of saying a day that Nudge knows. */
export const DAYS = RULES.map(({ pattern }) => pattern)

/** Puts something in place of every day in some words, whichever way it's said. */
export function replaceDays(words: string, instead: (said: string) => string): string {
	let left = words
	let couldBe = couldBeIn(left)
	for (const day of DAYS) {
		if (!couldBe(day.source)) continue
		left = left.replace(day, instead)
		couldBe = couldBeIn(left)
	}
	return left
}

export interface Due {
	dueAt: Date
	phrase: string
	/** True for words such as "by summer", which still make sense months later. */
	isLasting: boolean
	/** The part of the day, if they said: "morning". */
	partOfDay: string | null
}

/** Finds a due date in text like "pay the bill by Friday". Returns the date and the matched words. */
export function findDue(text: string, now: Date): Due | null {
	const couldBe = couldBeIn(text)
	for (const { pattern, read, lasting } of RULES) {
		const [match] = couldBe(pattern.source) ? text.matchAll(pattern) : []
		const dueAt = match && read(match, now)
		if (!match || !dueAt || dueAt <= now) continue
		return {
			dueAt,
			phrase: match[0],
			isLasting: lasting === true,
			partOfDay: match.groups?.part?.toLowerCase() ?? null,
		}
	}
	return null
}

/** What a day looks like, whether or not it's one Nudge can make sense of: "by 31 Feb", "the 45th". */
const LOOKS_LIKE_A_DAY = new RegExp(
	`\\b(?:\\d{1,2}(?:st|nd|rd|th)? (?:of )?${MONTH}|(?:by|before|due|on) (?:the )?${ORDINAL}${NOT_A_DAY}|(?:by|before|due|on) \\d{1,2}[/.]\\d{1,2})\\b`,
	'i',
)

export const looksLikeADay = (text: string) =>
	couldBeIn(text)(LOOKS_LIKE_A_DAY.source) && LOOKS_LIKE_A_DAY.test(text)

/** "today", "tomorrow", "Friday", "Friday 14 November". */
export function describeDue(dueAt: string | Date, now: Date): string {
	const due = new Date(dueAt)
	const days = Math.round((endOfDay(due).getTime() - endOfDay(now).getTime()) / DAY)
	if (days < 0) return days === -1 ? 'yesterday' : `${-days} days ago`
	if (days === 0) return 'today'
	if (days === 1) return 'tomorrow'
	// Put together here, as asking the browser for the words is slow with a long list on a phone.
	const capital = (word = '') => word.charAt(0).toUpperCase() + word.slice(1)
	const weekday = capital(WEEKDAYS[due.getDay()])
	if (days < 7) return weekday
	const day = `${weekday} ${due.getDate()} ${capital(MONTHS[due.getMonth()])}`
	return days > MOST_OF_A_YEAR ? `${day} ${due.getFullYear()}` : day
}

/** "5 minutes", "about an hour", "2 hours". */
export function describeMinutes(minutes: number): string {
	if (minutes < 60) return `${minutes} minute${minutes === 1 ? '' : 's'}`
	if (minutes === 60) return 'an hour'
	const hours = Math.round((minutes / 60) * 2) / 2
	return `${hours} hours`
}

/** The short form for a one-line summary: "10 min", "1 hr", "1.5 hrs". */
export function shortMinutes(minutes: number): string {
	if (minutes < 60) return `${minutes} min`
	const hours = Math.round((minutes / 60) * 2) / 2
	return `${hours} hr${hours === 1 ? '' : 's'}`
}

/** A day as the yyyy-mm-dd a date box uses, in local time. */
export function toDateInput(date: string | Date): string {
	const d = new Date(date)
	const pad = (n: number) => String(n).padStart(2, '0')
	return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}

/** The end of the day a date box picked, or null if it isn't a real date. */
export function fromDateInput(value: string): Date | null {
	const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(value)
	if (!match) return null
	const day = new Date(Number(match[1]), Number(match[2]) - 1, Number(match[3]))
	return Number.isNaN(day.getTime()) ? null : endOfDay(day)
}
