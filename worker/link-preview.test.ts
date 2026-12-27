import { describe, expect, it, vi } from 'vitest';
import { SITE_URL } from '../src/lib/core/brand.ts';
import { ADMIN_NEWS_API } from '../src/lib/core/news/news.ts';
import type { ScheduleDraft } from '../src/lib/core/schedule/schedule.ts';
import { OUT_OF_PLACE } from '../src/lib/core/testing/games/game-files.test-support.ts';
import { appPage } from './app-page.ts';
import { gameName } from './link-preview.ts';
import { ADMIN_EMAIL, openRoom, signedIn, testEnv } from './testing/client.ts';

const PAGE =
	'<meta property="og:title" content="App" />\n<meta property="og:description" content="About" />\n<meta property="og:image" content="icon" />';
const assets = {
	fetch: async () => new Response(PAGE, { headers: { 'Content-Type': 'text/html', ETag: '"1"' } })
} as unknown as Fetcher;

const ask = (path: string, env: object = {}) => {
	const url = new URL(path, 'https://app.example');
	return appPage(new Request(url), { ...testEnv, ASSETS: assets, ...env }, url);
};
const title = (html: string) => /og:title" content="([^"]*)"/.exec(html)?.[1];

describe("a room link's preview", () => {
	it('says which room, and its game once one is chosen', async () => {
		const { code, host } = await openRoom();
		const before = await ask(`/join/${code}`);
		// A browser must not take this page for the one without it.
		expect(before.headers.get('ETag')).toBeNull();
		const html = await before.text();
		expect(title(html)).toBe('Join a game');
		expect(html).toContain(`Room ${code.slice(0, 3)} ${code.slice(3)}`);
		host.send({ type: 'party', file: OUT_OF_PLACE });
		await vi.waitFor(async () =>
			expect(title(await (await ask(`/join/${code}`)).text())).toBe('Join a game of Out of Place')
		);
	});

	it("is the app's own for a room that isn't open, and past the limit on trying codes", async () => {
		expect(await (await ask('/join/000000')).text()).toBe(PAGE);
		const { code } = await openRoom();
		const spent = { limit: async () => ({ success: false }) };
		expect(await (await ask(`/join/${code}`, { ROOM_JOINS: spent })).text()).toBe(PAGE);
	});
});

describe("a scheduled game's preview", () => {
	it('gives its name, start, games and seats, but not where it is', async () => {
		const poster = await signedIn('poster@example.com', 'Poster');
		const draft: ScheduleDraft = {
			name: 'Thursday & friends',
			games: ['mafia', 'werewolf'],
			host: 'me',
			about: '',
			tags: [],
			players: 'everyone',
			at: Date.now() + 60 * 60 * 1000,
			repeats: 'never',
			seats: 9,
			location: 'person',
			place: '12 Secret Street',
			visibility: [],
			zone: 'America/New_York'
		};
		const { id } = (await (await poster.post('/api/scheduled', { draft })).json()) as {
			id: string;
		};
		const html = await (await ask(`/scheduled/${id}`)).text();
		expect(title(html)).toBe('Thursday &amp; friends');
		expect(html).toMatch(/ ET\nMafia, Werewolf, in person, 9 seats"/);
		expect(html).not.toContain('Secret');
		expect(await (await ask('/scheduled/aaaaaaaaaa')).text()).toBe(PAGE);
	});
});

it('names the games the app brings', () => {
	expect(['mafia', 'nothing'].map(gameName)).toEqual(['Mafia', undefined]);
});

it("gives a live news post's title, first paragraph and picture, and says nothing of a draft", async () => {
	const admin = await signedIn(ADMIN_EMAIL);
	const picture = `${'0'.repeat(32)}.jpg`;
	const post = { title: 'Come & play', text: 'One.\n\nTwo.', picture };
	await admin.post(ADMIN_NEWS_API, { ...post, at: 'now' });
	await admin.post(ADMIN_NEWS_API, { ...post, title: 'Secret', at: null });
	const html = await (await ask('/news/come-play')).text();
	expect(title(html)).toBe('Come &amp; play');
	expect(html).toContain('og:description" content="One."');
	expect(html).toContain(`og:image" content="${SITE_URL}/api/news/file/${picture}"`);
	for (const id of ['secret', 'none']) expect(await (await ask(`/news/${id}`)).text()).toBe(PAGE);
});
