import { DurableObject } from 'cloudflare:workers';
import {
	DAY_MS,
	INVITE_TTL_MS,
	INVITES_PER_DAY,
	MAX_INVITES,
	MAX_RECENT,
	PRESENCE_TTL_MS,
	REQUEST_TTL_MS,
	type RequestRefusal
} from '../../src/lib/features/friends/friends-protocol.ts';
import {
	MAX_INBOX,
	MAX_PUBLISHED,
	type FriendScript,
	type PublishedScript
} from '../../src/lib/features/friends/friend-scripts-protocol.ts';
import { GROUPS_PER_DAY, MAX_GROUPS } from '../../src/lib/features/groups/groups-protocol.ts';
import {
	addPushDevice,
	dropPushDevices,
	type PushDevice
} from '../../src/lib/core/sync/invite-push.ts';
import type { PushAddress } from '../../src/lib/core/sync/web-push.ts';
import type { PushKind } from '../../src/lib/features/friends/friends-protocol.ts';

/** Each kind of notification's own devices: turning one on never turns the other on. */
const PUSH_TABLES: Record<PushKind, string> = {
	invites: 'push_device',
	groups: 'group_push_device',
	messages: 'message_push_device',
	scheduled: 'schedule_push_device'
};
import {
	planReceive,
	planSend,
	type BookCounts,
	type GamePlayer,
	type Relation
} from '../../src/lib/features/friends/friend-rules.ts';

/** One other account in a list, by id, with when that link began. */
export interface BookEntry {
	id: string;
	at: number;
}

/** Everything one account's book holds. */
export interface BookContents {
	friends: BookEntry[];
	incoming: BookEntry[];
	outgoing: BookEntry[];
	blocked: BookEntry[];
	findable: boolean;
}

/** Someone this account finished a game with (plan F3). */
export interface RecentEntry extends BookEntry {
	name?: string;
	games: number;
}

/** A friend's invite to their live room (plan F4), by the sender's id. */
export interface InviteEntry {
	id: number;
	sender: string;
	code: string;
	title: string;
	at: number;
}

/** A script a friend sent, by the sender's id. */
export interface InboxEntry extends FriendScript {
	id: number;
	sender: string;
	at: number;
}

/** The asker's side of a request: what the route must then ask the other account to do. */
export type SendResult =
	{ ok: false; reason: RequestRefusal } | { ok: true; next: 'receive' | 'befriend' };

/**
 * One account's friends (plan F1), named by the account's id: friendships, requests both
 * ways, blocks and its friend settings. Kept apart from `AccountUser` so friends never
 * touches the account's own storage. Each link is a row on both accounts' books; the route
 * (worker/friends/routes.ts) writes the asker's side first, then the other's, and every
 * method is safe to run twice.
 */
export class FriendBook extends DurableObject {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS friend (id TEXT PRIMARY KEY, since INTEGER NOT NULL);
			-- direction 'in': the other asked this account; 'out': this account asked.
			CREATE TABLE IF NOT EXISTS request (
				id TEXT PRIMARY KEY,
				direction TEXT NOT NULL,
				created_at INTEGER NOT NULL
			);
			CREATE TABLE IF NOT EXISTS block (id TEXT PRIMARY KEY, created_at INTEGER NOT NULL);
			-- Requests this account declined, so asking again doesn't bring them back; kept as long
			-- as a request is.
			CREATE TABLE IF NOT EXISTS declined (id TEXT PRIMARY KEY, at INTEGER NOT NULL);
			-- Accounts that blocked this one, only so that deleting it clears their blocks.
			CREATE TABLE IF NOT EXISTS blocked_by (id TEXT PRIMARY KEY);
			-- When each request was sent, for the day's limit; cancelling one doesn't give it back.
			CREATE TABLE IF NOT EXISTS sent (at INTEGER NOT NULL);
			CREATE TABLE IF NOT EXISTS settings (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				findable INTEGER NOT NULL
			);
			-- Scripts friends sent (plan F9), and scripts on this account's profile (F10).
			CREATE TABLE IF NOT EXISTS inbox (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				sender TEXT NOT NULL,
				name TEXT NOT NULL,
				hash TEXT NOT NULL,
				sent_at INTEGER NOT NULL
			);
			CREATE TABLE IF NOT EXISTS published (
				hash TEXT PRIMARY KEY,
				name TEXT NOT NULL,
				published_at INTEGER NOT NULL
			);
			-- People this account finished a game with (plan F3): their name in the last one,
			-- that game's id (so it counts once) and how many games they played together.
			CREATE TABLE IF NOT EXISTS recent (
				id TEXT PRIMARY KEY,
				name TEXT,
				game TEXT NOT NULL,
				games INTEGER NOT NULL,
				last_at INTEGER NOT NULL
			);
			-- Friends' invites to their live rooms (plan F4): one per sender and room.
			CREATE TABLE IF NOT EXISTS invite (
				id INTEGER PRIMARY KEY AUTOINCREMENT,
				sender TEXT NOT NULL,
				code TEXT NOT NULL,
				title TEXT NOT NULL,
				sent_at INTEGER NOT NULL,
				UNIQUE (sender, code)
			);
			-- When each invite this account sent went, for the day's limit.
			CREATE TABLE IF NOT EXISTS invited (at INTEGER NOT NULL);
			-- Live rooms this account is connected to (plan F5), and whether friends see it.
			CREATE TABLE IF NOT EXISTS playing (code TEXT PRIMARY KEY, at INTEGER NOT NULL);
			CREATE TABLE IF NOT EXISTS presence (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				shown INTEGER NOT NULL
			);
			-- Groups this account is in (plan F6), by join code, and when it started each of its own.
			CREATE TABLE IF NOT EXISTS grouped (code TEXT PRIMARY KEY, joined_at INTEGER NOT NULL);
			CREATE TABLE IF NOT EXISTS group_started (at INTEGER NOT NULL);
			-- Chats this account is in (worker/messages/), by id. Not listed: a group's chat, found
			-- through the group, or one it left; kept so deleting the account reaches its messages.
			CREATE TABLE IF NOT EXISTS chat (
				id TEXT PRIMARY KEY,
				listed INTEGER NOT NULL,
				at INTEGER NOT NULL
			);
			-- Groups this account asked to join, until their owner answers (plan M119).
			CREATE TABLE IF NOT EXISTS group_asked (code TEXT PRIMARY KEY, asked_at INTEGER NOT NULL);
			-- Games this account finished in a live room (plan F11), and the last one's id, so a
			-- game counts once.
			CREATE TABLE IF NOT EXISTS stats (
				id INTEGER PRIMARY KEY CHECK (id = 1),
				games INTEGER NOT NULL,
				last_game TEXT NOT NULL
			);
			-- Devices this account gets game invite notifications on (plan F8), by push address,
			-- and when an invite was last pushed to each.
			CREATE TABLE IF NOT EXISTS push_device (
				endpoint TEXT PRIMARY KEY,
				p256dh TEXT NOT NULL,
				auth TEXT NOT NULL,
				added_at INTEGER NOT NULL,
				pushed_at INTEGER
			);
			-- Devices this account gets its groups' new games on (plan M119), apart from invites.
			CREATE TABLE IF NOT EXISTS group_push_device (
				endpoint TEXT PRIMARY KEY,
				p256dh TEXT NOT NULL,
				auth TEXT NOT NULL,
				added_at INTEGER NOT NULL,
				pushed_at INTEGER
			);
			-- Devices this account gets new messages on, for the chats it turned that on for.
			CREATE TABLE IF NOT EXISTS message_push_device (
				endpoint TEXT PRIMARY KEY,
				p256dh TEXT NOT NULL,
				auth TEXT NOT NULL,
				added_at INTEGER NOT NULL,
				pushed_at INTEGER
			);
			-- Devices this account gets news of its scheduled games on (plan M171).
			CREATE TABLE IF NOT EXISTS schedule_push_device (
				endpoint TEXT PRIMARY KEY,
				p256dh TEXT NOT NULL,
				auth TEXT NOT NULL,
				added_at INTEGER NOT NULL,
				pushed_at INTEGER
			);
		`);
	}

	private entries(query: string, ...args: SqlStorageValue[]): BookEntry[] {
		return this.sql
			.exec<{ id: string; at: number }>(query, ...args)
			.toArray()
			.map(({ id, at }) => ({ id, at }));
	}

	/** Drops requests nobody answered in time. */
	private expire(now: number): void {
		this.sql.exec('DELETE FROM request WHERE created_at < ?', now - REQUEST_TTL_MS);
		this.sql.exec('DELETE FROM declined WHERE at < ?', now - REQUEST_TTL_MS);
		this.sql.exec('DELETE FROM sent WHERE at < ?', now - DAY_MS);
	}

	private relation(id: string): Relation {
		const has = (query: string, ...args: SqlStorageValue[]) =>
			this.sql.exec(query, ...args).toArray().length > 0;
		return {
			friend: has('SELECT 1 FROM friend WHERE id = ?', id),
			incoming: has("SELECT 1 FROM request WHERE id = ? AND direction = 'in'", id),
			outgoing: has("SELECT 1 FROM request WHERE id = ? AND direction = 'out'", id),
			blocked: has('SELECT 1 FROM block WHERE id = ?', id),
			declined: has('SELECT 1 FROM declined WHERE id = ?', id)
		};
	}

	private counts(): BookCounts {
		const count = (query: string) => this.sql.exec<{ n: number }>(query).one().n;
		return {
			friends: count('SELECT COUNT(*) AS n FROM friend'),
			pending: count('SELECT COUNT(*) AS n FROM request'),
			sentToday: count('SELECT COUNT(*) AS n FROM sent')
		};
	}

	private addFriend(id: string, now: number): void {
		this.sql.exec('DELETE FROM request WHERE id = ?', id);
		this.sql.exec('DELETE FROM declined WHERE id = ?', id);
		this.sql.exec('INSERT OR IGNORE INTO friend (id, since) VALUES (?, ?)', id, now);
	}

	/** Findable by username unless turned off (Trevor, 2026-10-29: on by default). */
	async isFindable(): Promise<boolean> {
		const row = this.sql
			.exec<{ findable: number }>('SELECT findable FROM settings WHERE id = 1')
			.toArray()[0];
		return row ? row.findable === 1 : true;
	}

	/** Whether `id` may ask this account something by username: a friend, or anyone it lets find it. */
	async mayBeAskedBy(id: string): Promise<boolean> {
		const { friend, blocked } = this.relation(id);
		return !blocked && (friend || (await this.isFindable()));
	}

	async setFindable(findable: boolean): Promise<void> {
		this.sql.exec('INSERT OR REPLACE INTO settings (id, findable) VALUES (1, ?)', findable ? 1 : 0);
	}

	async contents(now: number): Promise<BookContents> {
		this.expire(now);
		return {
			friends: this.entries('SELECT id, since AS at FROM friend ORDER BY since DESC'),
			incoming: this.entries(
				"SELECT id, created_at AS at FROM request WHERE direction = 'in' ORDER BY created_at DESC"
			),
			outgoing: this.entries(
				"SELECT id, created_at AS at FROM request WHERE direction = 'out' ORDER BY created_at DESC"
			),
			blocked: this.entries('SELECT id, created_at AS at FROM block ORDER BY created_at DESC'),
			findable: await this.isFindable()
		};
	}

	/** This account asks `id`. */
	async send(id: string, now: number): Promise<SendResult> {
		this.expire(now);
		const plan = planSend(this.relation(id), this.counts());
		if (plan.kind === 'refuse') return { ok: false, reason: plan.reason };
		// Asking someone takes back an earlier decline of theirs.
		this.sql.exec('DELETE FROM declined WHERE id = ?', id);
		if (plan.kind === 'accept') {
			this.addFriend(id, now);
			return { ok: true, next: 'befriend' };
		}
		if (plan.counts) {
			this.sql.exec('INSERT INTO sent (at) VALUES (?)', now);
			this.sql.exec(
				"INSERT OR REPLACE INTO request (id, direction, created_at) VALUES (?, 'out', ?)",
				id,
				now
			);
		}
		return { ok: true, next: 'receive' };
	}

	/** `id` asked this account. True when both had asked, so they are now friends. */
	async receive(id: string, now: number): Promise<boolean> {
		this.expire(now);
		const plan = planReceive(this.relation(id), this.counts());
		if (plan === 'friends') {
			this.addFriend(id, now);
			return true;
		}
		if (plan === 'store') {
			this.sql.exec(
				"INSERT OR IGNORE INTO request (id, direction, created_at) VALUES (?, 'in', ?)",
				id,
				now
			);
		}
		return false;
	}

	/** `id` and this account are friends: the other side of an accept. False if blocked since. */
	async befriend(id: string, now: number): Promise<boolean> {
		if (this.relation(id).blocked) return false;
		this.addFriend(id, now);
		return true;
	}

	/** Accepts `id`'s request. False when there was none. */
	async accept(id: string, now: number): Promise<boolean> {
		if (!this.relation(id).incoming) return false;
		this.addFriend(id, now);
		return true;
	}

	/**
	 * Declines `id`'s request. The asker isn't told: theirs waits until it expires, and asking
	 * again meanwhile changes nothing here.
	 */
	async decline(id: string, now: number): Promise<void> {
		if (!this.relation(id).incoming) return;
		this.sql.exec('INSERT OR REPLACE INTO declined (id, at) VALUES (?, ?)', id, now);
		this.sql.exec("DELETE FROM request WHERE id = ? AND direction = 'in'", id);
	}

	/** Whose requests this account declined, while that is kept, for "Download my data". */
	async declined(now: number): Promise<BookEntry[]> {
		this.expire(now);
		return this.entries('SELECT id, at FROM declined ORDER BY at DESC');
	}

	/** Withdraws this account's request to `id`. */
	async cancel(id: string): Promise<boolean> {
		const had = this.relation(id).outgoing;
		this.sql.exec("DELETE FROM request WHERE id = ? AND direction = 'out'", id);
		return had;
	}

	/** Ends a friendship from this side. */
	async unfriend(id: string): Promise<boolean> {
		const had = this.relation(id).friend;
		this.sql.exec('DELETE FROM friend WHERE id = ?', id);
		return had;
	}

	/**
	 * The other side of a cancel, unfriend or block by `id`: the friendship and `id`'s request
	 * here go. This account's own request to `id` stays, so a block isn't given away.
	 */
	async drop(id: string): Promise<void> {
		this.sql.exec('DELETE FROM friend WHERE id = ?', id);
		this.sql.exec("DELETE FROM request WHERE id = ? AND direction = 'in'", id);
	}

	/** Blocks `id`: any friendship and requests between them end, and its scripts go. */
	async block(id: string, now: number): Promise<void> {
		this.sql.exec('DELETE FROM friend WHERE id = ?', id);
		this.sql.exec('DELETE FROM recent WHERE id = ?', id);
		this.sql.exec('DELETE FROM invite WHERE sender = ?', id);
		this.sql.exec('DELETE FROM inbox WHERE sender = ?', id);
		this.sql.exec('DELETE FROM request WHERE id = ?', id);
		this.sql.exec('INSERT OR IGNORE INTO block (id, created_at) VALUES (?, ?)', id, now);
	}

	async unblock(id: string): Promise<void> {
		this.sql.exec('DELETE FROM block WHERE id = ?', id);
	}

	/**
	 * Everyone this account blocks or is blocked by, for the server to leave out of what it sees
	 * (the forum). Never sent on: nobody learns who blocked them.
	 */
	async apart(): Promise<string[]> {
		return this.sql
			.exec<{ id: string }>('SELECT id FROM block UNION SELECT id FROM blocked_by')
			.toArray()
			.map(({ id }) => id);
	}

	/** `id` blocked this account, or unblocked it: kept for `erase` and `apart`, never shown to anyone. */
	async blockedBy(id: string, on: boolean): Promise<void> {
		if (on) this.sql.exec('INSERT OR IGNORE INTO blocked_by (id) VALUES (?)', id);
		else this.sql.exec('DELETE FROM blocked_by WHERE id = ?', id);
	}

	/** What this account holds about `id`. */
	async relationTo(id: string): Promise<Relation> {
		return this.relation(id);
	}

	/** Whether this account holds anything about `id`, so actions only reach those. */
	async knows(id: string): Promise<boolean> {
		const relation = this.relation(id);
		return relation.friend || relation.incoming || relation.outgoing || relation.blocked;
	}

	/** `id` was deleted: everything about it goes. */
	async forget(id: string): Promise<void> {
		this.sql.exec('DELETE FROM friend WHERE id = ?', id);
		this.sql.exec('DELETE FROM request WHERE id = ?', id);
		this.sql.exec('DELETE FROM block WHERE id = ?', id);
		this.sql.exec('DELETE FROM declined WHERE id = ?', id);
		this.sql.exec('DELETE FROM blocked_by WHERE id = ?', id);
		this.sql.exec('DELETE FROM inbox WHERE sender = ?', id);
		this.sql.exec('DELETE FROM recent WHERE id = ?', id);
		this.sql.exec('DELETE FROM invite WHERE sender = ?', id);
	}

	/** This account connected to the live room `code` (plan F5). */
	async joinedRoom(code: string, now: number): Promise<void> {
		this.sql.exec('INSERT OR REPLACE INTO playing (code, at) VALUES (?, ?)', code, now);
	}

	/** This account's last device left the room `code`. */
	async leftRoom(code: string): Promise<void> {
		this.sql.exec('DELETE FROM playing WHERE code = ?', code);
	}

	/** Shown to friends unless turned off (Trevor approved the plan's switch, 2026-10-28). */
	async showsPresence(): Promise<boolean> {
		const row = this.sql
			.exec<{ shown: number }>('SELECT shown FROM presence WHERE id = 1')
			.toArray()[0];
		return row ? row.shown === 1 : true;
	}

	async setShowsPresence(shown: boolean): Promise<void> {
		this.sql.exec('INSERT OR REPLACE INTO presence (id, shown) VALUES (1, ?)', shown ? 1 : 0);
	}

	/** The rooms this account is in, latest first; none while it hides its presence. */
	async rooms(now: number): Promise<string[]> {
		this.sql.exec('DELETE FROM playing WHERE at < ?', now - PRESENCE_TTL_MS);
		if (!(await this.showsPresence())) return [];
		return this.sql
			.exec<{ code: string }>('SELECT code FROM playing ORDER BY at DESC')
			.toArray()
			.map((row) => row.code);
	}

	/** The rooms it is in whether or not friends may see them, for an admin who suspends it. */
	async allRooms(now: number): Promise<string[]> {
		return this.sql
			.exec<{ code: string }>('SELECT code FROM playing WHERE at >= ?', now - PRESENCE_TTL_MS)
			.toArray()
			.map((row) => row.code);
	}

	/** Counts an invite this account sends against the day's limit; false when it is used up. */
	async spendInvite(now: number): Promise<boolean> {
		this.sql.exec('DELETE FROM invited WHERE at < ?', now - DAY_MS);
		const sent = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM invited').one().n;
		if (sent >= INVITES_PER_DAY) return false;
		this.sql.exec('INSERT INTO invited (at) VALUES (?)', now);
		return true;
	}

	/**
	 * A friend, `from`, invites this account to their room (plan F4). False unless they are
	 * friends. A second invite to the same room replaces the first.
	 */
	async receiveInvite(
		from: string,
		invite: { code: string; title: string },
		now: number
	): Promise<boolean> {
		const relation = this.relation(from);
		if (!relation.friend || relation.blocked) return false;
		this.sql.exec(
			`INSERT INTO invite (sender, code, title, sent_at) VALUES (?, ?, ?, ?)
			ON CONFLICT (sender, code) DO UPDATE SET title = excluded.title, sent_at = excluded.sent_at`,
			from,
			invite.code,
			invite.title,
			now
		);
		this.sql.exec(
			'DELETE FROM invite WHERE id NOT IN (SELECT id FROM invite ORDER BY sent_at DESC LIMIT ?)',
			MAX_INVITES
		);
		return true;
	}

	/** Invites still open, newest first. */
	async invites(now: number): Promise<InviteEntry[]> {
		this.sql.exec('DELETE FROM invite WHERE sent_at < ?', now - INVITE_TTL_MS);
		return this.sql
			.exec<{ id: number; sender: string; code: string; title: string; at: number }>(
				'SELECT id, sender, code, title, sent_at AS at FROM invite ORDER BY sent_at DESC'
			)
			.toArray()
			.map(({ id, sender, code, title, at }) => ({ id, sender, code, title, at }));
	}

	async dismissInvite(id: number): Promise<void> {
		this.sql.exec('DELETE FROM invite WHERE id = ?', id);
	}

	private pushRows(kind: PushKind): (PushDevice & { pushedAt: number | null })[] {
		return this.sql
			.exec<{ endpoint: string; p256dh: string; auth: string; at: number; pushed: number | null }>(
				`SELECT endpoint, p256dh, auth, added_at AS at, pushed_at AS pushed FROM ${PUSH_TABLES[kind]} ORDER BY added_at DESC`
			)
			.toArray()
			.map(({ endpoint, p256dh, auth, at, pushed }) => ({
				endpoint,
				keys: { p256dh, auth },
				at,
				pushedAt: pushed
			}));
	}

	/** Keeps exactly `devices`; one already kept keeps when it was last pushed to. */
	private keepPushDevices(kind: PushKind, devices: PushDevice[]): void {
		const table = PUSH_TABLES[kind];
		const kept = new Set(devices.map((device) => device.endpoint));
		for (const row of this.pushRows(kind)) {
			if (!kept.has(row.endpoint)) {
				this.sql.exec(`DELETE FROM ${table} WHERE endpoint = ?`, row.endpoint);
			}
		}
		for (const { endpoint, keys, at } of devices) {
			this.sql.exec(
				`INSERT INTO ${table} (endpoint, p256dh, auth, added_at) VALUES (?, ?, ?, ?)
				ON CONFLICT (endpoint) DO UPDATE SET
					p256dh = excluded.p256dh, auth = excluded.auth, added_at = excluded.added_at`,
				endpoint,
				keys.p256dh,
				keys.auth,
				at
			);
		}
	}

	/**
	 * Game invites (plan F8), or the account's groups' new games (plan M119), are pushed to this
	 * device too; the oldest past the cap goes.
	 */
	async addPushDevice(
		address: PushAddress,
		now: number,
		kind: PushKind = 'invites'
	): Promise<void> {
		this.keepPushDevices(kind, addPushDevice(this.pushRows(kind), address, now));
	}

	/** These devices stop getting `kind` notifications: turned off, or gone. */
	async dropPushDevices(endpoints: string[], kind: PushKind = 'invites'): Promise<void> {
		this.keepPushDevices(kind, dropPushDevices(this.pushRows(kind), endpoints));
	}

	/** Every device that gets notifications, for "Download my data": its push address, not its keys. */
	async pushDevices(): Promise<{ kind: PushKind; endpoint: string; at: number }[]> {
		return (Object.keys(PUSH_TABLES) as PushKind[]).flatMap((kind) =>
			this.pushRows(kind).map(({ endpoint, at }) => ({ kind, endpoint, at }))
		);
	}

	/** Whether the device at `endpoint` gets `kind` notifications, and when one was last pushed. */
	async pushDevice(
		endpoint: string,
		kind: PushKind = 'invites'
	): Promise<{ on: boolean; pushedAt?: number }> {
		const row = this.pushRows(kind).find((device) => device.endpoint === endpoint);
		if (!row) return { on: false };
		return row.pushedAt === null ? { on: true } : { on: true, pushedAt: row.pushedAt };
	}

	/** The devices a new invite, or a group's new game, is pushed to, noting that it was. */
	async invitePushTargets(now: number, kind: PushKind = 'invites'): Promise<PushAddress[]> {
		this.sql.exec(`UPDATE ${PUSH_TABLES[kind]} SET pushed_at = ?`, now);
		return this.pushRows(kind).map(({ endpoint, keys }) => ({ endpoint, keys }));
	}

	/**
	 * This account finished game `game` with `others` (plan F3). Safe to run twice: a game
	 * counts once per person. Someone this account blocked isn't kept; the newest are.
	 */
	async played(game: string, others: GamePlayer[], now: number): Promise<void> {
		this.sql.exec(
			`INSERT INTO stats (id, games, last_game) VALUES (1, 1, ?)
			ON CONFLICT (id) DO UPDATE SET
				games = games + (CASE WHEN last_game = excluded.last_game THEN 0 ELSE 1 END),
				last_game = excluded.last_game`,
			game
		);
		for (const other of others) {
			if (this.relation(other.id).blocked) continue;
			this.sql.exec(
				`INSERT INTO recent (id, name, game, games, last_at) VALUES (?, ?, ?, 1, ?)
				ON CONFLICT (id) DO UPDATE SET
					games = games + (CASE WHEN game = excluded.game THEN 0 ELSE 1 END),
					name = excluded.name, game = excluded.game, last_at = excluded.last_at`,
				other.id,
				other.name ?? null,
				game,
				now
			);
		}
		this.sql.exec(
			'DELETE FROM recent WHERE id NOT IN (SELECT id FROM recent ORDER BY last_at DESC LIMIT ?)',
			MAX_RECENT
		);
	}

	/** How many games this account finished in a live room (plan F11). */
	async gamesPlayed(): Promise<number> {
		const row = this.sql
			.exec<{ games: number }>('SELECT games FROM stats WHERE id = 1')
			.toArray()[0];
		return row?.games ?? 0;
	}

	/** People this account finished a game with, the latest first. */
	async recent(): Promise<RecentEntry[]> {
		return this.sql
			.exec<{ id: string; name: string | null; games: number; at: number }>(
				'SELECT id, name, games, last_at AS at FROM recent ORDER BY last_at DESC'
			)
			.toArray()
			.map(({ id, name, games, at }) => (name ? { id, name, games, at } : { id, games, at }));
	}

	/** Whether this account finished a game with `id`, so Recent players may reach it. */
	async playedWith(id: string): Promise<boolean> {
		return this.sql.exec('SELECT 1 FROM recent WHERE id = ?', id).toArray().length > 0;
	}

	/** A friend, `from`, sends this account a script. False unless they are friends. */
	async receiveScript(from: string, script: FriendScript, now: number): Promise<boolean> {
		const relation = this.relation(from);
		if (!relation.friend || relation.blocked) return false;
		this.sql.exec(
			'INSERT INTO inbox (sender, name, hash, sent_at) VALUES (?, ?, ?, ?)',
			from,
			script.name,
			script.hash,
			now
		);
		this.sql.exec(
			'DELETE FROM inbox WHERE id NOT IN (SELECT id FROM inbox ORDER BY id DESC LIMIT ?)',
			MAX_INBOX
		);
		return true;
	}

	/** Scripts friends sent, newest first. */
	async inbox(): Promise<InboxEntry[]> {
		return this.sql
			.exec<{ id: number; sender: string; name: string; hash: string; at: number }>(
				'SELECT id, sender, name, hash, sent_at AS at FROM inbox ORDER BY id DESC'
			)
			.toArray()
			.map(({ id, sender, name, hash, at }) => ({ id, sender, name, hash, at }));
	}

	async dismissScript(id: number): Promise<void> {
		this.sql.exec('DELETE FROM inbox WHERE id = ?', id);
	}

	/** Shows a script on this account's profile; false when the profile is full. */
	async publish(script: FriendScript, now: number): Promise<boolean> {
		const count = this.sql
			.exec<{ n: number }>('SELECT COUNT(*) AS n FROM published WHERE hash != ?', script.hash)
			.one().n;
		if (count >= MAX_PUBLISHED) return false;
		this.sql.exec(
			'INSERT OR REPLACE INTO published (hash, name, published_at) VALUES (?, ?, ?)',
			script.hash,
			script.name,
			now
		);
		return true;
	}

	async unpublish(hash: string): Promise<void> {
		this.sql.exec('DELETE FROM published WHERE hash = ?', hash);
	}

	/** The scripts on this account's profile, newest first. */
	async published(): Promise<PublishedScript[]> {
		return this.sql
			.exec<{ name: string; hash: string; at: number }>(
				'SELECT name, hash, published_at AS at FROM published ORDER BY published_at DESC'
			)
			.toArray()
			.map(({ name, hash, at }) => ({ name, hash, at }));
	}

	/** The groups this account is in, by code, oldest first. */
	async groups(): Promise<string[]> {
		return this.sql
			.exec<{ code: string }>('SELECT code FROM grouped ORDER BY joined_at, code')
			.toArray()
			.map((row) => row.code);
	}

	/** The groups this account asked to join and hasn't heard back from, oldest first. */
	async askedGroups(): Promise<string[]> {
		return this.sql
			.exec<{ code: string }>('SELECT code FROM group_asked ORDER BY asked_at, code')
			.toArray()
			.map((row) => row.code);
	}

	/** Groups in and asked to join, counted together against the limit. */
	private groupCount(): number {
		return (
			this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM grouped').one().n +
			this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM group_asked').one().n
		);
	}

	/** Lists a group, in place of a request to join it; false past the limit. */
	async addGroup(code: string, now: number): Promise<boolean> {
		if (this.sql.exec('SELECT 1 FROM grouped WHERE code = ?', code).toArray().length) return true;
		this.sql.exec('DELETE FROM group_asked WHERE code = ?', code);
		if (this.groupCount() >= MAX_GROUPS) return false;
		this.sql.exec('INSERT INTO grouped (code, joined_at) VALUES (?, ?)', code, now);
		return true;
	}

	/** Notes a request to join (plan M119); false past the limit. */
	async askGroup(code: string, now: number): Promise<boolean> {
		if (this.sql.exec('SELECT 1 FROM group_asked WHERE code = ?', code).toArray().length) {
			return true;
		}
		if (this.groupCount() >= MAX_GROUPS) return false;
		this.sql.exec('INSERT INTO group_asked (code, asked_at) VALUES (?, ?)', code, now);
		return true;
	}

	/** Forgets a group, and any request to join it. */
	async dropGroup(code: string): Promise<void> {
		this.sql.exec('DELETE FROM grouped WHERE code = ?', code);
		this.sql.exec('DELETE FROM group_asked WHERE code = ?', code);
	}

	/** The chats this account is in, or with `all`, also those it left and its groups' chats. */
	async chats(all = false): Promise<string[]> {
		return this.sql
			.exec<{ id: string }>('SELECT id FROM chat WHERE listed >= ? ORDER BY at, id', all ? 0 : 1)
			.toArray()
			.map((row) => row.id);
	}

	/** Notes a chat this account is in (`listed`), or that holds something of it. */
	async noteChat(id: string, listed: boolean, now: number): Promise<void> {
		this.sql.exec(
			`INSERT INTO chat (id, listed, at) VALUES (?, ?, ?)
			ON CONFLICT (id) DO UPDATE SET listed = excluded.listed`,
			id,
			listed ? 1 : 0,
			now
		);
	}

	/** Forgets a chat that is gone. */
	async dropChat(id: string): Promise<void> {
		this.sql.exec('DELETE FROM chat WHERE id = ?', id);
	}

	/** Counts a group this account starts against the day's limit; false when it's spent. */
	async spendGroupStart(now: number): Promise<boolean> {
		this.sql.exec('DELETE FROM group_started WHERE at < ?', now - DAY_MS);
		const count = this.sql.exec<{ n: number }>('SELECT COUNT(*) AS n FROM group_started').one().n;
		if (count >= GROUPS_PER_DAY) return false;
		this.sql.exec('INSERT INTO group_started (at) VALUES (?)', now);
		return true;
	}

	/** This account was deleted: returns everyone it was linked to, and keeps nothing. */
	async erase(): Promise<string[]> {
		// One table at a time: the server refuses one UNION over all six.
		const ids = new Set(
			['friend', 'request', 'block', 'recent', 'declined', 'blocked_by'].flatMap((table) =>
				this.sql
					.exec<{ id: string }>(`SELECT id FROM ${table}`)
					.toArray()
					.map((row) => row.id)
			)
		);
		await this.ctx.storage.deleteAll();
		return [...ids];
	}
}
