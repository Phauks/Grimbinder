import type { Page } from '@playwright/test';

/** Serves the official data files with nothing in them, and collects what the app throws. */
export async function withoutOfficialData(page: Page): Promise<string[]> {
	const markers = ['dusk', 'minioninfo', 'demoninfo', 'dawn'];
	const empty: Record<string, unknown> = {
		roles: [],
		jinxes: [],
		nightsheet: { firstNight: markers, otherNight: markers }
	};
	// Swapped inside the page, not with page.route: that turns the browser's cache off, so every
	// page fetched its 200 to 500 files again and the tests ran out of time.
	await page.addInitScript((files) => {
		const real = window.fetch;
		window.fetch = async (input, init) => {
			const url = new URL(input instanceof Request ? input.url : input, location.href);
			const file = /^\/data\/(\w+)\.json$/.exec(url.pathname)?.[1];
			return file && file in files ? Response.json(files[file]) : real(input, init);
		};
	}, empty);
	const errors: string[] = [];
	page.on('pageerror', (error) => errors.push(`${new URL(page.url()).pathname}: ${error.message}`));
	return errors;
}
