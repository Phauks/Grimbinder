/** What the Worker asks Steam about a game, and the little of its answer that it passes on. */
import { afterEach, describe, expect, it, vi } from 'vitest';
import { STEAM_GAME_API } from '../src/lib/core/tabletop-simulator/steam-game.ts';
import { handleSteamGame, type SteamGameEnv } from './steam-game.ts';

const ID = '3385562324';
const FILE = 'https://cdn.steamusercontent.com/ugc/1/A/';
const item = {
	publishedfileid: ID,
	result: 1,
	creator: '76561190000000000',
	consumer_app_id: 286160,
	file_size: '127962',
	file_url: FILE,
	preview_url: 'https://images.steamusercontent.com/ugc/2/B/',
	title: 'The Frozen Inn',
	time_updated: 1746011329,
	visibility: 0,
	banned: 0
};
const steam = vi.fn<(url: string, init: RequestInit) => Promise<Response>>();
const limit = vi.fn(async () => ({ success: true }));
const env = { CONNECTOR_ASKS: { limit } } as unknown as SteamGameEnv;

async function ask(body: unknown, asked = env, method = 'POST') {
	vi.stubGlobal('fetch', steam);
	const url = new URL(`https://app.example${STEAM_GAME_API}`);
	const init = { method, ...(method === 'POST' ? { body: JSON.stringify(body) } : {}) };
	return (await handleSteamGame(new Request(url, init), asked, url))!;
}
const says = (details: unknown) =>
	steam.mockResolvedValueOnce(Response.json({ response: { publishedfiledetails: [details] } }));

afterEach(() => {
	vi.unstubAllGlobals();
	steam.mockReset();
	limit.mockClear();
});

describe('looking up a game on Steam', () => {
	it('passes on what the page shows, and nothing of its maker', async () => {
		says(item);
		const answer = await ask({ id: ID });
		expect(await answer.json()).toEqual({
			game: {
				id: ID,
				name: 'The Frozen Inn',
				file: FILE,
				size: 127962,
				updated: 1746011329000,
				picture: item.preview_url
			}
		});
		const [address, init] = steam.mock.calls[0];
		expect(new URL(address).hostname).toBe('api.steampowered.com');
		expect(String(init.body)).toBe(`itemcount=1&publishedfileids%5B0%5D=${ID}`);
	});

	it.each([
		['hidden', { visibility: 2 }, 'missing'],
		['gone', { result: 9 }, 'missing'],
		['banned', { banned: 1 }, 'missing'],
		['another game’s', { consumer_app_id: 440 }, 'notGame'],
		['kept elsewhere', { file_url: 'https://example.org/game' }, 'notGame'],
		['a look-alike host', { file_url: 'https://evilsteamusercontent.com/x' }, 'notGame']
	])('says why it can’t have one that is %s', async (_, change, problem) => {
		says({ ...item, ...change });
		expect(await (await ask({ id: ID })).json()).toEqual({ problem });
	});

	it('asks nothing for what is no item, or for a caller who has asked too much', async () => {
		expect((await ask({ id: '../1' })).status).toBe(400);
		expect((await ask({ id: 3385562324 })).status).toBe(400);
		expect((await ask(undefined, env, 'GET')).status).toBe(405);
		limit.mockResolvedValueOnce({ success: false });
		expect((await ask({ id: ID })).status).toBe(429);
		expect(steam).not.toHaveBeenCalled();
	});

	it('follows no redirect, and says when Steam fails', async () => {
		steam.mockResolvedValueOnce(
			new Response(null, { status: 302, headers: { Location: 'https://example.org' } })
		);
		expect((await ask({ id: ID })).status).toBe(502);
		expect(steam).toHaveBeenCalledTimes(1);
		steam.mockRejectedValueOnce(new TypeError('no'));
		expect((await ask({ id: ID })).status).toBe(502);
	});
});
