import { Button } from '@/components/atoms/Button'

export interface ContactLink {
	label: string
	href: string
	isAnotherPage: boolean
}

interface Props {
	contacts: ContactLink[]
	look?: 'primary' | 'quiet'
}

/** What they typed themselves, one tap away: a number, an address or a page. */
export function ContactLinks({ contacts, look = 'primary' }: Props) {
	return contacts.map(({ label, href, isAnotherPage }) => (
		<Button key={href} asChild look={look} className="btn-main w-full">
			<a
				href={href}
				className="wrap-anywhere"
				{...(isAnotherPage ? { target: '_blank', rel: 'noreferrer' } : {})}
			>
				{label}
				{isAnotherPage && <span className="sr-only"> (opens beside Nudge)</span>}
			</a>
		</Button>
	))
}
