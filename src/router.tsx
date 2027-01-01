import { createRouter } from '@tanstack/react-router'
import { routeTree } from './routeTree.gen'

export function getRouter() {
	// The screens on the notes' page each start at their top, and see to that themselves. Otherwise
	// going back to the notes could land far down the list, where they'd been before.
	let isNewPage = true
	const router = createRouter({
		routeTree,
		scrollRestoration: () => isNewPage,
		defaultPreload: 'intent',
	})
	router.subscribe('onBeforeLoad', ({ pathChanged }) => {
		isNewPage = pathChanged
	})
	return router
}

declare module '@tanstack/react-router' {
	interface Register {
		router: ReturnType<typeof getRouter>
	}
}
