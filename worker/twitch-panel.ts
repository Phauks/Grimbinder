/**
 * Keys for the viewer panel on Twitch (plan M227). Twitch takes what a panel shows only with a key
 * signed with the panel's secret, which stays here. A streamer's device asks with its own Twitch
 * key: we ask Twitch whose it is, sign one that reaches that channel's panel and no other, and keep
 * neither. The device then sends the game to Twitch itself
 * (https://dev.twitch.tv/docs/extensions/building/backend/, "Signing the JWT").
 */
import { toBase64Url } from '../src/lib/core/codes/base64url.ts';
import { TWITCH_CLIENT_ID, TWITCH_PANEL_ID } from '../src/lib/core/twitch/open.ts';
import { PANEL_KEY_API, type PanelKey } from '../src/lib/core/twitch/panel-key.ts';
import { clientAddress, noStore, text } from './http.ts';
import { fetchOutside } from './outside-fetch.ts';
import { allowed, type LimitsEnv } from './rate-limits.ts';

export interface TwitchPanelEnv extends LimitsEnv {
	TWITCH_KEYS: RateLimit;
	/** The panel's secret, as Twitch's console gives it (base64). Without it there is no panel. */
	TWITCH_PANEL_SECRET?: string;
}

const KEY_MS = 60 * 60 * 1000;

const encoded = (value: unknown): string =>
	toBase64Url(new TextEncoder().encode(JSON.stringify(value)));

/** A key for one channel's panel, good until `until`. */
export async function signPanelKey(
	secret: string,
	channel: string,
	until: number
): Promise<string> {
	const signing = await crypto.subtle.importKey(
		'raw',
		Uint8Array.from(atob(secret), (c) => c.charCodeAt(0)),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	);
	const said = `${encoded({ alg: 'HS256', typ: 'JWT' })}.${encoded({
		exp: Math.floor(until / 1000),
		// The channel's own id, not the panel's owner's: it may change nothing but this channel's.
		user_id: channel,
		role: 'external',
		channel_id: channel,
		pubsub_perms: { send: ['broadcast'] }
	})}`;
	const signature = await crypto.subtle.sign('HMAC', signing, new TextEncoder().encode(said));
	return `${said}.${toBase64Url(new Uint8Array(signature))}`;
}

/** The channel a streamer's key is for; none when Twitch refuses it or it is another app's. */
async function channelOf(authorization: string): Promise<string | undefined> {
	const reply = await fetchOutside('https://id.twitch.tv/oauth2/validate', {
		headers: { Authorization: authorization }
	});
	if (!reply.ok) {
		await reply.body?.cancel();
		if (reply.status === 401) return undefined;
		throw new Error(`Twitch: ${reply.status}`);
	}
	const { client_id: app, user_id: id } = (await reply.json()) as Record<string, unknown>;
	return app === TWITCH_CLIENT_ID && typeof id === 'string' && /^\d+$/.test(id) ? id : undefined;
}

export async function handleTwitchPanel(
	request: Request,
	env: TwitchPanelEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname !== PANEL_KEY_API) return undefined;
	if (request.method !== 'POST') return text('Method not allowed', 405);
	const secret = env.TWITCH_PANEL_SECRET;
	if (!secret || !TWITCH_CLIENT_ID || !TWITCH_PANEL_ID) return text('Not found', 404);
	if (!(await allowed(env, env.TWITCH_KEYS, clientAddress(request))))
		return text('Too many tries. Try again in a minute.', 429);
	const authorization = request.headers.get('Authorization') ?? '';
	if (!/^OAuth \w+$/.test(authorization)) return text('Not signed in to Twitch', 401);
	const channel = await channelOf(authorization).catch(() => null);
	if (channel === null) return text('Couldn’t reach Twitch', 502);
	if (!channel) return text('Not signed in to Twitch', 401);
	const until = Date.now() + KEY_MS;
	const answer: PanelKey = { key: await signPanelKey(secret, channel, until), until };
	return Response.json(answer, { headers: noStore });
}
