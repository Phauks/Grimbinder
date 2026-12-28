import { createServer } from 'node:http';
import type { AddressInfo } from 'node:net';
import { expect, test } from '@playwright/test';
import { APP_NAME } from '../src/lib/core/brand.ts';
import { goTo } from './shell.ts';

// The page's own requests, so a route can play the server after a newer deploy.
test.use({ serviceWorkers: 'block' });

// 2026-10-23: a page left open on an older build asked for a code file the newest deploy no
// longer serves ("Failed to fetch dynamically imported module"), and the problems list filled
// up. Now the page loads afresh, on the build the server holds, and nothing is reported.
test("a page whose build's files are gone loads afresh instead of failing", async ({ page }) => {
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toBeVisible();

	// Until the next full page load, every page's code file is gone, as after a redeploy.
	let gone = true;
	let freshLoads = 0;
	page.on('request', (request) => {
		// The page's own load; the Character Analyzer's game frame loads a document of its own.
		const own = request.frame() === page.mainFrame();
		if (own && request.isNavigationRequest() && request.resourceType() === 'document') {
			gone = false;
			freshLoads++;
		}
	});
	await page.route('**/_app/immutable/nodes/**', (route) =>
		gone ? route.fulfill({ status: 404, body: '' }) : route.fallback()
	);

	await goTo(page, 'Create', 'Character Analyzer');
	await expect(page).toHaveURL(/\/character-analyzer$/);
	await expect(page.getByRole('heading', { name: 'Character Analyzer', level: 1 })).toBeVisible();
	expect(freshLoads).toBe(1);
	await expect(page.getByTestId('error-notice')).toHaveCount(0);
	await expect(page.getByRole('heading', { name: 'Something went wrong' })).toHaveCount(0);
});

test('Back to a page whose files are gone loads it afresh in its place @data-check', async ({
	page
}) => {
	await page.goto('/');
	await goTo(page, 'Help', 'FAQ');
	await expect(page.getByRole('heading', { name: 'FAQ', level: 1 })).toBeVisible();
	await goTo(page, 'Create', 'Character Analyzer');
	await expect(page).toHaveURL(/\/character-analyzer$/);
	// Loaded again here, so this page doesn't hold the FAQ's code.
	await page.reload();
	await expect(page.getByRole('heading', { name: 'Character Analyzer', level: 1 })).toBeVisible();
	let gone = true;
	page.on('request', (request) => {
		if (request.isNavigationRequest() && request.frame() === page.mainFrame()) gone = false;
	});
	await page.route('**/_app/immutable/nodes/**', (route) =>
		gone ? route.fulfill({ status: 404, body: '' }) : route.fallback()
	);
	const steps = () => page.evaluate(() => history.length);
	const before = await steps();
	await page.goBack();
	await expect(page.getByRole('heading', { name: 'FAQ', level: 1 })).toBeVisible();
	expect(gone).toBe(false);
	await expect(page).toHaveURL(/\/faq$/);
	expect(await steps()).toBe(before);
	await page.goForward();
	await expect(page.getByRole('heading', { name: 'Character Analyzer', level: 1 })).toBeVisible();
});

// 2026-12-22: a deploy takes a while to reach everywhere, so a first visit could get one build's
// page and ask a place that held the other for its files. "Couldn't start" showed, and stayed.
for (const [what, files] of [
	['start files', '**/_app/immutable/entry/**'],
	['shared files', '**/_app/immutable/chunks/**'],
	['styles', '**/_app/immutable/assets/*.css']
])
	test(`a start whose ${what} have not arrived yet tries again by itself @data-check`, async ({
		page
	}) => {
		test.setTimeout(60_000);
		let loads = 0;
		page.on('request', (request) => {
			if (request.isNavigationRequest() && request.frame() === page.mainFrame()) loads++;
		});
		// Missing for the first two loads, as while the deploy is on its way.
		await page.route(files, (route) =>
			loads <= 2 ? route.fulfill({ status: 404, body: 'Not found' }) : route.fallback()
		);
		await page.goto('/');
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME, { timeout: 40_000 });
		expect(loads).toBe(3);
		await expect(page.locator('#boot-failure')).toHaveCount(0);
	});

// The changeover of one deploy outlasted three tries in 25 seconds (2026-12-22).
test('a start keeps trying while a deploy takes half a minute to arrive @data-check', async ({
	page
}) => {
	test.setTimeout(90_000);
	const arrived = Date.now() + 30_000;
	await page.route('**/_app/immutable/chunks/**', (route) =>
		Date.now() < arrived ? route.fulfill({ status: 404, body: 'Not found' }) : route.fallback()
	);
	await page.goto('/');
	await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME, { timeout: 70_000 });
	await expect(page.locator('#boot-failure')).toHaveCount(0);
});

// A server of its own in front of the app's, as a routed page has no browser cache.
test("a build file the browser kept as the app's page is asked for again @data-check", async ({
	page,
	baseURL
}) => {
	test.setTimeout(60_000);
	const get = (path: string) => fetch(new URL(path, baseURL));
	const chunks = Object.keys((await (await get('/precache-chunks.json')).json()) as object);
	const files = new Map(
		await Promise.all(
			['/', '/boot-failure.js', ...chunks].map(async (path) => {
				const answer = await get(path);
				const type = answer.headers.get('Content-Type') ?? 'text/plain';
				return [path, { type, body: Buffer.from(await answer.arrayBuffer()) }] as const;
			})
		)
	);
	let asked = 0;
	const server = createServer((request, response) => {
		const path = request.url ?? '/';
		// What the server answered until 2026-12-22, and the browser kept for a year.
		const wrong = /\/entry\/start\./.test(path) && ++asked === 1;
		const file = files.get(wrong ? '/' : path);
		response.writeHead(file ? 200 : 404, {
			'Content-Type': file?.type ?? 'text/plain',
			'Cache-Control': path.startsWith('/_app/immutable/')
				? 'public, max-age=31536000, immutable'
				: 'no-cache'
		});
		response.end(file?.body);
	});
	await new Promise<void>((done) => server.listen(0, 'localhost', done));
	try {
		await page.goto(`http://localhost:${(server.address() as AddressInfo).port}/`);
		await expect(page.getByRole('heading', { level: 1 })).toHaveText(APP_NAME, { timeout: 40_000 });
		// Asked for again once, by the start screen; the reload took the browser's new copy.
		expect(asked).toBe(2);
	} finally {
		server.closeAllConnections();
		server.close();
	}
});

test('a build file the server does not have is a 404 that is not kept, and a route is the page @data-check', async ({
	request
}) => {
	const missing = await request.get('/_app/immutable/chunks/NotAFile.js');
	expect(missing.status()).toBe(404);
	expect(missing.headers()['cache-control']).toBe('no-store');
	const route = await request.get('/u/sam.jones', { headers: { 'Sec-Fetch-Mode': 'navigate' } });
	expect(route.status()).toBe(200);
	expect(route.headers()['content-type']).toContain('text/html');
	expect(route.headers()['x-frame-options']).toBe('SAMEORIGIN');
});
