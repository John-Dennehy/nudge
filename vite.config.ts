import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

export default defineConfig({
	resolve: { tsconfigPaths: true },
	plugins: [
		nitro(),
		tailwindcss(),
		tanstackStart({
			// Saves a slow phone a whole trip to the server before anything shows.
			server: { build: { inlineCss: true } },
		}),
		viteReact(),
	],
})
