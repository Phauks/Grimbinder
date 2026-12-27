import { FIRST_ROUND_ICONS, PLAY_FIRST_ROUND, mainGamePath } from './main-game.ts';
import { expect, test, type Page } from '@playwright/test';
import { encodeSharedScript } from '../src/lib/features/scripts/share.ts';

// These tests need the app's service worker, which the config blocks for every other test.
test.use({ serviceWorkers: 'allow' });
// Installing it copies the whole app: 5 s alone, and on a busy CI runner long enough that the
// waits of up to 30 s below never got their time within the usual 30 s.
test.describe.configure({ timeout: 90_000 });

/** Paths stored in every cache, by cache name. */
function cachedPaths(page: Page) {
	return page.evaluate(async () => {
		const out: Record<string, string[]> = {};
		for (const name of await caches.keys()) {
			const keys = await (await caches.open(name)).keys();
			out[name] = keys.map((request) => new URL(request.url).pathname);
		}
		return out;
	});
}

test('a fresh visit stores only what a game needs, and a chosen script works offline', async ({
	page,
	context
}) => {
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

	// The game's icons and .woff fonts wait for first use.
	const fresh = Object.values(await cachedPaths(page)).flat();
	expect(fresh).toContain(mainGamePath());
	// Home shows a few characters' icons.
	const early = FIRST_ROUND_ICONS.filter((path) => fresh.includes(path));
	expect(early.length).toBeLessThan(FIRST_ROUND_ICONS.length / 2);
	expect(fresh.filter((path) => path.endsWith('.woff'))).toEqual([]);

	// Choosing a script stores every icon on it, shown or not.
	await page.goto(PLAY_FIRST_ROUND);
	await expect(page.getByRole('heading', { name: 'First Round', level: 1 })).toBeVisible();
	// The player sheet also shows the edition's Strangers, so theirs are stored too. The
	// service worker stores them a few at a time: wait for every one before going offline.
	const scriptIcons = FIRST_ROUND_ICONS;
	expect(scriptIcons).toContain('/data/icons/emoji/cowboy-hat-face.svg');
	await expect
		.poll(async () => (await cachedPaths(page))['grim-games-runtime-v1'] ?? [], { timeout: 30_000 })
		.toEqual(expect.arrayContaining(scriptIcons));

	await context.setOffline(true);
	await page.goto('/play');
	const icons = page.locator('img[src^="/data/icons/emoji/"], img[src^="data:image/png"]');
	await expect(icons.first()).toBeVisible();
	await expect
		.poll(() =>
			icons.evaluateAll((images) =>
				(images as HTMLImageElement[]).every((img) => img.complete && img.naturalWidth > 0)
			)
		)
		.toBe(true);
	await context.setOffline(false);
});

test("a homebrew character's good and evil images are stored with the script", async ({
	page,
	context
}) => {
	// A host that allows CORS, as GitHub and most image hosts do. A tiny PNG stands in.
	const png = Buffer.from(
		'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
		'base64'
	);
	const host = 'https://homebrew-images.example';
	await context.route(`${host}/**`, (route) =>
		route.fulfill({
			body: png,
			contentType: 'image/png',
			headers: { 'access-control-allow-origin': '*' }
		})
	);
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);

	const script = [
		{ id: '_meta', name: 'Storm Front' },
		{
			id: 'stormwarden',
			name: 'Storm Warden',
			team: 'townsfolk',
			ability: 'Each night, choose a player: they are safe from the Beast tonight.',
			image: [`${host}/stormwarden.png`, `${host}/stormwarden-evil.png`]
		},
		'outlaw'
	];
	await page.goto(`/play#s=${await encodeSharedScript(script)}`);
	await expect(page.getByRole('heading', { name: 'Storm Front', level: 1 })).toBeVisible();
	await expect
		.poll(async () => (await cachedPaths(page))['grim-games-runtime-v1'] ?? [], { timeout: 30_000 })
		.toEqual(expect.arrayContaining(['/stormwarden.png', '/stormwarden-evil.png']));

	// The host is gone: only the stored copies can show.
	await context.unroute(`${host}/**`);
	await context.route(`${host}/**`, (route) => route.abort('internetdisconnected'));
	await context.setOffline(true);
	await page.reload();
	const image = page.locator(`img[src="${host}/stormwarden.png"]`).first();
	await expect(image).toBeVisible();
	await expect
		.poll(() => image.evaluate((img: HTMLImageElement) => img.complete && img.naturalWidth > 0))
		.toBe(true);
	await context.setOffline(false);
});

// Trevor (2026-10-19): updates "stutter and are somewhat slow", as each one downloaded the whole
// build. A new build copies the files the previous one holds unchanged and downloads the rest.
test('an update downloads only the files that changed', async ({ page, context }) => {
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
	const before = await cachedPaths(page);
	const [oldBuild] = Object.keys(before).filter((name) => name !== 'grim-games-runtime-v1');
	expect(before[oldBuild]).toContain('/precache-hashes.json');

	// Pretend the stored build is an older one: move it under another name, then install
	// this build again (a new script address) as if it were the next.
	await page.evaluate(async (name) => {
		const old = await caches.open('grim-games-older');
		const current = await caches.open(name);
		for (const request of await current.keys())
			await old.put(request, (await current.match(request))!);
		await caches.delete(name);
		const runtime = await caches.open('grim-games-runtime-v1');
		await runtime.put('/__active-build', new Response('grim-games-older'));
	}, oldBuild);
	const downloaded: string[] = [];
	context.on('request', (request) => {
		if (request.serviceWorker()) downloaded.push(new URL(request.url()).pathname);
	});
	await page.evaluate(async () => {
		const registration = await navigator.serviceWorker.register('/service-worker.js?next');
		const next = registration.installing;
		if (!next) throw new Error('no new build found');
		await new Promise<void>((done) =>
			next.addEventListener('statechange', () => next.state === 'installed' && done())
		);
	});

	const after = await cachedPaths(page);
	// Every file of the build is stored again...
	expect(after[oldBuild]).toEqual(expect.arrayContaining(before[oldBuild]));
	// ...but only the page itself came over the network.
	expect(downloaded.filter((path) => path.startsWith('/_app/immutable/'))).toEqual([]);
	expect(downloaded).not.toContain(mainGamePath());
	expect(downloaded).toContain('/');
});

// Icon files' names carry no hash, so an update fetches again the stored ones whose content changed.
test('an update fetches only the character icons that changed', async ({ page, context }) => {
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
	const changed = '/data/icons/emoji/cowboy-hat-face.svg';
	const same = '/data/icons/emoji/abacus.svg';
	// The build that stored them had another picture of the Outlaw.
	await page.evaluate(
		async ({ changed, same }) => {
			const hashes = await (await caches.match('/precache-hashes.json'))!.json();
			const runtime = await caches.open('grim-games-runtime-v1');
			for (const path of [changed, same]) await runtime.put(path, new Response('older'));
			await runtime.put('/__icon-data', Response.json({ ...hashes, [changed]: 'older' }));
		},
		{ changed, same }
	);
	const downloaded: string[] = [];
	context.on('request', (request) => {
		if (request.serviceWorker()) downloaded.push(new URL(request.url()).pathname);
	});
	await page.evaluate(async () => {
		const registration = await navigator.serviceWorker.register('/service-worker.js?icons');
		const next = registration.installing;
		if (!next) throw new Error('no new build found');
		await new Promise<void>((done) =>
			next.addEventListener('statechange', () => next.state === 'installed' && done())
		);
	});

	// Home's own pictures may still be arriving.
	expect(downloaded.filter((path) => [changed, same].includes(path))).toEqual([changed]);
	const stored = (path: string) =>
		page.evaluate(async (path) => (await caches.match(path))!.text(), path);
	expect(await stored(changed)).toContain('<svg');
	expect(await stored(same)).toBe('older');
});

// Trevor (2026-10-23): updates still felt slow. Most files of an update were only renamed,
// because a file they import changed (chunk-renames.ts); those are rebuilt from the stored copy.
test('an update rebuilds a renamed file from its stored copy', async ({
	page,
	context,
	request
}) => {
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
	const [build] = Object.keys(await cachedPaths(page)).filter(
		(name) => name !== 'grim-games-runtime-v1'
	);

	// Pretend the stored build is an older one in which a page file and a file it imports had
	// other names: the import is the file that changed, the page file was only renamed.
	const { page: renamed, dependency } = await page.evaluate(async (name) => {
		const current = await caches.open(name);
		const chunks = await (await current.match('/precache-chunks.json'))!.json();
		const pagePath = Object.keys(chunks).find((path) =>
			chunks[path].names.some((file: string) => file.endsWith('.js'))
		)!;
		const depName: string = chunks[pagePath].names.find((file: string) => file.endsWith('.js'));
		const depPath = Object.keys(chunks).find((path) => path.endsWith(`/${depName}`))!;
		const oldPage = '/_app/immutable/nodes/Renamed0.js';
		const oldDep = '/_app/immutable/chunks/OldDep00.js';
		const old = await caches.open('grim-games-older');
		for (const request of await current.keys()) {
			const path = new URL(request.url).pathname;
			if (path !== pagePath && path !== depPath && path !== '/precache-chunks.json')
				await old.put(request, (await current.match(request))!);
		}
		const text = await (await current.match(pagePath))!.text();
		await old.put(
			oldPage,
			new Response(text.split(`/${depName}`).join('/OldDep00.js'), {
				headers: { 'Content-Type': 'text/javascript' }
			})
		);
		await old.put(oldDep, (await current.match(depPath))!);
		const oldChunks = { ...chunks };
		delete oldChunks[pagePath];
		delete oldChunks[depPath];
		oldChunks[oldPage] = {
			...chunks[pagePath],
			names: chunks[pagePath].names.map((file: string) => (file === depName ? 'OldDep00.js' : file))
		};
		oldChunks[oldDep] = { ...chunks[depPath], shape: 'changed' };
		await old.put('/precache-chunks.json', Response.json(oldChunks));
		await caches.delete(name);
		const runtime = await caches.open('grim-games-runtime-v1');
		await runtime.delete(depPath);
		await runtime.delete(pagePath);
		await runtime.put('/__active-build', new Response('grim-games-older'));
		return { page: pagePath, dependency: depPath };
	}, build);

	const downloaded: string[] = [];
	context.on('request', (request) => {
		if (request.serviceWorker()) downloaded.push(new URL(request.url()).pathname);
	});
	await page.evaluate(async () => {
		const registration = await navigator.serviceWorker.register('/service-worker.js?renamed');
		const next = registration.installing;
		if (!next) throw new Error('no new build found');
		await new Promise<void>((done) =>
			next.addEventListener('statechange', () => next.state === 'installed' && done())
		);
	});

	// The changed file came over the network; the renamed one was rebuilt, byte for byte.
	expect(downloaded).toContain(dependency);
	expect(downloaded).not.toContain(renamed);
	const stored = await page.evaluate(
		async ({ name, path }) => (await (await caches.open(name)).match(path))?.text(),
		{ name: build, path: renamed }
	);
	expect(stored).toBe(await (await request.get(renamed)).text());
});

// Trevor (2026-10-31): opening a game on beta ended in the browser's network error ("The
// FetchEvent … resulted in a network error response"), because the service worker had no
// stored app page and the network failed. A game address now always opens something.
test('a game address opens with no stored app page and no network', async ({ page, context }) => {
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
	const build = Object.keys(await cachedPaths(page)).find(
		(name) => name !== 'grim-games-runtime-v1'
	);
	expect(build).toBeDefined();

	// An older build's stored copy is still there: the game opens from it.
	await page.evaluate(async (name) => {
		const older = await caches.open('grim-games-older');
		const current = await caches.open(name);
		for (const request of await current.keys()) {
			const response = await current.match(request);
			if (response) await older.put(request, response);
		}
		await caches.delete(name);
	}, build!);
	await context.setOffline(true);
	await page.goto('/game/no-such-game/setup');
	await expect(page.getByText("This game isn't saved on this device.")).toBeVisible();

	// Nothing stored at all: a page that says so, with Try again once back online.
	await context.setOffline(false);
	await page.evaluate(async () => {
		for (const name of await caches.keys()) await caches.delete(name);
	});
	await context.setOffline(true);
	await page.goto('/game/no-such-game/setup');
	await expect(page.getByRole('heading', { name: "Couldn't open this page" })).toBeVisible();
	const retry = page.getByRole('button', { name: 'Try again' });
	await retry.tap();
	await expect(page.getByRole('heading', { name: "Couldn't open this page" })).toBeVisible();
	await context.setOffline(false);
	// Coming back online also reloads by itself, which can land before the network is up
	// (CI, phone project); Try again is what a person taps then.
	const game = page.getByText("This game isn't saved on this device.");
	await expect(async () => {
		if (await retry.isVisible()) await retry.tap({ timeout: 1000 }).catch(() => {});
		await expect(game).toBeVisible({ timeout: 2000 });
	}).toPass({ timeout: 20_000 });
});

// Until 2026-12-22 the server answered a build file that is not deployed yet with the app's
// page, status 200. Stored as the script, it stopped the app starting on every
// launch (2026-12-17); the service worker now drops such a copy and fetches the file again.
test('a stored app page in place of a build file is dropped, and the app starts', async ({
	page,
	context
}) => {
	await page.goto('/');
	await page.evaluate(() => navigator.serviceWorker.ready);
	await expect.poll(() => page.evaluate(() => !!navigator.serviceWorker.controller)).toBe(true);
	await page.reload();
	const root = await page.evaluate(
		() =>
			performance
				.getEntriesByType('resource')
				.map((entry) => new URL(entry.name).pathname)
				.find((path) => /^\/_app\/immutable\/nodes\/0\.[^/]+\.js$/.test(path)) ?? ''
	);
	expect(root).not.toBe('');
	await page.evaluate(async (path) => {
		const page = new Response('<!doctype html><html></html>', {
			headers: { 'Content-Type': 'text/html' }
		});
		for (const name of await caches.keys()) {
			const cache = await caches.open(name);
			if (await cache.match(path)) await cache.put(path, page.clone());
		}
	}, root);

	// A new launch: a reload could take the file from the page's own memory, past the worker.
	await page.close();
	const launch = await context.newPage();
	await launch.goto('/');
	await expect(launch.locator('#boot-failure')).toHaveCount(0);
	await expect(launch.getByRole('link', { name: 'Create room' }).first()).toBeVisible();
	const stored = await launch.evaluate(
		async (path) => (await caches.match(path))?.headers.get('Content-Type') ?? '',
		root
	);
	expect(stored).not.toMatch(/text\/html/);
});
