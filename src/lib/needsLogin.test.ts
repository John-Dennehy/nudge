import { describe, expect, it } from 'vitest'
import { needsLogin, orLogin } from './needsLogin'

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
