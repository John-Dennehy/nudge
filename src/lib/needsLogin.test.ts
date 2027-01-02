import { describe, expect, it, vi } from 'vitest'
import { needsLogin, orLogin, watchLogin } from './needsLogin'

describe('orLogin', () => {
	it('passes answers and other failures straight through', async () => {
		expect(await orLogin(Promise.resolve('yes'))).toBe('yes')
		await expect(orLogin(Promise.reject(new Error('offline')))).rejects.toThrow('offline')
	})

	it('only treats a refused call as a lapsed login', () => {
		expect(needsLogin(new Response(null, { status: 401 }))).toBe(true)
		expect(needsLogin(new Response(null, { status: 500 }))).toBe(false)
		expect(needsLogin(new Error('offline'))).toBe(false)
	})
})

describe('watchLogin', () => {
	/** Comes back to the page, and says what it was told about staying hidden. */
	async function comeBack(answer: unknown) {
		const check = vi.fn(async () => answer)
		const onStay = vi.fn()
		const stop = watchLogin(check, onStay)
		window.dispatchEvent(new Event('focus'))
		await new Promise((resolve) => setTimeout(resolve))
		stop()
		expect(check).toHaveBeenCalledOnce()
		return onStay.mock.calls
	}

	it('shows the goals again once Nudge says yes', async () => {
		expect(await comeBack('abc123')).toEqual([[false]])
	})

	it.each([
		['a web page', new Response('<p>Sign in to the Wi-Fi</p>')],
		['data from something else', { error: 'Sign in first' }],
		['nothing', undefined],
		['a bare yes', true],
	])('leaves them as they are if %s answers', async (_, answer) => {
		expect(await comeBack(answer)).toEqual([])
	})
})
