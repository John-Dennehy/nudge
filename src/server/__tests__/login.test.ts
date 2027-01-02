import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { checkLogin, isLoginToken, LOGIN_COOKIE, logIn, makeLoginToken } from '../login'

const NOW = new Date(2026, 11, 23, 10)
const PASSWORD = 'made-up-for-this-test'
const DAY = 24 * 60 * 60 * 1000

const visit = (path: string, cookie = '') =>
	new Request(`https://nudge.test${path}`, { headers: cookie ? { cookie } : {} })
const send = (password: string) =>
	new Request('https://nudge.test/login', {
		method: 'POST',
		headers: { 'content-type': 'application/x-www-form-urlencoded' },
		body: new URLSearchParams({ password }).toString(),
	})

afterEach(() => {
	vi.unstubAllEnvs()
	vi.useRealTimers()
})

describe.each([undefined, '', '  \n'])('with no password set (%j)', (value) => {
	beforeEach(() => void vi.stubEnv('NUDGE_PASSWORD', value))

	it('leaves every page and call open, as before', async () => {
		expect(await checkLogin(visit('/'), '/', false, NOW)).toBeNull()
		expect(await checkLogin(visit('/_serverFn/x'), '/_serverFn/x', true, NOW)).toBeNull()
	})

	it('has no login page to get stuck on', async () => {
		const reply = await checkLogin(visit('/login'), '/login', false, NOW)
		expect(reply?.headers.get('location')).toBe('/')
		const sent = await logIn(send(''), NOW)
		expect(sent.headers.get('location')).toBe('/')
		expect(sent.headers.get('set-cookie')).toBeNull()
	})
})

describe('with a password set', () => {
	beforeEach(() => void vi.stubEnv('NUDGE_PASSWORD', `${PASSWORD}\n`))

	it('sends pages to the login page and refuses calls', async () => {
		for (const path of ['/', '/today', '/progress', '/login/', '/new-page']) {
			const reply = await checkLogin(visit(path), path, false, NOW)
			expect(reply?.headers.get('location')).toBe('/login')
		}
		expect((await checkLogin(visit('/_serverFn/x'), '/_serverFn/x', true, NOW))?.status).toBe(401)
		expect((await checkLogin(visit('/login'), '/login', true, NOW))?.status).toBe(401)
		expect(await checkLogin(visit('/login'), '/login', false, NOW)).toBeNull()
	})

	it('refuses the offline helper outright, and shows that it was Nudge', async () => {
		const request = visit('/')
		request.headers.set('x-nudge-sw', '1')
		const reply = await checkLogin(request, '/', false, NOW)
		expect(reply?.status).toBe(401)
		expect(reply?.headers.has('x-nudge-login-until')).toBe(true)
	})

	it('opens up with the right password, and leaves the space cookie alone', async () => {
		const reply = await logIn(send(` ${PASSWORD} `), NOW)
		expect(reply.headers.get('location')).toBe('/')
		const cookies = reply.headers.getSetCookie()
		expect(cookies).toHaveLength(1)
		expect(cookies[0]).toMatch(/^nudge_login=.*HttpOnly; SameSite=Lax/)
		expect(cookies[0]).not.toContain(PASSWORD)
		const cookie = `nudge_space=abc; ${cookies[0]?.split(';')[0]}`
		expect(await checkLogin(visit('/', cookie), '/', false, NOW)).toBeNull()
		expect(await checkLogin(visit('/_serverFn/x', cookie), '/_serverFn/x', true, NOW)).toBeNull()
	})

	it('refuses a wrong or missing password after a wait', async () => {
		vi.useFakeTimers()
		for (const request of [send('nope'), send(''), visit('/login')]) {
			const pending = logIn(request, NOW)
			await vi.runAllTimersAsync()
			const reply = await pending
			expect(reply.headers.get('location')).toBe('/login?wrong=1')
			expect(reply.headers.get('set-cookie')).toBeNull()
		}
	})

	it('refuses made-up, changed and old cookies, and those from an earlier password', async () => {
		const token = await makeLoginToken(PASSWORD, NOW)
		const [expires, signature] = token.split('.')
		const check = (t: string, at = NOW) => isLoginToken(t, PASSWORD, at)
		expect(await check(token)).toBe(true)
		expect(await check(token, new Date(NOW.getTime() + 399 * DAY))).toBe(true)
		expect(await check(token, new Date(NOW.getTime() + 401 * DAY))).toBe(false)
		expect(await check(`${Number(expires) + 1}.${signature}`)).toBe(false)
		expect(await check('')).toBe(false)
		expect(await check(await makeLoginToken('another password', NOW))).toBe(false)
		const cookie = `${LOGIN_COOKIE}=1`
		expect(await checkLogin(visit('/', cookie), '/', false, NOW)).not.toBeNull()
	})
})
