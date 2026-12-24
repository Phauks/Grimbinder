import { describe, expect, it, vi } from 'vitest';
import type { ScheduleDraft } from '../src/lib/core/schedule/schedule.ts';
import { appPage } from './app-page.ts';
import { gameName } from './link-preview.ts';
import { openRoom, signedIn, testEnv } from './testing/client.ts';

const PAGE =
	'<meta property="og:title" content="App" />\n<meta property="og:description" content="About" />';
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
		host.send({ type: 'party', kind: 'spyfall' });
		await vi.waitFor(async () =>
			expect(title(await (await ask(`/join/${code}`)).text())).toBe('Join a game of Spyfall')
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
			games: ['mafia', 'insider'],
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
		expect(html).toMatch(/ ET\nMafia, Insider, in person, 9 seats"/);
		expect(html).not.toContain('Secret');
		expect(await (await ask('/scheduled/aaaaaaaaaa')).text()).toBe(PAGE);
	});
});

it('names the games the app brings, of every kind', () => {
	expect(['mafia', 'dry-county', 'two-rooms', 'one-night', 'nothing'].map(gameName)).toEqual([
		'Mafia',
		'Dry County',
		'Two Rooms and a Boom',
		'One Night',
		undefined
	]);
});
