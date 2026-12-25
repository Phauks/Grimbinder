import { afterEach, describe, expect, it, vi } from 'vitest';
import { PUBLIC_GAMES_NOW_API } from '../src/lib/core/sync/public-games.ts';
import { OPEN_GAMES_API } from '../src/lib/core/sync/open-games-feed.ts';
import { handlePublicGames } from './public-games.ts';

// Only workerd has it; the rooms here are stand-ins.
vi.mock('cloudflare:workers', () => ({ DurableObject: class {} }));

afterEach(() => vi.useRealTimers());

describe("Home's public games", () => {
	it('asks the rooms once a minute, however many people open Home', async () => {
		vi.useFakeTimers({ now: 1_800_000_000_000 });
		const publicGame = vi.fn(async (code: string) => ({ code, listing: {}, seats: [null] }));
		const env = {
			ROOM_JOINS: { limit: async () => ({ success: true }) },
			LIVE_GAMES: { idFromName: () => 'all', get: () => ({ listed: async () => ['111111'] }) },
			ROOMS: { idFromName: (code: string) => code, get: () => ({ publicGame }) }
		} as unknown as Parameters<typeof handlePublicGames>[1];
		const url = new URL(PUBLIC_GAMES_NOW_API, 'https://room.test');
		const ask = async () =>
			(await (await handlePublicGames(new Request(url), env, url))!.json()) as {
				games: { code: string }[];
			};
		expect((await ask()).games.map((g) => g.code)).toEqual(['111111']);
		await ask();
		expect(publicGame).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(61_000);
		await ask();
		expect(publicGame).toHaveBeenCalledTimes(2);
	});
});

describe('the open games feed for other sites', () => {
	it('is readable from any site and asks the rooms once a minute', async () => {
		vi.useFakeTimers({ now: 1_800_000_000_000 });
		const publicGame = vi.fn(async (code: string) => ({
			code,
			listing: {
				name: 'Friday',
				description: '',
				tags: [],
				players: 'everyone',
				language: 'en',
				talk: 'voice'
			},
			game: { id: 'botc', name: 'Clocktower', host: 'Storyteller' },
			seats: ['Ada', null]
		}));
		const env = {
			ROOM_JOINS: { limit: async () => ({ success: true }) },
			LIVE_GAMES: { idFromName: () => 'all', get: () => ({ listed: async () => ['222222'] }) },
			ROOMS: { idFromName: (code: string) => code, get: () => ({ publicGame }) }
		} as unknown as Parameters<typeof handlePublicGames>[1];
		const url = new URL(OPEN_GAMES_API, 'https://room.test');
		const ask = () => handlePublicGames(new Request(url), env, url);
		const first = (await ask())!;
		expect(first.headers.get('Access-Control-Allow-Origin')).toBe('*');
		expect(first.headers.get('Cache-Control')).toBe('public, max-age=60');
		const feed = (await first.json()) as { itemListElement: { url: string }[] };
		expect(feed.itemListElement.map((e) => e.url)).toEqual([
			'https://room.test/public-games/222222'
		]);
		expect(JSON.stringify(feed)).not.toContain('Ada');
		await ask();
		expect(publicGame).toHaveBeenCalledTimes(1);
		vi.advanceTimersByTime(61_000);
		await ask();
		expect(publicGame).toHaveBeenCalledTimes(2);
	});

	it('only answers reads', async () => {
		const url = new URL(OPEN_GAMES_API, 'https://room.test');
		const env = {} as Parameters<typeof handlePublicGames>[1];
		const response = await handlePublicGames(new Request(url, { method: 'POST' }), env, url);
		expect(response!.status).toBe(405);
	});
});
