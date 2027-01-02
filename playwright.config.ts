import { defineConfig, devices } from '@playwright/test'

export const PORT = 3100
/** A second copy with the login turned on, for login.spec.ts. The password is made up. */
export const LOGIN_PORT = 3101
/** A build made a moment before the other two, for moving from one version to the next. */
export const OLDER_PORT = 3102
export const TEST_PASSWORD = 'made-up-for-browser-tests'
const BLANK = 'DATABASE_URL= GEMINI_API_KEY='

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
	],
	// No DATABASE_URL or GEMINI_API_KEY here: memory storage and the built-in rules.
	// Playwright starts these in order, so the others use the first one's builds.
	webServer: [
		{
			command: `pnpm build && rm -rf .output-older && mv .output .output-older && pnpm build && PORT=${PORT} NUDGE_PASSWORD= ${BLANK} pnpm start`,
			url: `http://localhost:${PORT}`,
			reuseExistingServer: !process.env.CI,
			timeout: 180_000,
		},
		{
			command: `PORT=${LOGIN_PORT} NUDGE_PASSWORD=${TEST_PASSWORD} ${BLANK} pnpm start`,
			url: `http://localhost:${LOGIN_PORT}/login`,
			reuseExistingServer: !process.env.CI,
			timeout: 60_000,
		},
		{
			command: `PORT=${OLDER_PORT} NUDGE_PASSWORD= ${BLANK} node .output-older/server/index.mjs`,
			url: `http://localhost:${OLDER_PORT}`,
			reuseExistingServer: !process.env.CI,
			timeout: 60_000,
		},
	],
})
