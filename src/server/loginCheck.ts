import { createServerFn } from '@tanstack/react-start'
import { sitePassword } from './login'

/** Whether the site has a login. Without a valid one, the call is refused before it gets here. */
export const checkIn = createServerFn({ method: 'GET' }).handler(async () => !!sitePassword())
