import {
	addPushDevice,
	dropPushDevices,
	type PushDevice
} from '../../src/lib/core/sync/invite-push.ts';
import type { PushAddress } from '../../src/lib/core/sync/web-push.ts';
import type { PushKind } from '../../src/lib/core/protocol/friends/friends-protocol.ts';

/** Each kind of notification's own devices: turning one on never turns the other on. */
const PUSH_TABLES: Record<PushKind, string> = {
	invites: 'push_device',
	groups: 'group_push_device',
	messages: 'message_push_device',
	scheduled: 'schedule_push_device',
	alerts: 'alert_push_device',
	rulings: 'ruling_push_device'
};

/** A device to push to, with the sign-in its notifications are under. */
export type PushTarget = PushAddress & { session?: string };

/** The devices an account gets notifications on, in its FriendBook's storage. */
export class BookPush {
	constructor(private readonly sql: SqlStorage) {
		this.sql.exec(`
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
			-- Devices this account gets its game alerts on (plan M173).
			CREATE TABLE IF NOT EXISTS alert_push_device (
				endpoint TEXT PRIMARY KEY,
				p256dh TEXT NOT NULL,
				auth TEXT NOT NULL,
				added_at INTEGER NOT NULL,
				pushed_at INTEGER
			);
			-- Devices this account gets questions about rulings on (plan M159).
			CREATE TABLE IF NOT EXISTS ruling_push_device (
				endpoint TEXT PRIMARY KEY,
				p256dh TEXT NOT NULL,
				auth TEXT NOT NULL,
				added_at INTEGER NOT NULL,
				pushed_at INTEGER
			);
			-- The account's sign-in on each of those devices, which its notifications end with.
			CREATE TABLE IF NOT EXISTS push_session (
				endpoint TEXT PRIMARY KEY,
				session TEXT NOT NULL
			);
		`);
	}

	private rows(kind: PushKind): (PushDevice & { pushedAt: number | null })[] {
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
	private keep(kind: PushKind, devices: PushDevice[]): void {
		const table = PUSH_TABLES[kind];
		const kept = new Set(devices.map((device) => device.endpoint));
		for (const row of this.rows(kind)) {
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

	/** The oldest past the cap goes. */
	add(address: PushAddress, now: number, kind: PushKind, session?: string): void {
		this.keep(kind, addPushDevice(this.rows(kind), address, now));
		this.setSession(address.endpoint, session);
	}

	private setSession(endpoint: string, session: string | undefined): void {
		if (!session) return;
		this.sql.exec(
			`INSERT INTO push_session (endpoint, session) VALUES (?, ?)
			ON CONFLICT (endpoint) DO UPDATE SET session = excluded.session`,
			endpoint,
			session
		);
	}

	drop(endpoints: string[], kind: PushKind): void {
		this.keep(kind, dropPushDevices(this.rows(kind), endpoints));
		this.sql.exec(
			`DELETE FROM push_session WHERE ${Object.values(PUSH_TABLES)
				.map((table) => `endpoint NOT IN (SELECT endpoint FROM ${table})`)
				.join(' AND ')}`
		);
	}

	/** The account is closed: no device hears from it, and none is known any more. */
	clear(): void {
		for (const table of [...Object.values(PUSH_TABLES), 'push_session'])
			this.sql.exec(`DELETE FROM ${table}`);
	}

	all(): { kind: PushKind; endpoint: string; at: number }[] {
		return (Object.keys(PUSH_TABLES) as PushKind[]).flatMap((kind) =>
			this.rows(kind).map(({ endpoint, at }) => ({ kind, endpoint, at }))
		);
	}

	one(endpoint: string, kind: PushKind, session?: string): { on: boolean; pushedAt?: number } {
		const row = this.rows(kind).find((device) => device.endpoint === endpoint);
		if (!row) return { on: false };
		this.setSession(endpoint, session);
		return row.pushedAt === null ? { on: true } : { on: true, pushedAt: row.pushedAt };
	}

	targets(now: number, kind: PushKind): PushTarget[] {
		this.sql.exec(`UPDATE ${PUSH_TABLES[kind]} SET pushed_at = ?`, now);
		const sessions = new Map(
			this.sql
				.exec<{ endpoint: string; session: string }>('SELECT endpoint, session FROM push_session')
				.toArray()
				.map(({ endpoint, session }) => [endpoint, session])
		);
		return this.rows(kind).map(({ endpoint, keys }) => {
			const session = sessions.get(endpoint);
			return { endpoint, keys, ...(session && { session }) };
		});
	}
}
