import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

export default defineConfig({
	resolve: { tsconfigPaths: true },
	plugins: [
		// Vercel compresses what it serves (vercel.com/docs/how-vercel-cdn-works/compression). Anywhere else, such as in the
		// browser tests, this server has to do it.
		nitro({ compressPublicAssets: !process.env.VERCEL }),
		tailwindcss(),
		tanstackStart({
			// Saves a slow phone a whole trip to the server before anything shows.
			server: { build: { inlineCss: true } },
			// Home comes with the rest of Nudge. When a page's own file fails to load, the router reloads
			// the whole page, and the box for new thoughts can be typed in before then.
			router: {
				codeSplittingOptions: {
					splitBehavior: ({ routeId }) => (routeId === '/' ? [] : undefined),
				},
			},
		}),
		viteReact(),
	],
})
