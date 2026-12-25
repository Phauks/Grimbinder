/**
 * One group's posts in its Discord channel (plan M179; Trevor, 2026-12-24, option A: a post for
 * each game, which changes as the game does). Named by the group's code, it holds the server and
 * channel the group's owner chose and the message each game has there.
 *
 * Whatever changes a game only says "look again" (`look`). The alarm then reads the group's games
 * as they are and brings the posts in line: a new game is posted, a changed one edited, one that
 * ended says so and is finished with, and one taken out of the group has its post deleted. So a
 * missed or doubled call does no harm, and a busy moment is one round of edits.
 *
 * Scheduled games can also go in the server's Events list. An event is kept in line the same way,
 * as one more `post` row: its place is the server, and its message is the event.
 */
import { DurableObject } from 'cloudflare:workers';
import { gameEvent, type DiscordEvent } from '../../src/lib/core/discord/event.ts';
import {
	gamePostMessage,
	type DiscordMessage,
	type GamePost
} from '../../src/lib/core/discord/posts.ts';
import { SCHEDULE_OVER_AFTER_MS } from '../../src/lib/core/schedule/schedule.ts';
import type { FriendsEnv } from '../friends/routes.ts';
import {
	askDiscord,
	discordBot,
	type DiscordAnswer,
	type DiscordServer,
	type DiscordSettings
} from './api.ts';
import {
	openGameFate,
	openGames,
	scheduledGameFate,
	scheduledGames,
	type Fate,
	type GameKey
} from './games.ts';
import type { DiscordServerGroups } from './server-groups.ts';

/** What telling a group's posts needs: rooms have it too. */
export interface DiscordEnv extends DiscordSettings {
	DISCORD_GROUPS: DurableObjectNamespace<DiscordGroup>;
	DISCORD_SERVERS: DurableObjectNamespace<DiscordServerGroups>;
}

const MINUTE_MS = 60_000;
const HOUR_MS = 60 * MINUTE_MS;
const DAY_MS = 24 * HOUR_MS;

/** Changes that come together are one look. */
const LOOK_AFTER_MS = 2_000;
/** An open game's room says when it closes; this is for the times that didn't arrive. */
const OPEN_CHECK_MS = 15 * MINUTE_MS;
/** New posts a group may make in a day, so nobody floods a server's channel. */
export const POSTS_PER_DAY = 30;
/** How long someone has to choose a server on Discord's page. */
export const CONNECT_MS = 15 * MINUTE_MS;

/** Where a group's games are posted. */
export interface DiscordLink {
	server: DiscordServer;
	/** None until the owner chooses one: nothing is posted before. */
	channel: { id: string; name: string } | null;
	/** Whether open games, and scheduled ones, are posted. */
	open: boolean;
	scheduled: boolean;
	/** Whether scheduled ones are also in the server's Events, which all its members can see. */
	events: boolean;
	/** Discord said the bot may not add events, which turned them off. */
	eventsRefused?: true;
	/** Discord refused the last post: the channel is gone, or closed to the bot. */
	problem?: true;
	/** Who showed Discord they manage the server, and so may choose among its channels. */
	by: string | null;
	/** When the channel was chosen: a room already open then isn't posted (see `openGames`). */
	since: number;
}

/** Someone on Discord's page now, choosing a server. */
interface Connecting {
	nonce: string;
	by: string;
	until: number;
}

type PostRow = {
	key: GameKey;
	/** The channel it is in; for an event, the server. */
	channel: string;
	/** Null while it is being sent. */
	message: string | null;
	/** The same for each try at sending it, so Discord makes one message of them. */
	nonce: string;
	/** What it was last told of the game, for when the game itself is gone. */
	game: string;
	/** The message as last sent, or empty. */
	sent: string;
	cancelled: number;
};

/** Discord can take no more for now: the rest waits until this many ms have passed. */
class Later extends Error {
	constructor(readonly wait: number) {
		super('Later');
	}
}

const isEvent = ({ key }: Pick<PostRow, 'key'>) => key.startsWith('event:');
const pathOf = (row: PostRow) =>
	isEvent(row) ? `/guilds/${row.channel}/scheduled-events` : `/channels/${row.channel}/messages`;

export class DiscordGroup extends DurableObject<FriendsEnv> {
	private readonly sql = this.ctx.storage.sql;

	constructor(ctx: DurableObjectState, env: FriendsEnv) {
		super(ctx, env);
		this.createTables();
	}

	private createTables(): void {
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS post (
				key TEXT PRIMARY KEY,
				channel TEXT NOT NULL,
				message TEXT,
				nonce TEXT NOT NULL,
				game TEXT NOT NULL,
				sent TEXT NOT NULL DEFAULT '',
				cancelled INTEGER NOT NULL DEFAULT 0
			);
			CREATE TABLE IF NOT EXISTS made (at INTEGER NOT NULL);
		`);
	}

	async link(): Promise<DiscordLink | undefined> {
		return this.ctx.storage.get<DiscordLink>('link');
	}

	/** The owner goes to Discord's page; the word that must come back with them. */
	async begin(by: string, now: number): Promise<string> {
		const nonce = crypto.randomUUID();
		const until = now + CONNECT_MS;
		await this.ctx.storage.put('connecting', { nonce, by, until } satisfies Connecting);
		await this.wake(until);
		return nonce;
	}

	/** Who went to Discord's page with this word, which works once. */
	async cameBack(nonce: string, now: number): Promise<string | undefined> {
		const connecting = await this.ctx.storage.get<Connecting>('connecting');
		if (!connecting || connecting.nonce !== nonce || now > connecting.until) return undefined;
		await this.ctx.storage.delete('connecting');
		return connecting.by;
	}

	/** The bot was added to `server`. The same server again keeps its channel and choices. */
	async addedTo(group: string, by: string, server: DiscordServer): Promise<void> {
		const before = await this.link();
		const same = before?.server.id === server.id ? before : undefined;
		await this.ctx.storage.put('group', group);
		if (before && !same) await this.serverOf(before).remove(group);
		await this.serverOf({ server }).add(group);
		await this.save({
			server,
			channel: same?.channel ?? null,
			open: same?.open ?? true,
			scheduled: same?.scheduled ?? true,
			events: same?.events ?? false,
			by,
			since: same?.since ?? 0
		});
	}

	/** The owner's choices; a channel is one the route found the bot can post in. */
	async choose(
		change: {
			channel?: { id: string; name: string };
			open?: boolean;
			scheduled?: boolean;
			events?: boolean;
		},
		now: number
	): Promise<void> {
		const link = await this.link();
		if (!link) return;
		const { channel, open = link.open, scheduled = link.scheduled, events = link.events } = change;
		const next: DiscordLink = { ...link, open, scheduled, events };
		if (events) delete next.eventsRefused;
		if (channel) {
			Object.assign(next, { channel, since: now });
			delete next.problem;
		}
		await this.save(next);
	}

	/** No longer connected: the posts of games still on are deleted, and then all of this. */
	async disconnect(): Promise<void> {
		const link = await this.link();
		const group = await this.ctx.storage.get<string>('group');
		if (link && group) await this.serverOf(link).remove(group);
		await this.ctx.storage.delete(['link', 'connecting']);
		await this.wake(Date.now() + LOOK_AFTER_MS);
	}

	/** An account left the group or was deleted: it no longer chooses among the server's channels. */
	async forget(by: string): Promise<void> {
		const link = await this.link();
		if (link?.by === by) await this.ctx.storage.put('link', { ...link, by: null });
	}

	/** A game of the group's changed; `cancelled` is the id of one that was called off. */
	async look(cancelled?: string): Promise<void> {
		if (!(await this.link())?.channel) return;
		if (cancelled)
			this.sql.exec(
				'UPDATE post SET cancelled = 1 WHERE key IN (?, ?)',
				`game:${cancelled}`,
				`event:${cancelled}`
			);
		await this.wake(Date.now() + LOOK_AFTER_MS);
	}

	private async save(link: DiscordLink): Promise<void> {
		await this.ctx.storage.put('link', link);
		await this.wake(Date.now() + LOOK_AFTER_MS);
	}

	/** Sets the alarm, unless it rings sooner already. */
	private async wake(at: number): Promise<void> {
		const set = await this.ctx.storage.getAlarm();
		if (set === null || set > at) await this.ctx.storage.setAlarm(at);
	}

	private serverOf(link: Pick<DiscordLink, 'server'>): DurableObjectStub<DiscordServerGroups> {
		return this.env.DISCORD_SERVERS.get(this.env.DISCORD_SERVERS.idFromName(link.server.id));
	}

	private posts(): PostRow[] {
		return this.sql.exec<PostRow>('SELECT * FROM post').toArray();
	}

	private drop(key: GameKey): void {
		this.sql.exec('DELETE FROM post WHERE key = ?', key);
	}

	override async alarm(): Promise<void> {
		const now = Date.now();
		const connecting = await this.ctx.storage.get<Connecting>('connecting');
		if (connecting && now >= connecting.until) await this.ctx.storage.delete('connecting');
		const group = await this.ctx.storage.get<string>('group');
		if (group) {
			try {
				await this.bringInLine(group, now);
				await this.ctx.storage.delete('tries');
			} catch (later) {
				if (!(later instanceof Later)) throw later;
				await this.wake(now + later.wait);
				return;
			}
		}
		await this.settle(now);
	}

	/** When to look again by itself; with nothing connected and nothing left to do, it is emptied. */
	private async settle(now: number): Promise<void> {
		const connecting = await this.ctx.storage.get<Connecting>('connecting');
		if (connecting) await this.wake(connecting.until);
		const posts = this.posts();
		if (!(await this.link()) && !connecting && !posts.length) {
			await this.ctx.storage.deleteAll();
			this.createTables();
			return;
		}
		for (const { game } of posts) {
			const { kind, at } = JSON.parse(game) as GamePost;
			await this.wake(kind === 'open' ? now + OPEN_CHECK_MS : at + SCHEDULE_OVER_AFTER_MS);
		}
	}

	private async bringInLine(group: string, now: number): Promise<void> {
		for (const row of this.posts()) await this.keep(group, row, now);
		const link = await this.link();
		if (!link?.channel) return;
		const coming = link.scheduled || link.events ? await scheduledGames(this.env, group, now) : [];
		const wanted: { key: GameKey; post: GamePost; channel: string }[] = [
			...(link.open ? await openGames(this.env, group, link.since, now) : []),
			...(link.scheduled ? coming : [])
		].map((game) => ({ ...game, channel: link.channel!.id }));
		for (const { id, post } of link.events ? coming : []) {
			// Discord takes only events that are still ahead.
			if (post.at > now) wanted.push({ key: `event:${id}`, post, channel: link.server.id });
		}
		const posted = new Set(this.posts().map(({ key }) => key));
		for (const { key, post, channel } of wanted) {
			if (posted.has(key)) continue;
			if (!(await this.mayPost(now))) return;
			const row: PostRow = {
				key,
				channel,
				message: null,
				nonce: crypto.randomUUID().replaceAll('-', '').slice(0, 25),
				game: JSON.stringify(post),
				sent: '',
				cancelled: 0
			};
			this.sql.exec(
				'INSERT INTO post (key, channel, nonce, game) VALUES (?, ?, ?, ?)',
				row.key,
				row.channel,
				row.nonce,
				row.game
			);
			this.sql.exec('INSERT INTO made (at) VALUES (?)', now);
			if (!(await this.write(row, post))) return;
		}
	}

	/** Whether today's posts aren't used up; if they are, it looks again when one is free. */
	private async mayPost(now: number): Promise<boolean> {
		this.sql.exec('DELETE FROM made WHERE at <= ?', now - DAY_MS);
		const made = this.sql.exec<{ at: number }>('SELECT at FROM made ORDER BY at').toArray();
		if (made.length < POSTS_PER_DAY) return true;
		await this.wake(made[0].at + DAY_MS);
		return false;
	}

	/** Brings one game's post in line with the game. */
	private async keep(group: string, row: PostRow, now: number): Promise<void> {
		const fate = await this.fateOf(group, row, now);
		if (fate === 'delete') return this.takeDown(row);
		this.sql.exec('UPDATE post SET game = ? WHERE key = ?', JSON.stringify(fate.post), row.key);
		if (isEvent(row)) {
			// Once it begins, Discord ends it by its times and takes no change to them.
			if (fate.post.at > now) await this.write(await this.found(row, fate.post), fate.post);
		}
		// One that ended before it was ever posted isn't posted now.
		else if (row.message || !fate.done) await this.write(row, fate.post);
		if (fate.done) this.drop(row.key);
	}

	private async fateOf(group: string, row: PostRow, now: number): Promise<Fate> {
		const link = await this.link();
		const last = JSON.parse(row.game) as GamePost;
		const id = row.key.slice(row.key.indexOf(':') + 1);
		if (isEvent(row)) {
			if (!link?.events || link.server.id !== row.channel || last.kind === 'open') return 'delete';
			const fate = await scheduledGameFate(this.env, group, id, last, row.cancelled === 1, now);
			// A cancelled game leaves the list: the post is what says so.
			return fate !== 'delete' && fate.post.kind === 'scheduled' && fate.post.state === 'cancelled'
				? 'delete'
				: fate;
		}
		if (link?.channel?.id !== row.channel) return 'delete';
		if (!(last.kind === 'open' ? link.open : link.scheduled)) return 'delete';
		return last.kind === 'open'
			? openGameFate(this.env, group, id, last, now)
			: scheduledGameFate(this.env, group, id, last, row.cancelled === 1, now);
	}

	/**
	 * An event whose sending never got an answer may be on the server already, and Discord makes a
	 * second one if it is sent again (only messages have a nonce). So it is looked for first, by the
	 * page only that game has.
	 */
	private async found(row: PostRow, post: GamePost): Promise<PostRow> {
		const bot = discordBot(this.env);
		if (row.message || row.sent || !bot) return row;
		const answer = await askDiscord<
			{ id: string; creator_id?: string; entity_metadata?: { location?: string } | null }[]
		>(bot, 'GET', pathOf(row));
		await this.waitIfAsked(answer);
		const same = answer.ok
			? answer.value.find(
					(event) => event.creator_id === bot.id && event.entity_metadata?.location === post.link
				)
			: undefined;
		return same ? { ...row, message: same.id } : row;
	}

	/** Sends a post or event, or its change; false when Discord won't let the bot. */
	private async write(row: PostRow, post: GamePost): Promise<boolean> {
		const bot = discordBot(this.env);
		const message: DiscordMessage | DiscordEvent =
			isEvent(row) && post.kind === 'scheduled' ? gameEvent(post) : gamePostMessage(post);
		const sent = JSON.stringify(message);
		if (!bot || sent === row.sent) return true;
		const path = pathOf(row);
		const answer = row.message
			? await askDiscord<{ id: string }>(bot, 'PATCH', `${path}/${row.message}`, message)
			: await askDiscord<{ id: string }>(bot, 'POST', path, {
					...message,
					...(isEvent(row) ? {} : { nonce: row.nonce, enforce_nonce: true })
				});
		await this.waitIfAsked(answer);
		const refused = !answer.ok && answer.why === 'refused';
		if (isEvent(row)) {
			if (refused) await this.eventsRefused(row.channel);
		} else await this.noteProblem(row.channel, refused);
		if (refused && !row.message) this.drop(row.key);
		else {
			// Deleted by someone on the server, or unreadable to Discord: left alone, not sent again.
			this.sql.exec(
				'UPDATE post SET message = ?, sent = ? WHERE key = ?',
				answer.ok ? answer.value.id : row.message,
				sent,
				row.key
			);
		}
		return !refused;
	}

	private async takeDown(row: PostRow): Promise<void> {
		const bot = discordBot(this.env);
		if (bot && row.message) {
			await this.waitIfAsked(await askDiscord(bot, 'DELETE', `${pathOf(row)}/${row.message}`));
		}
		this.drop(row.key);
	}

	/** Stops the round when Discord can't take more now: it goes on from here later. */
	private async waitIfAsked(answer: DiscordAnswer<unknown>): Promise<void> {
		if (answer.ok) return;
		if (answer.why === 'limited') throw new Later(answer.wait);
		if (answer.why === 'bad') console.error('discord: a post it could not read');
		if (answer.why === 'keys') console.error('discord: the bot token is refused');
		if (answer.why !== 'keys' && answer.why !== 'down') return;
		const tries = ((await this.ctx.storage.get<number>('tries')) ?? 0) + 1;
		await this.ctx.storage.put('tries', tries);
		throw new Later(Math.min(HOUR_MS, MINUTE_MS * 2 ** tries));
	}

	/** The bot may not add events on this server: they are turned off, and the owner is told why. */
	private async eventsRefused(server: string): Promise<void> {
		const link = await this.link();
		if (link?.server.id !== server) return;
		await this.ctx.storage.put('link', { ...link, events: false, eventsRefused: true });
	}

	/** Whether the owner is told the bot can't post in the channel chosen now. */
	private async noteProblem(channel: string, refused: boolean): Promise<void> {
		const link = await this.link();
		if (link?.channel?.id !== channel || !!link.problem === refused) return;
		const next: DiscordLink = { ...link, problem: true };
		if (!refused) delete next.problem;
		await this.ctx.storage.put('link', next);
	}
}

/** A game showing in these groups changed. Never holds up, or fails, what changed it. */
export async function tellDiscord(
	env: DiscordEnv,
	groups: readonly string[],
	cancelled?: string
): Promise<void> {
	if (!discordBot(env)) return;
	try {
		await Promise.all(
			groups.map((code) =>
				env.DISCORD_GROUPS.get(env.DISCORD_GROUPS.idFromName(code)).look(cancelled)
			)
		);
	} catch (error) {
		console.error('discord:', error);
	}
}
