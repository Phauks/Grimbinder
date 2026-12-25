/**
 * Asking Discord for something as our bot, by its REST API (docs.discord.com/developers). The bot
 * holds no connection open: a post is one web request, so it runs in this Worker (Trevor,
 * 2026-12-24, plan M179). Off until its settings are there.
 */
import { SITE_URL } from '../../src/lib/core/brand.ts';
import {
	BOT_PERMISSIONS,
	type BotMember,
	type ServerChannel
} from '../../src/lib/core/discord/permissions.ts';

/** Set in Cloudflare by whoever runs the site; without all three there is no bot. */
export interface DiscordSettings {
	/** The app's id on Discord's developer site: not secret, and the bot's own account id too. */
	DISCORD_APP_ID?: string;
	/** Secrets: the app's OAuth2 client secret, and the bot's token. */
	DISCORD_CLIENT_SECRET?: string;
	DISCORD_BOT_TOKEN?: string;
	/** The app's public key, which proves a command came from Discord. Without it there are none. */
	DISCORD_PUBLIC_KEY?: string;
}

interface Bot {
	id: string;
	secret: string;
	token: string;
}

/** The bot's settings; undefined on a site that has none. */
export function discordBot(env: DiscordSettings): Bot | undefined {
	const { DISCORD_APP_ID: id, DISCORD_CLIENT_SECRET: secret, DISCORD_BOT_TOKEN: token } = env;
	return id && secret && token ? { id, secret, token } : undefined;
}

const API = 'https://discord.com/api/v10';
const PATIENCE_MS = 10_000;
/** Discord turns away anyone who doesn't say who they are in this form (reference, "User Agent"). */
const USER_AGENT = `DiscordBot (${SITE_URL}, 1)`;

/**
 * What came of a request:
 * - `limited`: too many; ask again after `wait` ms.
 * - `gone`: the message or event was deleted.
 * - `refused`: the bot isn't let in that channel or server, or it no longer exists.
 * - `keys`: our own token is wrong.
 * - `down`: Discord didn't answer.
 * - `bad`: Discord can't read what we sent, so sending it again is no use.
 */
export type DiscordAnswer<T> =
	| { ok: true; value: T }
	| { ok: false; why: 'limited'; wait: number }
	| { ok: false; why: 'gone' | 'refused' | 'keys' | 'down' | 'bad' };

/** Discord's codes for a message, and an event, that isn't there. */
const UNKNOWN: unknown[] = [10008, 10070];

async function read<T>(answer: Response): Promise<DiscordAnswer<T>> {
	if (answer.status === 204) return { ok: true, value: undefined as T };
	const body = (await answer.json().catch(() => undefined)) as
		(T & { code?: unknown; retry_after?: unknown }) | undefined;
	if (answer.ok) {
		return body === undefined ? { ok: false, why: 'down' } : { ok: true, value: body };
	}
	if (answer.status === 429) {
		const seconds = Number(body?.retry_after ?? answer.headers.get('Retry-After'));
		return { ok: false, why: 'limited', wait: Math.ceil((seconds > 0 ? seconds : 60) * 1000) };
	}
	if (answer.status === 401) return { ok: false, why: 'keys' };
	if (answer.status === 404 && UNKNOWN.includes(body?.code)) return { ok: false, why: 'gone' };
	if (answer.status === 403 || answer.status === 404) return { ok: false, why: 'refused' };
	return { ok: false, why: answer.status >= 500 ? 'down' : 'bad' };
}

async function send<T>(path: string, init: RequestInit): Promise<DiscordAnswer<T>> {
	try {
		return await read<T>(
			await fetch(`${API}${path}`, {
				...init,
				redirect: 'manual',
				headers: { ...init.headers, 'User-Agent': USER_AGENT },
				signal: AbortSignal.timeout(PATIENCE_MS)
			})
		);
	} catch {
		return { ok: false, why: 'down' };
	}
}

/** One request as the bot. */
export function askDiscord<T>(
	bot: Bot,
	method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
	path: string,
	body?: unknown
): Promise<DiscordAnswer<T>> {
	return send<T>(path, {
		method,
		headers: { Authorization: `Bot ${bot.token}`, 'Content-Type': 'application/json' },
		...(body === undefined ? {} : { body: JSON.stringify(body) })
	});
}

/** Discord's own page, where someone who manages a server adds the bot to it. */
export function addBotPage(bot: Bot, returnTo: string, state: string): string {
	const page = new URL('https://discord.com/oauth2/authorize');
	page.search = new URLSearchParams({
		client_id: bot.id,
		response_type: 'code',
		scope: 'bot applications.commands',
		permissions: String(BOT_PERMISSIONS),
		integration_type: '0',
		redirect_uri: returnTo,
		state
	}).toString();
	return page.href;
}

export interface DiscordServer {
	id: string;
	name: string;
}

/**
 * The server the bot was just added to, for the code Discord sent the person back with. Only this
 * answer says so for certain: the `guild_id` in the address is a hint anyone could change
 * (topics/oauth2, "Advanced Bot Authorization"). The person's own token in it isn't kept.
 */
export async function serverAddedTo(
	bot: Bot,
	code: string,
	returnTo: string
): Promise<DiscordServer | undefined> {
	const answer = await send<{ guild?: { id?: unknown; name?: unknown } }>('/oauth2/token', {
		method: 'POST',
		headers: { Authorization: `Basic ${btoa(`${bot.id}:${bot.secret}`)}` },
		body: new URLSearchParams({
			grant_type: 'authorization_code',
			code,
			redirect_uri: returnTo
		})
	});
	const server = answer.ok ? answer.value.guild : undefined;
	return typeof server?.id === 'string' && typeof server.name === 'string'
		? { id: server.id, name: server.name.slice(0, 100) }
		: undefined;
}

/** What `channelsToPostIn` needs to know about a server. */
export async function serverChannels(
	bot: Bot,
	server: string
): Promise<DiscordAnswer<{ channels: ServerChannel[]; member: BotMember }>> {
	const [channels, member, rights] = await Promise.all([
		askDiscord<ServerChannel[]>(bot, 'GET', `/guilds/${server}/channels`),
		askDiscord<{ roles: string[] }>(bot, 'GET', `/guilds/${server}/members/${bot.id}`),
		askDiscord<{ permissions: string }>(
			bot,
			'GET',
			`/guilds/${server}/permissions/member/${bot.id}`
		)
	]);
	if (!channels.ok) return channels;
	if (!member.ok) return member;
	if (!rights.ok) return rights;
	return {
		ok: true,
		value: {
			channels: channels.value,
			member: {
				id: bot.id,
				server,
				roles: member.value.roles,
				permissions: rights.value.permissions
			}
		}
	};
}
