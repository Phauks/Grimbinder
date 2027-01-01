import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { fromBase64Url } from '../src/lib/core/codes/base64url.ts';
import { PANEL_KEY_API } from '../src/lib/core/twitch/panel-key.ts';
import { handleTwitchPanel, signPanelKey, type TwitchPanelEnv } from './twitch-panel.ts';

vi.mock('../src/lib/core/twitch/open.ts', () => ({
	TWITCH_CLIENT_ID: 'our-app',
	TWITCH_PANEL_ID: 'our-panel'
}));

const SECRET = btoa('a secret only Twitch and we know');
const NOW = new Date('2026-12-31T20:00:00Z');
const read = (part: string) => JSON.parse(new TextDecoder().decode(fromBase64Url(part))) as unknown;

/** What Twitch says of the key it is asked about. */
let twitch: () => Response;
const env = (more: Partial<TwitchPanelEnv> = {}): TwitchPanelEnv => ({
	TWITCH_KEYS: { limit: () => Promise.resolve({ success: true }) },
	TWITCH_PANEL_SECRET: SECRET,
	...more
});
const ask = (init: RequestInit = {}, more?: Partial<TwitchPanelEnv>) => {
	const url = new URL(PANEL_KEY_API, 'https://app.example');
	const request = new Request(url, {
		method: 'POST',
		headers: { Authorization: 'OAuth streamers0key' },
		...init
	});
	return handleTwitchPanel(request, env(more), url);
};

beforeEach(() => {
	vi.useFakeTimers({ now: NOW });
	twitch = () => Response.json({ client_id: 'our-app', user_id: '42' });
	vi.stubGlobal('fetch', () => Promise.resolve(twitch()));
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

describe('a key for the viewer panel', () => {
	it('reaches the channel it was asked for, and nothing else, for an hour', async () => {
		const answer = await ask();
		expect(answer?.status).toBe(200);
		expect(answer?.headers.get('Cache-Control')).toBe('no-store');
		const { key, until } = (await answer!.json()) as { key: string; until: number };
		expect(until).toBe(NOW.getTime() + 3_600_000);
		const [head, said] = key.split('.');
		expect(read(head)).toEqual({ alg: 'HS256', typ: 'JWT' });
		expect(read(said)).toEqual({
			exp: until / 1000,
			user_id: '42',
			role: 'external',
			channel_id: '42',
			pubsub_perms: { send: ['broadcast'] }
		});
	});

	it('is signed with the panel’s secret', async () => {
		const [head, said, signature] = (await signPanelKey(SECRET, '42', NOW.getTime())).split('.');
		const secret = await crypto.subtle.importKey(
			'raw',
			new TextEncoder().encode(atob(SECRET)),
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['verify']
		);
		const signed = new TextEncoder().encode(`${head}.${said}`);
		const given = fromBase64Url(signature) as Uint8Array<ArrayBuffer>;
		expect(await crypto.subtle.verify('HMAC', secret, given, signed)).toBe(true);
	});

	it('is given to nobody Twitch doesn’t vouch for, nor to another app’s user', async () => {
		twitch = () => Response.json({ client_id: 'another-app', user_id: '42' });
		expect((await ask())?.status).toBe(401);
		twitch = () => new Response('{}', { status: 401 });
		expect((await ask())?.status).toBe(401);
		twitch = () => new Response('', { status: 503 });
		expect((await ask())?.status).toBe(502);
		expect((await ask({ headers: {} }))?.status).toBe(401);
	});

	it('is off without the secret, and limited', async () => {
		expect((await ask({}, { TWITCH_PANEL_SECRET: undefined }))?.status).toBe(404);
		const none = { limit: () => Promise.resolve({ success: false }) };
		expect((await ask({}, { TWITCH_KEYS: none }))?.status).toBe(429);
		expect((await ask({ method: 'GET' }))?.status).toBe(405);
	});
});
