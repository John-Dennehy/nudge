import { createRootRoute, HeadContent, Link, Outlet, Scripts } from '@tanstack/react-router'
import type { ReactNode } from 'react'
import lettering from '../assets/bricolage-grotesque-english.woff2?url'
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
		links: [
			{ rel: 'icon', href: '/favicon.svg', type: 'image/svg+xml' },
			{
				rel: 'preload',
				href: lettering,
				as: 'font',
				type: 'font/woff2',
				crossOrigin: 'anonymous',
				// The words show first in the matched fallback, so the app itself can come before this.
				fetchPriority: 'low',
			},
		],
	}),
	component: RootLayout,
	shellComponent: RootDocument,
	notFoundComponent: NotFound,
})

function RootDocument({ children }: { children: ReactNode }) {
	return (
		<html lang="en">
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
	return (
		<div className="mx-auto flex min-h-dvh max-w-6xl flex-col px-4">
			<a
				href="#main"
				className="sr-only focus:not-sr-only focus:absolute focus:top-2 focus:left-2 focus:bg-surface focus:px-4 focus:py-2"
			>
				Skip to the main part
			</a>
			<header className="flex items-center justify-between py-3 sm:py-5">
				<Link to="/" className="flex items-center gap-2 text-2xl font-bold text-ink">
					<img src="/favicon.svg" alt="" className="size-8" />
					Nudge
				</Link>
				<nav aria-label="Main" className="flex gap-1 text-sm font-bold">
					<Link to="/" activeOptions={{ exact: true }} className="btn-ghost [&.active]:text-accent">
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
