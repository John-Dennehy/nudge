import { createServerFn } from '@tanstack/react-start'

/** Asks if this browser may be here. If it needs to log in, it's refused before it gets this far. */
export const checkIn = createServerFn({ method: 'GET' }).handler(async () => true)
