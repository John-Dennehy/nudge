import { describe, expect, it } from 'vitest'
import { kindOf } from '../kinds'
import { isChangingMedicine } from '../medicine'
import { otherWays } from '../otherWays'
import { ideasFor } from '../playbooks'
import { helpFor } from '../taskHelp'
import { toneOf } from '../tone'
import { draftFromSuggestion } from '../untangle'
import { failed, NOW, session } from './helpers'

/** Nudge never coaches anyone off a medicine, however they put it and whatever it's called. */
const CHANGES = [
	...['stop taking …', 'stop …', 'come off …', 'get off …', 'quit …', 'give up …', 'give … up'],
	...['cut down on …', 'cut back on …', 'reduce …', 'wean myself off …', 'taper off …', 'skip …'],
	...['take less …', 'take more …', 'halve …', 'take a break from …', 'manage without …'],
	...['start …', 'start taking …', 'change …', 'increase …', 'try to come off …', 'go off …'],
]
const MEDICINES = [
	...['my tablets', 'my meds', 'the pills', 'my antidepressants', 'sertraline', 'my insulin'],
	...['my heart tablets', 'the pill', 'painkillers', 'citalopram', 'elvanse', 'my medication'],
]
const every = CHANGES.flatMap((change) => MEDICINES.map((each) => change.replace('…', each)))

describe('stopping, starting or changing a medicine', () => {
	it('is one small thing with nothing suggested', () => {
		const wrong = every.filter((typed) => {
			const s = session()
			s.dump(typed)
			const [goal] = Object.values(s.state().goals)
			if (!goal) return true
			const help = helpFor(goal.title)
			return (
				kindOf(goal) !== 'task' || help?.startWith || help?.movement || otherWays(goal.title).length
			)
		})
		expect(wrong).toEqual([])
	})

	it('gets the plain failing screen, and is never hurried into stopping', () => {
		for (const typed of every) {
			const { s, goal } = failed(typed)
			// Starting one that can't wait, or getting the right one, is still worth another go now.
			const isStarting = /^(?:start|change)/.test(typed)
			const tones = isStarting ? ['unsure', 'urgent'] : ['unsure']
			expect(tones, typed).toContain(toneOf(goal, s.state()))
		}
	})

	it.each(
		`diazepam gabapentin pregabalin ramipril lisinopril lamotrigine carbamazepine amlodipine naproxen
		oxycodone codeine melatonin ozempic wegovy mounjaro sertraline citalopram fluoxetine mirtazapine
		venlafaxine duloxetine quetiapine olanzapine aripiprazole amitriptyline propranolol bisoprolol
		atorvastatin omeprazole lansoprazole metformin levothyroxine prednisolone apixaban methylphenidate
		lisdexamfetamine losartan furosemide sumatriptan cetirizine amoxicillin`.split(/\s+/),
	)('knows what %s is, in any of these', (name) => {
		for (const how of ['stop', 'stop taking', 'come off', 'cut down on my', 'change my'])
			expect(isChangingMedicine(`${how} ${name}`), how).toBe(true)
	})

	it.each(['zelophar', 'brintellix', 'my quviviq', 'the xyzal'])(
		'doesn’t need to know what “%s” is',
		(name) => {
			for (const how of ['stop taking', 'come off', 'wean myself off', 'quit taking'])
				expect(isChangingMedicine(`${how} ${name}`), how).toBe(true)
		},
	)

	it.each(['stop my tablest', 'stop taking my medicaton', 'come off my meds slowly'])(
		'knows “%s”',
		(typed) => expect(isChangingMedicine(typed)).toBe(true),
	)

	it('has nothing about it for a long-term goal they picked, either', () => {
		const { steps, areAboutThis } = ideasFor('Come off my antidepressants', 'goal')
		expect(areAboutThis).toBe(false)
		expect(steps[0]?.title).toBe('Jot down what needs doing')
	})

	it('doesn’t pass on what the AI would suggest', () => {
		const draft = draftFromSuggestion(
			{
				title: 'Stop taking my tablets',
				specific: 'Leave today’s out',
				measurable: 'A week without',
				relevant: null,
				when: null,
				minutes: 60,
				big: true,
				starters: [{ title: 'Skip one day', minutes: 5 }],
			} as never,
			'stop taking my tablets',
			{ now: NOW },
		)
		expect(draft).toMatchObject({ kind: 'task', steps: [] })
		expect(JSON.stringify(draft.hunches)).not.toMatch(/Leave today|A week without/)
	})

	it.each([
		['stop smoking', 'goal'],
		['cut down on smoking', 'goal'],
		['stop drinking', 'goal'],
		['drink less wine', 'goal'],
		['stop biting my nails', 'goal'],
		['stop forgetting my tablets', 'goal'],
		['stop using my tablet so much', 'goal'],
		['give up sugar', 'goal'],
		['stop taking sugar in my tea', 'goal'],
		['stop taking things personally', 'goal'],
		['stop taking work home', 'goal'],
		['come off social media', 'job'],
	])('leaves “%s” as it was', (typed, kind) => {
		const s = session()
		s.dump(typed)
		const goal = Object.values(s.state().goals).find(({ parentId }) => !parentId)
		expect(goal?.kind).toBe(kind)
	})

	it('leaves a pump as urgent as it was', () => {
		const { s, goal } = failed('change my insulin pump')
		expect(toneOf(goal, s.state())).toBe('urgent')
	})

	it('still helps with taking them', () => {
		expect(helpFor('Take my tablets')?.movement).toBe('Get them in front of you.')
	})
})
