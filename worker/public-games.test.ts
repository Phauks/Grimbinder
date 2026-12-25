import { afterEach, describe, expect, it, vi } from 'vitest';
import { PUBLIC_GAMES_NOW_API } from '../src/lib/core/sync/public-games.ts';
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
