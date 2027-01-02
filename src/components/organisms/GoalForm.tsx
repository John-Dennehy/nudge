import { type FormEvent, useEffect, useRef, useState } from 'react'
import { flushSync } from 'react-dom'
import { Button } from '@/components/atoms/Button'
import { Answer } from '@/components/molecules/Answer'
import { Choice } from '@/components/molecules/Choice'

/** One box, filled in with what it says now. */
interface Box {
	name: string
	/** For the first step of something bigger, rather than the thing itself. */
	isStep: boolean
	label: string
	value: string
	isTyped: boolean
	trust?: string
	news: string | null
	type?: 'number' | 'date'
	maxLength: number
	range?: { min: number; max: number }
	/** It's a day that Nudge guessed, for one tap to agree to. */
	isGuessedDay?: boolean
}

interface Props<Kind extends string> {
	/** What this form is for, for screen readers. */
	name: string
	/** Said at the top, when it's a screen of its own: what it is and how long, and the rest behind a link. */
	heading?: string
	title: Box
	minutes?: Box
	rest: Box[]
	/** Null while a new name is about to decide it. */
	kind: { value: Kind | null; options: [Kind, string][]; isUnsure: boolean } | null
	aboutKind: string
	/** What happened to it on another device or tab. */
	status: string
	onAnswer: (box: Box, words: string) => void
	onKind: (kind: Kind) => void
	saveWords: string
	/** Saves it, and returns a problem to show or null. It's told whether everything was in view. */
	onSave: (isAllShown: boolean) => string | null
	leaveWords: string
	onLeave: () => void
	onForget?: () => void
	/** What was wrong when they tried to save it from somewhere else. */
	startsWith?: string | null
	/** Puts the keyboard straight in the name. */
	startsInName?: boolean
}

const MINUTES = [1, 2, 5, 15, 30]

/** The usual sizes to tap, with its own among them. */
function sizes(value: string): [string, string][] {
	const own = Number(value)
	const all = Number.isInteger(own) && own > 0 ? [...new Set([...MINUTES, own])] : MINUTES
	return all.sort((a, b) => a - b).map((minutes) => [String(minutes), `${minutes} min`])
}

/** Changes what Nudge has for something: right after it guessed, or any time later. */
export function GoalForm<Kind extends string>({
	name,
	heading,
	title,
	minutes,
	rest,
	kind,
	aboutKind,
	status,
	onAnswer,
	onKind,
	saveWords,
	onSave,
	leaveWords,
	onLeave,
	onForget,
	startsWith = null,
	startsInName = false,
}: Props<Kind>) {
	const form = useRef<HTMLFormElement>(null)
	const [problem, setProblem] = useState(startsWith)
	/** With something typed in there already, it has to be seen before it's saved. */
	const [isMoreOpen, setIsMoreOpen] = useState(
		heading === undefined ||
			status !== '' ||
			Boolean(startsWith) ||
			aboutKind !== '' ||
			rest.some(({ isTyped }) => isTyped),
	)
	/** The link they pressed has gone, so the keyboard carries on from what it opened. */
	const more = useRef<HTMLDivElement>(null)
	const openMore = () => {
		flushSync(() => setIsMoreOpen(true))
		more.current?.focus()
	}
	useEffect(() => {
		if (startsInName) form.current?.querySelector<HTMLElement>('[data-starts-here]')?.focus()
	}, [startsInName])

	const save = (event: FormEvent) => {
		event.preventDefault()
		setProblem(onSave(isMoreOpen))
	}
	const quickAnswers = (box: Box): [string, string][] | undefined => {
		if (box.type === 'number') return sizes(box.value)
		return box.isGuessedDay ? [[box.value, 'Yes, that day']] : undefined
	}
	const answer = (box: Box, label = box.label) => (
		<Answer
			key={`${box.isStep} ${box.name}`}
			{...box}
			label={label}
			onAnswer={(words) => onAnswer(box, words)}
			quickAnswers={quickAnswers(box)}
			picked={box.isGuessedDay && !box.isTyped ? null : box.value}
			startsHere={box === title}
		/>
	)
	const isScreen = heading !== undefined

	return (
		<form
			ref={form}
			onSubmit={save}
			aria-label={name}
			className={isScreen ? 'one-screen @container' : 'mt-3 space-y-4 @container'}
		>
			{heading && (
				<h1 data-part className="text-headline font-bold motion-safe:animate-rise">
					{heading}
				</h1>
			)}
			{/* Always here, as screen readers only read out words that turn up in a place they know. */}
			<p role="status" className="empty:hidden">
				{status}
			</p>
			<div data-part className={`space-y-5 wrap-anywhere ${isScreen ? 'text-card' : ''} *:min-w-0`}>
				{answer(title, isScreen ? 'What is it?' : title.label)}
				{minutes &&
					(isMoreOpen ? (
						answer(minutes)
					) : (
						<Choice
							label={minutes.isStep ? 'How long to begin?' : 'How long?'}
							value={minutes.value}
							options={sizes(minutes.value)}
							onChange={(words) => onAnswer(minutes, words)}
						/>
					))}
				{isMoreOpen ? (
					// biome-ignore lint/a11y/useSemanticElements: a fieldset would box in the fieldsets inside it
					<div
						ref={more}
						role="group"
						aria-label="Everything else"
						tabIndex={-1}
						className="space-y-5"
					>
						{kind && (
							<Choice
								label={`What kind of thing is it?${kind.isUnsure ? ' Nudge isn’t sure.' : ''}`}
								value={kind.value}
								options={kind.options}
								onChange={onKind}
							/>
						)}
						{aboutKind && <p className="text-muted">{aboutKind}</p>}
						<div className="grid grid-cols-1 items-start gap-4 sm:grid-cols-2">
							{rest.map((box) => answer(box))}
						</div>
					</div>
				) : (
					<Button look="link" onClick={openMore}>
						Change something else
					</Button>
				)}
			</div>
			{problem && (
				<p role="alert" className="font-bold">
					{problem}
				</p>
			)}
			{isScreen ? (
				<div data-part className="mt-auto grid gap-2 wide:mt-4">
					<Button type="submit" look="primary" className="btn-main">
						{saveWords}
					</Button>
					<div className="flex flex-wrap justify-around gap-x-6">
						<Button look="link" onClick={onLeave}>
							{leaveWords}
						</Button>
						{onForget && (
							<Button look="link" onClick={onForget}>
								Forget this one
							</Button>
						)}
					</div>
				</div>
			) : (
				<div className="flex flex-wrap gap-2">
					<Button type="submit" look="primary">
						{saveWords}
					</Button>
					<Button look="ghost" onClick={onLeave}>
						{leaveWords}
					</Button>
				</div>
			)}
		</form>
	)
}
