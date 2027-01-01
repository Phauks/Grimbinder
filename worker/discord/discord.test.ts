import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { BOT_PERMISSIONS } from '../../src/lib/core/discord/permissions.ts';
import type { DiscordEvent } from '../../src/lib/core/discord/event.ts';
import type { DiscordMessage } from '../../src/lib/core/discord/posts.ts';
import {
	DISCORD_COMMANDS_PATH,
	DISCORD_RETURN_PATH,
	type GroupChangeResponse,
	type GroupDiscordChannels,
	type GroupDiscordPage,
	type GroupsResponse
} from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import type { ScheduleChange } from '../../src/lib/core/schedule/schedule.ts';
import { openRoom, signedIn, testEnv, type Device } from '../testing/client.ts';
import { listCommands } from './commands.ts';
import { POSTS_PER_DAY } from './group-posts.ts';
import { handleDiscord } from './routes.ts';

/** The Discord bot (plan M179), through the real routes, with a stand-in for Discord itself. */
const HOUR = 60 * 60 * 1000;
type Person = Device & { id: string };

/** Discord as our bot sees it: one server, its channels, and the messages in them. */
class PretendDiscord {
	readonly server = { id: '77', name: 'Friday Night Games' };
	readonly messages = new Map<string, DiscordMessage>();
	readonly events = new Map<string, DiscordEvent & { creator_id: string }>();
	commands: { name: string }[] = [];
	readonly asked: string[] = [];
	private readonly nonces = new Map<string, string>();
	private next = 0;
	/** Answers the next requests with these instead. */
	refusals: (() => Response)[] = [];
	closed = new Set<string>();
	noEvents = false;
	/** Takes the next event, but its answer never arrives. */
	losesAnswer = false;

	readonly answer = async (input: RequestInfo | URL, init?: RequestInit): Promise<Response> => {
		const url = new URL(String(input instanceof Request ? input.url : input));
		if (url.hostname !== 'discord.com') throw new Error(`Nothing should ask ${url.hostname}`);
		const method = init?.method ?? 'GET';
		const path = url.pathname.replace('/api/v10', '');
		this.asked.push(`${method} ${path}`);
		const refusal = this.refusals.shift();
		if (refusal) return refusal();
		if (path === '/oauth2/token') {
			const code = (init?.body as URLSearchParams).get('code');
			return code === 'good'
				? Response.json({ access_token: 'x', guild: this.server })
				: Response.json({ error: 'invalid_grant' }, { status: 400 });
		}
		if (path === '/guilds/77/members/1000') return Response.json({ roles: [] });
		if (path === '/guilds/77/permissions/member/1000') {
			return Response.json({ permissions: String(BOT_PERMISSIONS) });
		}
		if (path === '/guilds/77/channels') {
			return Response.json([
				{ id: '1', name: 'game-night', type: 0 },
				{ id: '2', name: 'general', type: 0 },
				{ id: '3', name: 'The table', type: 2 }
			]);
		}
		if (path === '/applications/1000/commands') {
			this.commands = JSON.parse(init!.body as string) as { name: string }[];
			return Response.json(this.commands);
		}
		const [, list, event] = /^(\/guilds\/77\/scheduled-events)(?:\/(\d+))?$/.exec(path) ?? [];
		if (list) return this.answerEvent(method, event, init?.body as string);
		const [, channel, message] = /^\/channels\/(\d+)\/messages(?:\/(\d+))?$/.exec(path) ?? [];
		if (!channel) return Response.json({ code: 0 }, { status: 404 });
		if (this.closed.has(channel)) return Response.json({ code: 50001 }, { status: 403 });
		const body = init?.body ? (JSON.parse(init.body as string) as DiscordMessage) : undefined;
		if (method === 'POST') {
			const { nonce } = body as unknown as { nonce: string };
			const id = this.nonces.get(nonce) ?? String(++this.next);
			this.nonces.set(nonce, id);
			this.messages.set(id, body!);
			return Response.json({ id });
		}
		if (!this.messages.has(message)) return Response.json({ code: 10008 }, { status: 404 });
		if (method === 'DELETE') {
			this.messages.delete(message);
			return new Response(null, { status: 204 });
		}
		this.messages.set(message, body!);
		return Response.json({ id: message });
	};

	private answerEvent(method: string, id: string | undefined, body: string): Response {
		if (method === 'GET') {
			return Response.json([...this.events].map(([id, event]) => ({ id, ...event })));
		}
		if (this.noEvents) return Response.json({ code: 50013 }, { status: 403 });
		if (id && !this.events.has(id)) return Response.json({ code: 10070 }, { status: 404 });
		if (method === 'DELETE') {
			this.events.delete(id!);
			return new Response(null, { status: 204 });
		}
		const at = id ?? String(++this.next);
		this.events.set(at, { ...(JSON.parse(body) as DiscordEvent), creator_id: '1000' });
		if (this.losesAnswer) {
			this.losesAnswer = false;
			throw new Error('No answer');
		}
		return Response.json({ id: at });
	}

	/** Each message's title and first line. */
	get said(): string[] {
		return [...this.messages.values()].map(
			({ embeds: [{ title, description }] }) => `${title}: ${description.split('\n')[0]}`
		);
	}
}

let discord: PretendDiscord;
beforeEach(() => {
	discord = new PretendDiscord();
	vi.stubGlobal('fetch', discord.answer);
});
afterEach(() => {
	vi.useRealTimers();
	vi.unstubAllGlobals();
});

let people = 0;
const person = (): Promise<Person> => {
	const name = `disc-${++people}`;
	return signedIn(`${name}@example.com`, name);
};
const post = (who: Device, action: string, body: object) =>
	who.post(`/api/friends/groups/${action}`, body);
const groupOf = async (who: Device, code: string) =>
	((await (await who.get('/api/friends/groups')).json()) as GroupsResponse).groups.find(
		(group) => group.code === code
	);
const postsOf = (code: string) =>
	testEnv.DISCORD_GROUPS.get(testEnv.DISCORD_GROUPS.idFromName(code));
/** What the group's alarm does when it next rings. */
const ring = (code: string) => runDurableObjectAlarm(postsOf(code));

async function newGroup(owner: Device): Promise<string> {
	const made = (await (
		await post(owner, 'create', { name: 'Thursday Game Night' })
	).json()) as GroupChangeResponse;
	if (!made.ok) throw new Error(made.reason);
	return made.code;
}

/** Goes to Discord's page: the word it takes there, and the cookie left behind. */
async function leaveForDiscord(owner: Device, code: string) {
	const answer = await post(owner, 'discord/connect', { code });
	const page = new URL(((await answer.json()) as GroupDiscordPage).url);
	return { page, cookie: answer.headers.get('Set-Cookie')!.split(';')[0] };
}

const comeBack = (who: Device, query: Record<string, string>, cookie?: string) =>
	who.fetch(`${DISCORD_RETURN_PATH}?${new URLSearchParams(query).toString()}`, {
		headers: cookie ? { Cookie: cookie } : {},
		redirect: 'manual'
	});

/** A group whose games are posted in #game-night. */
async function connected() {
	const owner = await person();
	const code = await newGroup(owner);
	const { page, cookie } = await leaveForDiscord(owner, code);
	await comeBack(owner, { code: 'good', state: page.searchParams.get('state')! }, cookie);
	expect((await post(owner, 'discord/set', { code, channel: '1' })).status).toBe(200);
	await ring(code);
	return { owner, code };
}

async function member(owner: Device, code: string): Promise<Person> {
	const who = await person();
	await post(who, 'join', { code });
	await post(owner, 'approve', { code, id: who.id });
	return who;
}

async function showRoom(who: Device, group: string, title = 'Dry County') {
	const room = await openRoom(who);
	const answer = await post(who, 'room', { room: room.code, group, show: true, title });
	expect(answer.status).toBe(200);
	return room;
}

const draft = (group: string, change: object = {}) => ({
	name: 'Boxing Day social',
	games: ['botc'],
	host: 'me',
	about: '',
	tags: [],
	at: Date.now() + 48 * HOUR,
	repeats: 'never',
	seats: 5,
	location: 'online',
	place: '',
	visibility: [group],
	...change
});
async function schedule(who: Device, group: string, change: object = {}): Promise<string> {
	const answer = await who.post('/api/scheduled', { draft: draft(group, change) });
	const made = (await answer.json()) as ScheduleChange;
	if (!made.ok) throw new Error(made.reason);
	return made.id;
}

describe('connecting a group to Discord', () => {
	it('adds the bot on Discord’s page, then posts nothing until a channel is chosen', async () => {
		const owner = await person();
		const code = await newGroup(owner);
		expect((await groupOf(owner, code))?.discord).toBeNull();

		const { page, cookie } = await leaveForDiscord(owner, code);
		expect(page.origin + page.pathname).toBe('https://discord.com/oauth2/authorize');
		expect(page.searchParams.get('permissions')).toBe(String(BOT_PERMISSIONS));
		// The group's code isn't in any address.
		expect(page.href).not.toContain(code);

		const state = page.searchParams.get('state')!;
		const back = await comeBack(owner, { code: 'good', state, guild_id: '999' }, cookie);
		expect(back.status).toBe(303);
		expect(back.headers.get('Location')).toBe(`/groups/${code}#discord`);
		expect((await groupOf(owner, code))?.discord).toMatchObject({
			server: 'Friday Night Games',
			channel: null,
			open: true,
			scheduled: true,
			events: false,
			settings: { mayChoose: true }
		});
		await schedule(owner, code);
		await ring(code);
		expect(discord.messages.size).toBe(0);

		const { channels } = (await (
			await post(owner, 'discord/channels', { code })
		).json()) as GroupDiscordChannels;
		expect(channels.map(({ name }) => name)).toEqual(['game-night', 'general']);
		await post(owner, 'discord/set', { code, channel: '1' });
		await ring(code);
		expect(discord.said).toEqual([expect.stringMatching(/^Boxing Day social: \*\*Scheduled for/)]);
	});

	it('connects nothing without the cookie, a second time, or once the group changed hands', async () => {
		const owner = await person();
		const code = await newGroup(owner);
		const stranger = await person();
		const { page, cookie } = await leaveForDiscord(owner, code);
		const state = page.searchParams.get('state')!;

		const sent = await comeBack(stranger, { code: 'good', state });
		expect(sent.headers.get('Location')).toBe('/groups#discord-failed');
		const guessed = await comeBack(owner, { code: 'good', state: 'other' }, cookie);
		expect(guessed.headers.get('Location')).toBe(`/groups/${code}#discord-failed`);
		expect((await groupOf(owner, code))?.discord).toBeNull();

		const other = await member(owner, code);
		await post(owner, 'owner', { code, id: other.id });
		await comeBack(owner, { code: 'good', state }, cookie);
		expect((await groupOf(other, code))?.discord).toBeNull();

		const again = await leaveForDiscord(other, code);
		const word = again.page.searchParams.get('state')!;
		await comeBack(other, { code: 'bad', state: word }, again.cookie);
		await comeBack(other, { code: 'good', state: word }, again.cookie);
		expect((await groupOf(other, code))?.discord).toBeNull();
	});

	it('is only its owner’s to change, and a new owner connects again to see the channels', async () => {
		const { owner, code } = await connected();
		const ann = await member(owner, code);
		for (const action of ['connect', 'channels', 'set', 'disconnect']) {
			expect((await post(ann, `discord/${action}`, { code })).status).toBe(404);
		}
		expect((await groupOf(ann, code))?.discord).toEqual({
			server: 'Friday Night Games',
			channel: 'game-night',
			open: true,
			scheduled: true,
			events: false
		});
		await post(owner, 'owner', { code, id: ann.id });
		expect((await groupOf(ann, code))?.discord?.settings?.mayChoose).toBe(false);
		expect((await post(ann, 'discord/channels', { code })).status).toBe(403);
		expect((await post(ann, 'discord/set', { code, channel: '2' })).status).toBe(403);
		expect((await post(ann, 'discord/set', { code, open: false })).status).toBe(200);
	});

	it('refuses a channel the bot can’t post in', async () => {
		const { owner, code } = await connected();
		expect((await post(owner, 'discord/set', { code, channel: '3' })).status).toBe(409);
		expect((await groupOf(owner, code))?.discord?.channel).toBe('game-night');
	});

	it('leaves nothing behind once disconnected, or once the group is deleted', async () => {
		for (const [action, path] of [
			['discord/disconnect', 'disconnect'],
			['delete', 'delete']
		]) {
			const { owner, code } = await connected();
			await schedule(owner, code);
			await ring(code);
			expect(discord.messages.size, path).toBe(1);
			await post(owner, action, { code });
			await ring(code);
			expect(discord.messages.size, path).toBe(0);
			const kept = await runInDurableObject(postsOf(code), async (_, state) => ({
				all: (await state.storage.list()).size,
				rows: state.storage.sql.exec('SELECT * FROM post').toArray().length
			}));
			expect(kept, path).toEqual({ all: 0, rows: 0 });
		}
	});
});

describe('the posts of open games', () => {
	it('say a game is open, then that it is over once its room closes', async () => {
		const { owner, code } = await connected();
		const { host, code: room } = await showRoom(owner, code);
		await ring(code);
		expect(discord.said).toEqual(['Dry County: **Open now**']);
		expect(JSON.stringify([...discord.messages.values()])).toContain(`/join/${room}#pick`);

		host.send({ type: 'close' });
		await host.until(() => host.closed);
		await vi.waitFor(async () => {
			await ring(code);
			expect(discord.said).toEqual(['Dry County: **Over**']);
		});
		// The whole code: its digits can also turn up inside a time.
		expect(JSON.stringify([...discord.messages.values()])).not.toMatch(new RegExp(`\\b${room}\\b`));
	});

	it('carry the group’s new name once it is renamed', async () => {
		const { owner, code } = await connected();
		await showRoom(owner, code);
		await ring(code);
		expect((await post(owner, 'rename', { code, name: 'Lantern Street' })).status).toBe(200);
		await ring(code);
		expect(JSON.stringify([...discord.messages.values()])).toContain('Lantern Street');
	});

	it('are deleted when the game stops showing in the group, or its host leaves the group', async () => {
		const { owner, code } = await connected();
		const ann = await member(owner, code);
		const mine = await showRoom(owner, code, 'Mine');
		await showRoom(ann, code, 'Hers');
		await ring(code);
		expect(discord.said).toHaveLength(2);
		await post(owner, 'room', { room: mine.code, group: code, show: false });
		await ring(code);
		expect(discord.said).toEqual(['Hers: **Open now**']);
		await post(ann, 'leave', { code });
		await ring(code);
		expect(discord.said).toEqual([]);
	});

	it('leave out a room opened before the channel was chosen, whose host didn’t know', async () => {
		const owner = await person();
		const code = await newGroup(owner);
		await showRoom(owner, code);
		await new Promise((resolve) => setTimeout(resolve, 5));
		const { page, cookie } = await leaveForDiscord(owner, code);
		await comeBack(owner, { code: 'good', state: page.searchParams.get('state')! }, cookie);
		await post(owner, 'discord/set', { code, channel: '1' });
		await ring(code);
		expect(discord.messages.size).toBe(0);
	});
});

describe('the posts of scheduled games', () => {
	it('keep up with who is going and when, in the same message', async () => {
		const { owner, code } = await connected();
		const ann = await member(owner, code);
		const id = await schedule(owner, code, { location: 'person', place: '12 Secret Street' });
		await ring(code);
		await ann.post(`/api/scheduled/${id}/going`, { going: true });
		await ring(code);
		await owner.post(`/api/scheduled/${id}/edit`, { draft: draft(code, { name: 'New Year' }) });
		await ring(code);
		expect(discord.messages.size).toBe(1);
		const [message] = discord.messages.values();
		expect(message.embeds[0].title).toBe('New Year');
		expect(message.embeds[0].fields[1].value).toBe('2 of 5');
	});

	it('never give a place, or who is going', async () => {
		const { owner, code } = await connected();
		const ann = await member(owner, code);
		const id = await schedule(owner, code, { location: 'person', place: '12 Secret Street' });
		await ann.post(`/api/scheduled/${id}/going`, { going: true });
		await ring(code);
		const said = JSON.stringify([...discord.messages.values()]);
		expect(said).toContain('In person');
		expect(said).not.toContain('Secret');
		expect(said).not.toContain((await ann.session()).user!.username!);
	});

	it('say a game was cancelled, with nobody else going too', async () => {
		const { owner, code } = await connected();
		const id = await schedule(owner, code);
		await ring(code);
		await owner.post(`/api/scheduled/${id}/cancel`);
		await ring(code);
		expect(discord.said).toEqual(['Boxing Day social: **Cancelled**']);
	});

	it('are deleted when the game leaves the group or its poster’s account goes', async () => {
		const { owner, code } = await connected();
		const ann = await member(owner, code);
		const id = await schedule(owner, code);
		await schedule(ann, code, { name: 'Ann’s' });
		await ring(code);
		expect(discord.messages.size).toBe(2);
		await owner.post(`/api/scheduled/${id}/edit`, { draft: draft(code, { visibility: [] }) });
		expect((await ann.delete('/api/account')).ok).toBe(true);
		await ring(code);
		// Deleting an account can take the 2 s the alarm waits, and then it may be at work already.
		await vi.waitFor(() => expect(discord.said).toEqual([]), 5000);
	});

	it('say a weekly game is over, and post its next date', async () => {
		const { owner, code } = await connected();
		await schedule(owner, code, { repeats: 'week' });
		await ring(code);
		vi.useFakeTimers({ now: Date.now() + 60 * HOUR, toFake: ['Date'] });
		await ring(code);
		expect(discord.said).toEqual([
			'Boxing Day social: **Over**',
			expect.stringContaining('**Scheduled for')
		]);
	});
});

describe('scheduled games in the server’s Events', () => {
	const events = async (owner: Device, code: string, on = true) => {
		await post(owner, 'discord/set', { code, events: on });
		await ring(code);
	};
	const listed = () => [...discord.events.values()].map(({ name }) => name);

	it('go there only once the owner turns it on, and leave when it is off', async () => {
		const { owner, code } = await connected();
		await schedule(owner, code, { location: 'person', place: '12 Secret Street' });
		await ring(code);
		expect(listed()).toEqual([]);
		await events(owner, code);
		expect(listed()).toEqual(['Boxing Day social']);
		expect(JSON.stringify([...discord.events.values()])).not.toContain('Secret');
		await events(owner, code, false);
		expect(listed()).toEqual([]);
		expect(discord.messages.size).toBe(1);
	});

	it('change with the game until it begins, and leave when it is cancelled', async () => {
		const { owner, code } = await connected();
		await events(owner, code);
		const id = await schedule(owner, code);
		await ring(code);
		await owner.post(`/api/scheduled/${id}/edit`, { draft: draft(code, { name: 'New Year' }) });
		await ring(code);
		expect(listed()).toEqual(['New Year']);
		await owner.post(`/api/scheduled/${id}/cancel`);
		await ring(code);
		expect(listed()).toEqual([]);
		expect(discord.said).toEqual(['New Year: **Cancelled**']);
	});

	it('are left to Discord once they begin', async () => {
		const { owner, code } = await connected();
		await events(owner, code);
		await schedule(owner, code);
		await ring(code);
		const before = discord.asked.length;
		vi.useFakeTimers({ now: Date.now() + 60 * HOUR, toFake: ['Date'] });
		await ring(code);
		expect(discord.asked.slice(before).filter((ask) => ask.includes('events'))).toEqual([]);
		expect(listed()).toEqual(['Boxing Day social']);
	});

	it('are added once, though Discord’s answer was lost', async () => {
		const { owner, code } = await connected();
		await events(owner, code);
		discord.losesAnswer = true;
		await schedule(owner, code);
		await ring(code);
		await ring(code);
		await ring(code);
		expect(listed()).toEqual(['Boxing Day social']);
	});

	it('are turned off, saying why, where the bot may not add them', async () => {
		const { owner, code } = await connected();
		discord.noEvents = true;
		await schedule(owner, code);
		await events(owner, code);
		expect(await groupOf(owner, code)).toMatchObject({
			discord: { events: false, settings: { eventsRefused: true } }
		});
		expect(discord.messages.size).toBe(1);
		discord.noEvents = false;
		await events(owner, code);
		expect(listed()).toEqual(['Boxing Day social']);
		expect((await groupOf(owner, code))?.discord?.settings?.eventsRefused).toBeUndefined();
	});
});

describe('the /games command', () => {
	/** Discord's side of a command: its signature, and the site with the matching key. */
	async function discordSays(body: object, { forged = false } = {}) {
		const keys = (await crypto.subtle.generateKey('Ed25519', true, [
			'sign',
			'verify'
		])) as CryptoKeyPair;
		const hex = (bytes: ArrayBuffer) =>
			[...new Uint8Array(bytes)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
		const publicKey = hex((await crypto.subtle.exportKey('raw', keys.publicKey)) as ArrayBuffer);
		const text = JSON.stringify(body);
		const at = String(Math.floor(Date.now() / 1000));
		const signature = await crypto.subtle.sign(
			'Ed25519',
			keys.privateKey,
			new TextEncoder().encode(at + (forged ? '{}' : text))
		);
		const url = new URL(`https://example.com${DISCORD_COMMANDS_PATH}`);
		const request = new Request(url, {
			method: 'POST',
			body: text,
			headers: { 'X-Signature-Ed25519': hex(signature), 'X-Signature-Timestamp': at }
		});
		return (await handleDiscord(request, { ...testEnv, DISCORD_PUBLIC_KEY: publicKey }, url))!;
	}
	const typed = async (channel: object, server = '77') => {
		const answer = await discordSays({
			type: 2,
			guild_id: server,
			channel,
			data: { name: 'games' }
		});
		const { data } = (await answer.json()) as {
			data: { flags: number; embeds: { description: string }[] };
		};
		expect(data.flags).toBe(64);
		return data.embeds[0].description;
	};

	it('answers only what Discord signed', async () => {
		expect(await (await discordSays({ type: 1 })).json()).toEqual({ type: 1 });
		expect((await discordSays({ type: 1 }, { forged: true })).status).toBe(401);
		const url = new URL(`https://example.com${DISCORD_COMMANDS_PATH}`);
		const unsigned = new Request(url, { method: 'POST', body: '{"type":1}' });
		const env = { ...testEnv, DISCORD_PUBLIC_KEY: 'ab'.repeat(32) };
		expect((await handleDiscord(unsigned, env, url))?.status).toBe(401);
		// No key, no command.
		expect((await handleDiscord(new Request(url), testEnv, url))?.status).toBe(404);
	});

	it('lists the games where they are posted, and only points there from elsewhere', async () => {
		// A server of its own, so other tests' groups aren't in it.
		Object.assign(discord.server, { id: '88' });
		const answer = discord.answer;
		vi.stubGlobal('fetch', (input: string, init?: RequestInit) =>
			answer(input.replace('/guilds/88/', '/guilds/77/'), init)
		);
		const { owner, code } = await connected();
		await showRoom(owner, code);
		await schedule(owner, code);
		const here = await typed({ id: '1' }, '88');
		expect(here).toMatch(/Open now\*\*\n\[Dry County\][^]*Coming up\*\*\n\[Boxing Day social\]/);
		expect(await typed({ id: '9', parent_id: '1' }, '88')).toBe(here);
		expect(await typed({ id: '2' }, '88')).toBe('Type this in <#1> to see the games.');

		await post(owner, 'discord/set', { code, open: false });
		expect(await typed({ id: '1' }, '88')).not.toContain('Dry County');
		await post(owner, 'discord/disconnect', { code });
		expect(await typed({ id: '1' }, '88')).toContain('No group posts its games');
	});

	it('is told to Discord when a group connects, on a site with the key', async () => {
		await listCommands(testEnv);
		expect(discord.commands).toEqual([]);
		await listCommands({ ...testEnv, DISCORD_PUBLIC_KEY: 'ab'.repeat(32) });
		expect(discord.commands.map(({ name }) => name)).toEqual(['games']);
	});
});

describe('when Discord says no', () => {
	it('tells the owner the channel is closed to the bot, until a post works again', async () => {
		const { owner, code } = await connected();
		discord.closed.add('1');
		await schedule(owner, code);
		await ring(code);
		expect((await groupOf(owner, code))?.discord?.settings?.problem).toBe(true);
		await post(owner, 'discord/set', { code, channel: '2' });
		await ring(code);
		expect(discord.messages.size).toBe(1);
		expect((await groupOf(owner, code))?.discord?.settings?.problem).toBeUndefined();
	});

	it('waits as long as it is told to, then posts the game once', async () => {
		const { owner, code } = await connected();
		await schedule(owner, code);
		discord.refusals = [() => Response.json({ retry_after: 90 }, { status: 429 })];
		await ring(code);
		expect(discord.messages.size).toBe(0);
		const next = await runInDurableObject(postsOf(code), (_, state) => state.storage.getAlarm());
		expect(next! - Date.now()).toBeGreaterThan(80_000);
		await ring(code);
		await ring(code);
		expect(discord.messages.size).toBe(1);
	});

	it('leaves a post someone deleted on the server deleted', async () => {
		const { owner, code } = await connected();
		const id = await schedule(owner, code);
		await ring(code);
		discord.messages.clear();
		await owner.post(`/api/scheduled/${id}/edit`, { draft: draft(code, { name: 'Again' }) });
		await ring(code);
		await owner.post(`/api/scheduled/${id}/host`, { host: false });
		await ring(code);
		expect(discord.messages.size).toBe(0);
	});

	it('posts no more than a day’s worth', async () => {
		const { owner, code } = await connected();
		await runInDurableObject(postsOf(code), (_, state) => {
			for (let n = 1; n < POSTS_PER_DAY; n++) {
				state.storage.sql.exec('INSERT INTO made (at) VALUES (?)', Date.now());
			}
		});
		await schedule(owner, code);
		await schedule(owner, code);
		await ring(code);
		expect(discord.messages.size).toBe(1);
	});
});
