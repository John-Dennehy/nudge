import { defineConfig, devices } from '@playwright/test'

/** Another one, for when something else on this computer has that one. */
const PORT = Number(process.env.E2E_PORT ?? 3100)

export default defineConfig({
	testDir: './e2e',
	fullyParallel: true,
	forbidOnly: !!process.env.CI,
	retries: process.env.CI ? 1 : 0,
	reporter: process.env.CI ? 'github' : 'list',
	use: {
		baseURL: `http://localhost:${PORT}`,
		trace: 'retain-on-failure',
		launchOptions: process.env.CHROMIUM_PATH
			? { executablePath: process.env.CHROMIUM_PATH }
			: undefined,
	},
	projects: [
		{ name: 'desktop', use: { ...devices['Desktop Chrome'] } },
		{ name: 'mobile', use: { ...devices['Pixel 7'] } },
		// WebKit can't run on every computer, so it's asked for: `WEBKIT=1 pnpm test:e2e`.
		...(process.env.CI || process.env.WEBKIT
			? [
					{
						name: 'webkit',
						use: { ...devices['iPhone 14'] },
						testMatch: [
							'pickANote.spec.ts',
							'tipOut.spec.ts',
							'doing.spec.ts',
							'failing.spec.ts',
							'arranging.spec.ts',
						],
					},
				]
			: []),
	],
	webServer: {
		// No DATABASE_URL or GEMINI_API_KEY here: memory storage and the built-in rules
		command: `pnpm build && PORT=${PORT} DATABASE_URL= GEMINI_API_KEY= pnpm start`,
		url: `http://localhost:${PORT}`,
		reuseExistingServer: !process.env.CI,
		timeout: 180_000,
	},
})
