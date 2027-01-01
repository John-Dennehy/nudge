import { createRootRoute, HeadContent, Link, Outlet, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import { HeaderSlot, HeaderSlotProvider } from '@/components/molecules/HeaderSlot'
import { USE_KEPT_LETTERING, useLettering } from '@/lib/useLettering'
import '../styles.css'

const description = 'Dump what is on your mind, and Nudge turns it into small, doable next steps.'

export const Route = createRootRoute({
	head: () => ({
		meta: [
			{ charSet: 'utf-8' },
			{ name: 'viewport', content: 'width=device-width, initial-scale=1' },
			{ title: 'Nudge' },
			{ name: 'description', content: description },
			{ name: 'theme-color', content: '#ffd23f' },
			{ property: 'og:title', content: 'Nudge' },
			{ property: 'og:description', content: description },
		],
		links: [{ rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' }],
		scripts: [{ children: USE_KEPT_LETTERING }],
	}),
	component: RootLayout,
	shellComponent: RootDocument,
	notFoundComponent: NotFound,
})

function RootDocument({ children }: { children: ReactNode }) {
	return (
		// The script in the head may have added a class by the time React takes over.
		<html lang="en" suppressHydrationWarning>
			<head>
				<HeadContent />
			</head>
			<body>
				{children}
				<Scripts />
			</body>
		</html>
	)
}

function RootLayout() {
	useLettering()
	return (
		<HeaderSlotProvider>
			<div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4">
				<a
					href="#main"
					className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:bg-surface focus:px-4 focus:py-2"
				>
					Skip to the main part
				</a>
				<header className="flex items-center justify-between py-3 very-small:py-2 sm:py-5">
					<div className="relative">
						<Link to="/" className="flex items-center gap-2 text-2xl font-bold text-ink">
							<img src="/favicon.svg" alt="" className="size-8" />
							Nudge
						</Link>
						{/* Under the name, in space the taller menu leaves anyway. */}
						<HeaderSlot className="absolute top-full left-10 -mt-1" />
					</div>
					<nav aria-label="Main" className="flex gap-1 text-sm font-bold">
						<Link
							to="/"
							activeOptions={{ exact: true }}
							className="btn-ghost [&.active]:text-accent"
						>
							Today
						</Link>
						<Link to="/progress" className="btn-ghost [&.active]:text-accent">
							Progress
						</Link>
					</nav>
				</header>
				{/* A screen high from the start, so the footer doesn't jump when the list opens. */}
				<main id="main" className="min-h-dvh flex-1 pb-16">
					<Outlet />
				</main>
				<footer className="py-6 text-center text-sm text-muted">
					Made by{' '}
					<a className="underline hover:text-ink" href="https://johndennehy.dev">
						John Dennehy
					</a>{' '}
					·{' '}
					<a className="underline hover:text-ink" href="https://github.com/John-Dennehy/nudge">
						Source on GitHub
					</a>
				</footer>
			</div>
		</HeaderSlotProvider>
	)
}

function NotFound() {
	return (
		<div className="py-24 text-center">
			<h1 className="text-3xl">Nothing here</h1>
			<p className="mt-3 text-muted">That page doesn't exist. No harm done.</p>
			<Link to="/" className="btn-primary mt-8">
				Go to today
			</Link>
		</div>
	)
}
