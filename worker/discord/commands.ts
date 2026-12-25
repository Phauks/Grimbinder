/**
 * The bot's one command, `/games` (plan M179): what is open and coming up, shown only to whoever
 * typed it. Discord sends each command here as a signed request and waits 3 seconds for the answer
 * (docs.discord.com/developers/interactions). Off until the site has the app's public key.
 *
 * It lists games only in a channel that groups post theirs in, and only the kinds they post, so
 * nobody learns more from it than from the channel's posts.
 */
import {
	elsewhereAnswer,
	gamesAnswer,
	type GamesAnswer
} from '../../src/lib/core/discord/games-list.ts';
import { readCappedText } from '../../src/lib/core/sync/request-body.ts';
import { fail, json, type FriendsEnv } from '../friends/routes.ts';
import { askDiscord, discordBot, type DiscordSettings } from './api.ts';
import { openGames, scheduledGames } from './games.ts';

const COMMANDS = [
	{
		name: 'games',
		description: 'See the games open now and coming up',
		type: 1,
		// On a server only, never in a private chat with the bot.
		contexts: [0],
		integration_types: [0]
	}
];

const MAX_COMMAND = 65_536;

/** Tells Discord the bot's commands: all of them each time, so doing it again changes nothing. */
export async function listCommands(env: DiscordSettings): Promise<void> {
	const bot = discordBot(env);
	if (!bot || !env.DISCORD_PUBLIC_KEY) return;
	const answer = await askDiscord(bot, 'PUT', `/applications/${bot.id}/commands`, COMMANDS);
	if (!answer.ok) console.error('discord: the commands were not taken:', answer.why);
}

const bytes = (hex: string | null | undefined, length: number) =>
	hex?.length === length * 2 && /^[0-9a-f]+$/i.test(hex)
		? Uint8Array.from({ length }, (_, i) => parseInt(hex.slice(i * 2, i * 2 + 2), 16))
		: undefined;

/** Whether Discord signed this, with the key only it holds. */
async function signedByDiscord(request: Request, key: string, body: string): Promise<boolean> {
	const publicKey = bytes(key.trim(), 32);
	const signature = bytes(request.headers.get('X-Signature-Ed25519'), 64);
	const at = request.headers.get('X-Signature-Timestamp');
	if (!publicKey || !signature || !at) return false;
	return crypto.subtle.verify(
		'Ed25519',
		await crypto.subtle.importKey('raw', publicKey, 'Ed25519', false, ['verify']),
		signature,
		new TextEncoder().encode(at + body)
	);
}

/** What Discord sends, as far as it is read here. */
interface Interaction {
	type?: number;
	guild_id?: string;
	/** A thread's `parent_id` is the channel it is in. */
	channel?: { id?: string; parent_id?: string | null };
	data?: { name?: string };
}

async function games(
	env: FriendsEnv,
	server: string,
	channel: NonNullable<Interaction['channel']>,
	now: number
): Promise<GamesAnswer> {
	const codes = await env.DISCORD_SERVERS.get(env.DISCORD_SERVERS.idFromName(server)).groups();
	const links = await Promise.all(
		codes.map(async (code) => ({
			code,
			link: await env.DISCORD_GROUPS.get(env.DISCORD_GROUPS.idFromName(code)).link()
		}))
	);
	const posting = links.flatMap(({ code, link }) =>
		link?.server.id === server && link.channel ? [{ code, link, channel: link.channel.id }] : []
	);
	const here = posting.filter(({ channel: id }) => id === channel.id || id === channel.parent_id);
	if (!here.length) return elsewhereAnswer(posting.map(({ channel: id }) => id));
	const found = await Promise.all(
		here.map(async ({ code, link }) => ({
			open: link.open ? await openGames(env, code, link.since, now) : [],
			coming: link.scheduled ? await scheduledGames(env, code, now) : []
		}))
	);
	// A game that shows in two of the groups is one line.
	const once = <T extends { key: string; post: unknown }>(all: T[]): T['post'][] => [
		...new Map(all.map((game) => [game.key, game.post])).values()
	];
	return gamesAnswer(
		once(found.flatMap(({ open }) => open)),
		once(found.flatMap(({ coming }) => coming))
	);
}

/** A command, or Discord checking that this address answers for the bot. */
export async function handleCommand(request: Request, env: FriendsEnv): Promise<Response> {
	const key = env.DISCORD_PUBLIC_KEY;
	if (!discordBot(env) || !key || request.method !== 'POST') return fail(404, 'Not found');
	const body = await readCappedText(request, MAX_COMMAND);
	if (body === undefined || !(await signedByDiscord(request, key, body))) {
		return fail(401, 'Not signed by Discord');
	}
	const asked = JSON.parse(body) as Interaction;
	if (asked.type === 1) return json({ type: 1 });
	if (asked.type !== 2 || asked.data?.name !== 'games' || !asked.guild_id || !asked.channel) {
		return fail(400, 'Not a command of ours');
	}
	return json({ type: 4, data: await games(env, asked.guild_id, asked.channel, Date.now()) });
}
