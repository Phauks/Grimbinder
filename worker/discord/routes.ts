/**
 * Connecting a group to a channel on a Discord server (plan M179). Its owner goes to Discord's own
 * page, which only lets someone who manages a server add the bot there, and comes back to
 * `DISCORD_RETURN_PATH`; then they choose a channel. Until this site has a bot (api.ts), groups
 * say nothing of Discord and every path here answers 404.
 *
 * The word that goes to Discord and back (`state`) is only good in the browser that left, which
 * holds it in a cookie with the group's code. So nobody can be sent a link that connects their
 * server to someone else's group, and the code never travels in an address (groups.ts).
 */
import { channelsToPostIn } from '../../src/lib/core/discord/permissions.ts';
import {
	DISCORD_COMMANDS_PATH,
	DISCORD_BACK,
	DISCORD_FAILED,
	DISCORD_RETURN_PATH,
	GROUP_DISCORD_CHANNELS_API,
	GROUP_DISCORD_CONNECT_API,
	GROUP_DISCORD_DISCONNECT_API,
	GROUP_DISCORD_SET_API,
	GROUPS_API,
	GROUPS_PATH,
	normaliseGroupCode,
	type GroupDiscord,
	type GroupDiscordChannels,
	type GroupDiscordPage
} from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import { accountGroups, friendGroup } from '../friends/groups.ts';
import { fail, json, type FriendsEnv } from '../friends/routes.ts';
import { addBotPage, discordBot, serverAddedTo, serverChannels } from './api.ts';
import { handleCommand, listCommands } from './commands.ts';
import { CONNECT_MS, type DiscordEnv, type DiscordGroup } from './group-posts.ts';

const COOKIE = 'discord-group';

const postsOf = (env: DiscordEnv, code: string): DurableObjectStub<DiscordGroup> =>
	env.DISCORD_GROUPS.get(env.DISCORD_GROUPS.idFromName(code));

const cookie = (value: string, seconds: number) =>
	`${COOKIE}=${value}; Path=${DISCORD_RETURN_PATH}; HttpOnly; Secure; SameSite=Lax; Max-Age=${seconds}`;

/** Where the group's games are posted, as `accountId` sees it; undefined on a site with no bot. */
export async function groupDiscord(
	env: DiscordEnv,
	code: string,
	accountId: string,
	owner: boolean
): Promise<GroupDiscord | null | undefined> {
	if (!discordBot(env)) return undefined;
	const link = await postsOf(env, code).link();
	if (!link) return null;
	const { server, channel, open, scheduled, events, problem, eventsRefused, by } = link;
	return {
		server: server.name,
		channel: channel?.name ?? null,
		open,
		scheduled,
		events,
		...(owner
			? {
					settings: {
						channelId: channel?.id ?? null,
						...(problem ? { problem } : {}),
						...(eventsRefused ? { eventsRefused } : {}),
						mayChoose: by === accountId
					}
				}
			: {})
	};
}

/** The group was deleted, or `accountId` left it. Never fails what it is part of. */
export async function leaveDiscord(
	env: DiscordEnv,
	code: string,
	accountId?: string
): Promise<void> {
	// Even with the bot switched off since: what is kept here goes with the group.
	try {
		const posts = postsOf(env, code);
		await (accountId ? posts.forget(accountId) : posts.disconnect());
	} catch (error) {
		console.error('discord:', error);
	}
}

/** Handles the group paths about Discord for `accountId`; undefined for any other path. */
export async function handleGroupDiscord(
	request: Request,
	env: FriendsEnv,
	path: string,
	accountId: string,
	body: Record<string, unknown> | undefined
): Promise<Response | undefined> {
	if (!path.startsWith(`${GROUPS_API}/discord/`)) return undefined;
	const bot = discordBot(env);
	const code = normaliseGroupCode(body?.code);
	if (!bot || !code || (await friendGroup(env, code).info())?.owner !== accountId) {
		return fail(404, 'Not found');
	}
	const posts = postsOf(env, code);
	const groups = async () => json({ groups: await accountGroups(env, accountId) });
	if (path === GROUP_DISCORD_DISCONNECT_API) {
		await posts.disconnect();
		return groups();
	}
	if (path === GROUP_DISCORD_CONNECT_API) {
		const nonce = await posts.begin(accountId, Date.now());
		const returnTo = new URL(DISCORD_RETURN_PATH, request.url).href;
		const answer = json({ url: addBotPage(bot, returnTo, nonce) } satisfies GroupDiscordPage);
		answer.headers.append('Set-Cookie', cookie(`${code}.${nonce}`, CONNECT_MS / 1000));
		return answer;
	}
	const link = await posts.link();
	if (!link) return fail(404, 'Not found');
	const wanted = path === GROUP_DISCORD_SET_API ? body?.channel : undefined;
	let channel: { id: string; name: string } | undefined;
	if (path === GROUP_DISCORD_CHANNELS_API || wanted !== undefined) {
		// Only who showed Discord they manage the server sees its channels.
		if (link.by !== accountId) return fail(403, 'Connect to Discord again to change the channel.');
		// Each ask is three of Discord's, which every group shares.
		if (
			env.FRIEND_LOOKUPS &&
			!(await env.FRIEND_LOOKUPS.limit({ key: `discord:${accountId}` })).success
		) {
			return fail(429, 'Too many tries. Wait a minute and try again.');
		}
		const server = await serverChannels(bot, link.server.id);
		if (!server.ok) {
			return server.why === 'refused'
				? fail(409, 'The bot is no longer on that server. Connect to Discord again.')
				: fail(502, 'Discord isn’t answering. Try again in a minute.');
		}
		const channels = channelsToPostIn(server.value.channels, server.value.member);
		if (path === GROUP_DISCORD_CHANNELS_API) {
			return json({ channels } satisfies GroupDiscordChannels);
		}
		channel = channels.find(({ id }) => id === wanted);
		if (!channel) return fail(409, 'The bot can’t post in that channel.');
	}
	if (path !== GROUP_DISCORD_SET_API) return fail(404, 'Not found');
	const choice = (value: unknown) => (typeof value === 'boolean' ? value : undefined);
	await posts.choose(
		{
			channel,
			open: choice(body?.open),
			scheduled: choice(body?.scheduled),
			events: choice(body?.events)
		},
		Date.now()
	);
	return groups();
}

/** Someone back from Discord's page, or a command typed there; undefined for any other path. */
export async function handleDiscord(
	request: Request,
	env: FriendsEnv,
	url: URL
): Promise<Response | undefined> {
	if (url.pathname === DISCORD_COMMANDS_PATH) return handleCommand(request, env);
	if (url.pathname !== DISCORD_RETURN_PATH) return undefined;
	const bot = discordBot(env);
	if (!bot || request.method !== 'GET') return fail(404, 'Not found');
	const held = new RegExp(`(?:^|; )${COOKIE}=([A-Z0-9]+)\\.([0-9a-f-]+)(?:;|$)`).exec(
		request.headers.get('Cookie') ?? ''
	);
	const group = normaliseGroupCode(held?.[1]);
	const back = (hash = DISCORD_BACK) =>
		new Response(null, {
			status: 303,
			headers: {
				Location: `${group ? `${GROUPS_PATH}/${group}` : GROUPS_PATH}${hash}`,
				'Cache-Control': 'no-store',
				'Referrer-Policy': 'no-referrer',
				'Set-Cookie': cookie('', 0)
			}
		});
	const nonce = url.searchParams.get('state');
	if (!group || !nonce || held?.[2] !== nonce) return back(DISCORD_FAILED);
	const posts = postsOf(env, group);
	const by = await posts.cameBack(nonce, Date.now());
	// They pressed Cancel there: nothing went wrong.
	if (url.searchParams.get('error') === 'access_denied') return back();
	const code = url.searchParams.get('code');
	// Still the owner: the group may have changed hands meanwhile.
	if (!by || !code || (await friendGroup(env, group).info())?.owner !== by) {
		return back(DISCORD_FAILED);
	}
	const server = await serverAddedTo(bot, code, new URL(DISCORD_RETURN_PATH, url).href);
	if (!server) return back(DISCORD_FAILED);
	await posts.addedTo(group, by, server);
	await listCommands(env);
	return back();
}
