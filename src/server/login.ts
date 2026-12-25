import { createHash, createHmac, scrypt, timingSafeEqual } from 'node:crypto'

/**
 * One password for the whole site, for its one user. It's set as NUDGE_PASSWORD. Until it is,
 * the site stays open and works as it did before there was a login, so putting this live can't
 * lock anybody out.
 *
 * Logging in only opens the door. The list itself still belongs to the space cookie
 * (./journal.ts), which nothing here reads or changes, so goals saved before the login was
 * turned on are still there afterwards.
 */

export const LOGIN_COOKIE = 'nudge_login'
const LOGIN_PATH = '/login'
const LAST_SECONDS = 400 * 24 * 60 * 60
const WRONG_WAIT_MS = 1000
const SHORT = 12

let warned = false

/** The password, or null when the login is off. Spaces around it are ignored. */
export function sitePassword(): string | null {
	const password = process.env.NUDGE_PASSWORD?.trim() || null
	if (!password && !warned && process.env.NODE_ENV === 'production') {
		warned = true
		console.warn('NUDGE_PASSWORD is not set, so this site has no login.')
	}
	return password
}

let signing: { password: string; key: Promise<Buffer> } | undefined

/**
 * The key that signs login cookies comes from the password, so there's only one thing to set
 * and changing it logs every device out. It's slow to work out on purpose, to make guessing
 * the password from a stolen cookie slow too, so it's kept once worked out.
 */
function signingKey(password: string): Promise<Buffer> {
	if (signing?.password !== password) {
		if (password.length < SHORT) {
			console.warn(`NUDGE_PASSWORD is short. Use at least ${SHORT} characters.`)
		}
		const key = new Promise<Buffer>((resolve, reject) => {
			scrypt(password, 'nudge-login-v1', 32, (error, result) =>
				error ? reject(error) : resolve(result),
			)
		})
		signing = { password, key }
	}
	return signing.key
}

function same(a: string, b: string): boolean {
	const digest = (s: string) => createHash('sha256').update(s).digest()
	return timingSafeEqual(digest(a), digest(b))
}

async function sign(password: string, expires: string): Promise<string> {
	return createHmac('sha256', await signingKey(password))
		.update(expires)
		.digest('base64url')
}

export async function makeLoginToken(password: string, now: Date): Promise<string> {
	const expires = String(Math.floor(now.getTime() / 1000) + LAST_SECONDS)
	return `${expires}.${await sign(password, expires)}`
}

export async function isLoginToken(token: string, password: string, now: Date): Promise<boolean> {
	const [, expires, signature] = /^(\d{1,12})\.([\w-]{43})$/.exec(token) ?? []
	if (!expires || !signature) return false
	if (Number(expires) * 1000 <= now.getTime()) return false
	return same(signature, await sign(password, expires))
}

function readCookie(request: Request, name: string): string {
	for (const part of (request.headers.get('cookie') ?? '').split(';')) {
		const [key, ...value] = part.trim().split('=')
		if (key === name) return value.join('=')
	}
	return ''
}

/** When the login this request came with runs out, in seconds. Check it with checkLogin first. */
export const loginUntil = (request: Request) =>
	/^\d+/.exec(readCookie(request, LOGIN_COOKIE))?.[0] ?? '0'

const goTo = (location: string, headers: Record<string, string> = {}) =>
	new Response(null, {
		status: 303,
		headers: { location, 'cache-control': 'no-store', ...headers },
	})

/**
 * Checks every page and server function before it runs, so new ones are covered without anyone
 * remembering to. Returns the reply to send instead, or null to carry on.
 *
 * public/sw.js can't see who sent a redirect, so it asks to be refused outright, with the header
 * that shows it was Nudge.
 */
export async function checkLogin(
	request: Request,
	pathname: string,
	isServerFn: boolean,
	now = new Date(),
): Promise<Response | null> {
	const password = sitePassword()
	const onLoginPage = pathname === LOGIN_PATH && !isServerFn
	const allowed =
		!password || (await isLoginToken(readCookie(request, LOGIN_COOKIE), password, now))
	if (allowed) return onLoginPage ? goTo('/') : null
	if (onLoginPage) return null
	return isServerFn || request.headers.has('x-nudge-sw')
		? new Response('Log in first', {
				status: 401,
				headers: { 'cache-control': 'no-store', 'x-nudge-login-until': '0' },
			})
		: goTo(LOGIN_PATH)
}

/** The login form's reply. It's a plain form, so it works even if the page's code doesn't load. */
export async function logIn(request: Request, now = new Date()): Promise<Response> {
	const password = sitePassword()
	if (!password) return goTo('/')
	const form = await request.formData().catch(() => null)
	const typed = form?.get('password')
	if (typeof typed !== 'string' || !same(typed.trim(), password)) {
		// A short wait slows guessing down. There's no limit on tries: a stranger could use one
		// to lock the owner out.
		await new Promise((resolve) => setTimeout(resolve, WRONG_WAIT_MS))
		return goTo(`${LOGIN_PATH}?wrong=1`)
	}
	const secure = process.env.NODE_ENV === 'production' ? '; Secure' : ''
	const token = await makeLoginToken(password, now)
	return goTo('/', {
		'set-cookie': `${LOGIN_COOKIE}=${token}; Path=/; Max-Age=${LAST_SECONDS}; HttpOnly; SameSite=Lax${secure}`,
	})
}
