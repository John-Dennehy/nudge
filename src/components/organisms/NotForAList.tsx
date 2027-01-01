import { type ReactNode, type RefObject, useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/atoms/Button'

interface Props {
	/** What it sounded like: a danger to their life, someone hurting them, or grief and feeling low. */
	about: readonly ('danger' | 'abuse' | 'heavy')[]
	/** True when they wrote other things too, which are on the list as normal. */
	keptTheRest: boolean
	/** True when Nudge left off other things as well, to be safe. */
	hasOthers: boolean
	/** True for words from the first version's list, rather than typed just now. */
	isFromBefore?: boolean
	onPutBack: () => void
	/** They've said before that these words meant something else, but Nudge can't tell what. */
	isAgain: boolean
	onClose: () => void
	/** Nudge got it wrong, so the person gets their words back, and they go through the next time. */
	onNotMeant: () => void
}

/** Free, 24 hours a day, every day. Checked on each one's own site on 1 January 2027. */
const SAMARITANS = { say: '116 123', href: 'tel:116123' }
const SHOUT = { say: 'Text SHOUT to 85258', href: 'sms:85258?&body=SHOUT' }
/** Run by Refuge, for England. GOV.UK lists the other nations' numbers, and the one for men. */
const DOMESTIC_ABUSE = { say: '0808 2000 247', href: 'tel:08082000247' }
const OTHER_ABUSE_HELPLINES =
	'https://www.gov.uk/guidance/domestic-abuse-how-to-get-help#get-help-and-support'

const Samaritans = () => (
	<div className="space-y-2">
		<p className="text-lg">Samaritans will listen, free, day or night.</p>
		<div className="flex flex-wrap gap-2">
			<Button look="quiet" asChild>
				<a data-call href={SAMARITANS.href}>
					Call {SAMARITANS.say}
				</a>
			</Button>
			<Button look="quiet" asChild>
				<a data-call href={SHOUT.href}>
					{SHOUT.say}
				</a>
			</Button>
		</div>
	</div>
)

const DomesticAbuse = ({ when = '' }) => (
	<div className="space-y-2">
		<p className="text-lg">
			{when}The National Domestic Abuse Helpline will listen, free, day or night.
		</p>
		<Button look="quiet" asChild>
			<a data-call href={DOMESTIC_ABUSE.href}>
				Call {DOMESTIC_ABUSE.say}
			</a>
		</Button>
		<p>
			That one is for England.{' '}
			<a className="underline" href={OTHER_ABUSE_HELPLINES}>
				Numbers for Scotland, Wales and Northern Ireland, and for men
			</a>
		</p>
	</div>
)

const InDangerNow = () => (
	<p className="text-lg">
		If you might be in danger now,{' '}
		<a className="font-bold underline" href="tel:999">
			call 999
		</a>
		.
	</p>
)

const NotByYourself = () => <p className="text-lg">You don’t have to carry it by yourself.</p>

/** It takes the keyboard focus, which is what has screen readers read it. */
function Panel({
	panel,
	title,
	words,
	children,
}: {
	panel: RefObject<HTMLElement | null>
	title: string
	/** Read out along with the title. */
	words: ReactNode
	children: ReactNode
}) {
	const id = useId()
	useEffect(() => panel.current?.focus(), [panel])
	return (
		// The edges give way when text is so large that the phone numbers need the room.
		<div className="@container">
			<section
				ref={panel}
				tabIndex={-1}
				aria-labelledby={`${id}-title`}
				aria-describedby={`${id}-words`}
				className="panel scroll-mt-4 space-y-4 p-5 wrap-anywhere @max-[14rem]:px-2 @max-[14rem]:**:data-call:px-1 sm:p-6"
			>
				<h2 id={`${id}-title`} className="text-2xl font-bold">
					{title}
				</h2>
				<div id={`${id}-words`} className="space-y-4">
					{words}
				</div>
				{children}
			</section>
		</div>
	)
}

/** For anyone who asks for it, from the foot of every page. It doesn't depend on spotting words. */
export function SomeoneToTalkTo({ onClose }: { onClose: () => void }) {
	return (
		<Panel
			panel={useRef<HTMLElement>(null)}
			title="That sounds really hard."
			words={
				<>
					<NotByYourself />
					<Samaritans />
					<DomesticAbuse when="If someone is hurting or controlling you: " />
					<InDangerNow />
				</>
			}
		>
			<Button look="quiet" onClick={onClose}>
				Close this
			</Button>
		</Panel>
	)
}

/**
 * For words that aren't a job. It stays until it's closed. It never asks, argues or says what
 * someone must be feeling.
 */
export function NotForAList({
	about,
	keptTheRest,
	hasOthers,
	isFromBefore = false,
	onPutBack,
	isAgain,
	onClose,
	onNotMeant,
}: Props) {
	const panel = useRef<HTMLElement>(null)
	const [arePutBack, setArePutBack] = useState(false)

	const isAbuse = about.includes('abuse')
	const isDanger = about.includes('danger')
	const isUrgent = isAbuse || isDanger
	return (
		<Panel
			panel={panel}
			title={
				isUrgent
					? 'That sounds really hard, and it’s not one for a list.'
					: 'That’s a lot to carry. It doesn’t have to be a job.'
			}
			words={
				<>
					{isUrgent && <NotByYourself />}
					{isAbuse && <DomesticAbuse />}
					{isDanger && <Samaritans />}
					{isUrgent ? (
						<InDangerNow />
					) : (
						<p className="text-muted">
							If you’d like to talk, Samaritans will listen, free, day or night:{' '}
							<a className="underline" href={SAMARITANS.href}>
								call {SAMARITANS.say}
							</a>
							.
						</p>
					)}
					<p className="text-muted">
						{isFromBefore
							? 'This is about something on your list from the first version of Nudge. It hasn’t been brought over.'
							: 'What you typed about it hasn’t been saved or sent anywhere.'}
						{keptTheRest &&
							(hasOthers || arePutBack
								? ' The rest of what you wrote is on your list.'
								: ' Everything else you wrote is on your list.')}
						{hasOthers && ' I’ve left a few other things off too.'}
					</p>
					{isAgain && <p className="text-lg">Try putting it another way.</p>}
				</>
			}
		>
			{hasOthers && (
				<Button
					look="link"
					onClick={() => {
						setArePutBack(true)
						onPutBack()
						panel.current?.focus()
					}}
				>
					Put those back in the box
				</Button>
			)}
			<p role="status" className={arePutBack ? 'text-muted' : 'sr-only'}>
				{arePutBack && 'Those are back in the box where you typed them.'}
			</p>
			<div className="flex flex-wrap gap-x-4 gap-y-2">
				<Button look="quiet" onClick={onClose}>
					Close this
				</Button>
				<Button look="link" onClick={onNotMeant}>
					{isAgain ? 'Change the words' : 'That’s not what I meant'}
				</Button>
			</div>
		</Panel>
	)
}
