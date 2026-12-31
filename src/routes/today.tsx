import { createFileRoute, redirect } from '@tanstack/react-router'

/** The goals used to live here. Old bookmarks still work. */
export const Route = createFileRoute('/today')({
	beforeLoad: () => {
		throw redirect({ to: '/', replace: true })
	},
})
