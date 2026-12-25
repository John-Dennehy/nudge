import tailwindcss from '@tailwindcss/vite'
import { tanstackStart } from '@tanstack/react-start/plugin/vite'
import viteReact from '@vitejs/plugin-react'
import { nitro } from 'nitro/vite'
import { defineConfig } from 'vite'

/** Lets a page left open notice that a newer version is live (src/lib/newVersion.ts). */
const build = process.env.VERCEL_GIT_COMMIT_SHA || String(Date.now())

export default defineConfig({
	define: { 'import.meta.env.VITE_BUILD': JSON.stringify(build) },
	resolve: { tsconfigPaths: true },
	plugins: [nitro(), tailwindcss(), tanstackStart(), viteReact()],
})
