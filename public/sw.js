/**
 * Lets Nudge open with no connection.
 *
 * TO SWITCH THIS OFF: change true to false on the next line and put it live. Each browser then
 * throws away what's kept here the next time it opens Nudge, and goals aren't touched. Do this
 * before undoing the release: browsers go on using this file, but the server would no longer say
 * when a login runs out, so a page kept after that would open offline for good.
 */
const ON = true

/**
 * It keeps one page and the files that page needs, and no goals: the page is empty until its code
 * fills it from this browser's own copy (src/lib/browserCopy.ts). Server calls are never kept.
 *
 * - The server is always asked first. What's kept is only for when it can't be reached, is slow or
 *   is broken, so a new version shows the first time Nudge is opened online. That also means this file
 *   doesn't change with each version.
 * - The page isn't opened after its login's last day (x-nudge-login-until, from src/start.ts), and
 *   everything is thrown away as soon as Nudge asks for the password, and open tabs are told
 *   to hide their goals. src/lib/needsLogin.ts does the same when a server call is refused.
 */
const BOX = 'nudge-offline-v1'
const SLOW_MS = 4000
const PAGE = '/'
const PAGES = ['/', '/progress']
const LOGIN = '/login'
/** The main page's old address (src/routes/today.tsx). */
const OLD_PAGE = '/today'
const ICON = '/favicon.svg'

const wait = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/** Anything still being put in the box as this runs goes with it, and can't bring it back. */
async function throwAway() {
	await Promise.all((await caches.keys()).map((name) => caches.delete(name)))
}

/** The built files named in a page or in code. Their names change whenever they do. */
const filesIn = (text) =>
	[...text.matchAll(/(?:\.|assets)\/([\w-]+-[\w-]{8}\.(?:js|css))\b/g)].map(
		(m) => `/assets/${m[1]}`,
	)

async function getFile(box, file) {
	const kept = file !== ICON && (await box.match(file, { ignoreVary: true }))
	if (kept) return kept
	const reply = await fetch(file)
	if (!reply.ok || reply.headers.get('content-type')?.includes('html')) throw new Error(file)
	await box.put(file, reply.clone())
	return reply
}

/** Puts every file the page could need in the box, and returns their names. */
async function filesFor(box, page) {
	const files = new Set(filesIn(await page.clone().text()))
	if (!files.size) throw new Error('Not a page of Nudge')
	files.add(ICON)
	// A set also visits what's added to it on the way.
	for (const file of files) {
		const reply = await getFile(box, file)
		if (file.endsWith('.js')) for (const more of filesIn(await reply.text())) files.add(more)
	}
	return files
}

async function keepPage(box, page) {
	const files = await filesFor(box, page)
	// The last one's files stay too, as it may have just been opened.
	const last = await box.match(PAGE, { ignoreVary: true })
	if (last) for (const file of await filesFor(box, last).catch(() => [])) files.add(file)
	// Only now that all its files are here, so the page kept can always open.
	await box.put(PAGE, page)
	for (const { url } of await box.keys()) {
		const { pathname } = new URL(url)
		if (pathname !== PAGE && !files.has(pathname)) await box.delete(url)
	}
}

/** One at a time, so two tabs opening at once can't throw away each other's files. */
let turn = Promise.resolve()

/**
 * Asks the server for a page. If Nudge says to log in, everything is thrown away before the reply
 * is used, and open tabs hide their goals (watchLogin in src/lib/needsLogin.ts).
 *
 * A Wi-Fi sign-in page can redirect or refuse too, and nothing in a redirect shows who sent it. So
 * this asks Nudge to refuse with a 401 instead (src/server/login.ts), and only counts one that has
 * Nudge's own header.
 */
async function ask(path, request) {
	const headers = new Headers(request.headers)
	headers.set('x-nudge-sw', '1')
	const reply = await fetch(new Request(request, { headers }))
	const fromNudge = reply.headers.has('x-nudge-login-until')
	const refused = fromNudge && reply.status === 401
	if (refused || (fromNudge && path === LOGIN && reply.ok)) {
		await throwAway().catch(() => {})
		const tabs = new BroadcastChannel('nudge_login')
		tabs.postMessage('out')
		tabs.close()
	}
	return refused ? Response.redirect(LOGIN) : reply
}

/** Keeps the page, if that's what this is. */
async function takeNote(path, reply, opening) {
	if (path === '/progress' && reply.ok) return lookAtPage()
	if (path !== PAGE || !reply.ok || reply.redirected) return
	const box = await opening
	turn = turn.then(() => keepPage(box, reply)).catch(() => {})
	return turn
}

async function lookAtPage() {
	const opening = caches.open(BOX)
	return takeNote(PAGE, await ask(PAGE, new Request(PAGE)), opening)
}

/** What to open without the server, if there's a page kept and its login hasn't run out. */
async function withoutServer(path) {
	if (!PAGES.includes(path)) return undefined
	const page = await (await caches.open(BOX)).match(PAGE, { ignoreVary: true })
	if (!page) return undefined
	const until = Number(page.headers.get('x-nudge-login-until')) || Number.POSITIVE_INFINITY
	if (Date.now() >= until * 1000) return undefined
	return path === PAGE ? page : Response.redirect(PAGE)
}

async function openPage(path, answer) {
	const answered = answer.catch(() => undefined)
	const quickest = await Promise.race([answered, wait(SLOW_MS).then(() => withoutServer(path))])
	if (quickest && quickest.status < 500) return quickest
	return (await withoutServer(path)) ?? (await answered) ?? noConnection()
}

/** public/favicon.svg, which can't be fetched when this shows. */
const MARK =
	'<svg viewBox="0 0 64 64" aria-hidden="true"><rect width="64" height="64" rx="16" fill="#3f6f58"/><path d="M18 40c6-14 22-14 28-2" fill="none" stroke="#fffdf9" stroke-width="6" stroke-linecap="round"/><circle cx="46" cy="22" r="5" fill="#f0a274"/></svg>'

const noConnection = () =>
	new Response(
		`<!DOCTYPE html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>Nudge</title>
<style>:root{color-scheme:light dark}body{max-width:28rem;margin:20vh auto;padding:0 1.5rem;font:1.125rem/1.5 system-ui,sans-serif;background:light-dark(#f7f3ec,#1b1a1f);color:light-dark(#2a2730,#eeeaf2)}header{display:flex;align-items:center;gap:.5rem;font:bold 1.5rem ui-serif,Georgia,serif}h1{font-size:min(2.25rem,12vw);overflow-wrap:break-word}svg{width:2rem}a{display:inline-flex;align-items:center;min-height:2.75rem;padding:0 min(1.25rem,7vw);border-radius:9in;background:light-dark(#3f6f58,#8cc5a6);color:light-dark(#fffdf9,#26242c);font-weight:bold;text-decoration:none}</style>
<header>${MARK}Nudge</header><h1>No connection</h1><p>Go online. Nothing is deleted.</p><p><a href="">Try again</a></p></html>`,
		{ status: 503, headers: { 'content-type': 'text/html; charset=utf-8' } },
	)

self.addEventListener('install', (event) => {
	self.skipWaiting()
	if (ON) event.waitUntil(lookAtPage().catch(() => {}))
})

self.addEventListener('activate', (event) => {
	event.waitUntil(
		ON ? self.clients.claim() : throwAway().then(() => self.registration.unregister()),
	)
})

self.addEventListener('fetch', (event) => {
	const { request } = event
	if (!ON || request.method !== 'GET') return
	const { origin, hostname, pathname } = new URL(request.url)
	if (origin !== self.location.origin) {
		// The page waits for this before it shows. On a weak signal, do without the lettering.
		if (hostname === 'fonts.googleapis.com') {
			const plain = () => new Response('', { headers: { 'content-type': 'text/css' } })
			event.respondWith(Promise.race([fetch(request), wait(SLOW_MS).then(plain)]))
		}
	} else if (request.mode === 'navigate' && pathname === OLD_PAGE) {
		// Straight to the main page, as the server would send it, so only that one is asked for.
		event.respondWith(Response.redirect(PAGE))
	} else if (request.mode === 'navigate') {
		// Opened first: if a login is refused meanwhile, nothing can be kept in this one.
		const opening = caches.open(BOX)
		const answer = ask(pathname, request)
		event.waitUntil(answer.then((r) => takeNote(pathname, r.clone(), opening)).catch(() => {}))
		event.respondWith(openPage(pathname, answer))
	} else if (pathname.startsWith('/assets/')) {
		event.respondWith(
			caches.match(request, { ignoreVary: true }).then((kept) => kept ?? fetch(request)),
		)
	} else if (pathname === ICON) {
		event.respondWith(
			fetch(request).catch(async () => (await caches.match(ICON)) ?? Response.error()),
		)
	}
})
