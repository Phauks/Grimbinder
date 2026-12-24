import { defineConfig, devices } from '@playwright/test';
import base from '../../playwright.config.ts';
/** SPIKE: the real app, real Chromium, fake cameras; servers started by hand (README.md). */
export default defineConfig({
	testDir: '.',
	testMatch: '*.spike.ts',
	timeout: 170_000,
	workers: 1,
	reporter: 'list',
	expect: { timeout: 10_000 },
	use: {
		...devices['Galaxy Tab S4 landscape'],
		...base.use,
		actionTimeout: 8000,
		trace: 'off',
		permissions: ['microphone', 'camera'],
		launchOptions: {
			...base.use?.launchOptions,
			args: [
				'--use-fake-device-for-media-stream',
				'--use-fake-ui-for-media-stream',
				'--autoplay-policy=no-user-gesture-required',
				'--allow-loopback-in-peer-connection'
			]
		}
	}
});
