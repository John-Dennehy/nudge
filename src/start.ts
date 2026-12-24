import { createCsrfMiddleware, createMiddleware, createStart } from '@tanstack/react-start'
import { checkLogin, loginUntil, sitePassword } from '@/server/login'

const login = createMiddleware().server(async ({ request, pathname, handlerType, next }) => {
	const isServerFn = handlerType === 'serverFn'
	const reply = await checkLogin(request, pathname, isServerFn)
	if (!reply) {
		const result = await next()
		// Or the Back button could open a kept page, and this browser's goals, without asking here.
		if (sitePassword()) {
			result.response.headers.set('cache-control', 'no-store')
			// So the page kept for opening offline (public/sw.js) stops opening when the login does.
			result.response.headers.set('x-nudge-login-until', loginUntil(request))
		}
		return result
	}
	// Thrown, so the browser's call fails with this reply instead of taking it as an answer.
	if (isServerFn) throw reply
	return reply
})

/** Having this file turns off the built-in check for calls from other sites, so it's added here. */
const sameSite = createCsrfMiddleware({
	filter: ({ request, handlerType }) => handlerType === 'serverFn' || request.method === 'POST',
})

export const startInstance = createStart(() => ({ requestMiddleware: [sameSite, login] }))
