import { createServerFn } from '@tanstack/react-start'
import { BUILD } from '@/lib/newVersion'

/**
 * Asks if this browser may be here, and which version is live. If it needs to log in, it's refused
 * before it gets this far.
 */
export const checkIn = createServerFn({ method: 'GET' }).handler(async () => BUILD)
