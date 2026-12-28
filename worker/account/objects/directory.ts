import { DurableObject } from 'cloudflare:workers';
import type { TeamRole } from '../../../src/lib/core/protocol/admin/team-protocol.ts';
import { localAccounts, type AccountEnv } from '../objects.ts';
import { normaliseEmail } from '../../../src/lib/core/protocol/account/account-protocol.ts';
import { TeamStore, type TeamEntry, type TeamList, type TeamSettings } from './team.ts';
import {
	NO_ACCOUNT,
	type AccountSign,
	type CountedUse,
	type StoredUse,
	type UsageNumbers,
	type UsageRow
} from '../../../src/lib/core/protocol/admin/usage-protocol.ts';
import * as usage from '../../usage/book.ts';

/** What an admin can close (core/protocol/account/closing.ts). */
export type ClosedKind = 'account' | 'group';

/**
 * Every account's id, for the admins' Accounts list (plan S27, Trevor 2026-10-30: "accounts
 * should allow seeing all accounts"). Durable Objects can't be listed, so each account adds
 * itself when it is made or next signs in (`AccountUser`) and leaves when it is deleted. Only
 * ids: each account says what it holds when an admin asks, so the list is never out of date.
 *
 * Also who runs the site (objects/team.ts), what admins closed, for the nightly job, and the names
 * Supporters show on the Credits page (payments/credits.ts), kept only here: the page needs them
 * all at once. And what each account used by month (usage/book.ts).
 */
export class AccountDirectory extends DurableObject<AccountEnv & TeamSettings> {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: AccountEnv & TeamSettings) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.sql.exec(usage.USAGE_TABLES);
	}

	/** `app`: the settings of the Worker asking, which only the local server has. */
	#team(app: TeamSettings): TeamStore {
		const settings = {
			OWNER_EMAILS: this.env.OWNER_EMAILS ?? app.OWNER_EMAILS,
			ADMIN_EMAILS: this.env.ADMIN_EMAILS ?? app.ADMIN_EMAILS
		};
		return new TeamStore(this.ctx.storage, settings, async (email) =>
			localAccounts(this.env)
				.address(normaliseEmail(email) ?? email)
				.ownerId()
		);
	}

	async roleOf(id: string, email: string, app: TeamSettings): Promise<TeamRole | undefined> {
		return this.#team(app).roleOf(id, email);
	}

	async namesOwner(email: string, app: TeamSettings): Promise<boolean> {
		return this.#team(app).owns(email);
	}

	async team(app: TeamSettings): Promise<TeamList> {
		return this.#team(app).list();
	}

	async giveRole(id: string, entry: TeamEntry): Promise<void> {
		await this.#team({}).give(id, entry);
	}

	/** What the list keeps about an account, for its Download my data. */
	async listedRole(id: string): Promise<TeamEntry | undefined> {
		return this.#team({}).entry(id);
	}

	/** An admin or a moderator said yes to the rules; false when they aren't on the list any more. */
	async agreed(id: string, yes: NonNullable<TeamEntry['agreed']>): Promise<boolean> {
		const team = this.#team({});
		const entry = await team.entry(id);
		if (!entry) return false;
		await team.give(id, { ...entry, agreed: yes });
		return true;
	}

	async endRole(id: string): Promise<boolean> {
		return this.#team({}).end(id);
	}

	async add(userId: string): Promise<void> {
		await this.ctx.storage.put(`user:${userId}`, Date.now());
	}

	async remove(userId: string): Promise<void> {
		await this.setShowcase(userId, false);
		await this.ctx.storage.delete([
			`user:${userId}`,
			`credit:${userId}`,
			`closing:account:${userId}`
		]);
		await this.#team({}).forget(userId);
		usage.forgetUsage(this.sql, userId);
	}

	/** An admin closed an account or a group, for the nightly job to erase then (closed.ts). */
	async close(kind: ClosedKind, id: string, until: number): Promise<void> {
		await this.ctx.storage.put(`closing:${kind}:${id}`, until);
	}

	/** It is open again, or erased. */
	async endClosing(kind: ClosedKind, id: string): Promise<void> {
		await this.ctx.storage.delete(`closing:${kind}:${id}`);
	}

	/** Everything closed, with the night it is erased. */
	async closing(): Promise<{ kind: ClosedKind; id: string; until: number }[]> {
		const found = await this.ctx.storage.list<number>({ prefix: 'closing:' });
		return [...found].map(([key, until]) => {
			const [, kind, id] = key.split(':');
			return { kind: kind as ClosedKind, id, until };
		});
	}

	async ids(): Promise<string[]> {
		const users = await this.ctx.storage.list<number>({ prefix: 'user:' });
		return [...users.keys()].map((key) => key.slice('user:'.length));
	}

	/** Shows the account by `name` on the Credits page; null takes it off. */
	async setCredit(userId: string, name: string | null): Promise<void> {
		if (name === null) await this.ctx.storage.delete(`credit:${userId}`);
		else await this.ctx.storage.put(`credit:${userId}`, name);
	}

	async credit(userId: string): Promise<string | null> {
		return (await this.ctx.storage.get<string>(`credit:${userId}`)) ?? null;
	}

	/**
	 * Shows the account's picture on the Credits page, under a key of its own that says nothing
	 * about whose it is; off forgets the key, so an old link stops working.
	 */
	async setShowcase(userId: string, on: boolean): Promise<void> {
		const key = await this.showcase(userId);
		if (on && !key) {
			const made = crypto.randomUUID();
			await this.ctx.storage.put({ [`showcase:${userId}`]: made, [`shown:${made}`]: userId });
		}
		if (!on && key) await this.ctx.storage.delete([`showcase:${userId}`, `shown:${key}`]);
	}

	async showcase(userId: string): Promise<string | null> {
		return (await this.ctx.storage.get<string>(`showcase:${userId}`)) ?? null;
	}

	/** Whose picture is at `key`; null for a key that is off, or an account that is closed. */
	async showcaseOwner(key: string): Promise<string | null> {
		const id = await this.ctx.storage.get<string>(`shown:${key}`);
		if (!id) return null;
		return (await this.closing()).some((each) => each.id === id) ? null : id;
	}

	/** Every open account on the Credits page, by its name, its picture's key or both. */
	async credits(): Promise<{ id: string; name?: string; key?: string }[]> {
		const closed = new Set((await this.closing()).map(({ id }) => id));
		const found = new Map<string, { id: string; name?: string; key?: string }>();
		for (const [prefix, field] of [
			['credit:', 'name'],
			['showcase:', 'key']
		] as const) {
			for (const [stored, value] of await this.ctx.storage.list<string>({ prefix })) {
				const id = stored.slice(prefix.length);
				if (closed.has(id)) continue;
				found.set(id, { ...(found.get(id) ?? { id }), [field]: value });
			}
		}
		return [...found.values()];
	}

	/** Whether numbers may be kept for it: hosts without an account, or one that is still there. */
	private async counts(account: string): Promise<boolean> {
		return account === NO_ACCOUNT || (await this.ctx.storage.get(`user:${account}`)) !== undefined;
	}

	async addUsage(account: string, kind: CountedUse, amount: number, now: number): Promise<void> {
		if (await this.counts(account)) usage.addUsage(this.sql, account, kind, amount, now);
	}

	async setStored(
		kind: StoredUse,
		held: [account: string, bytes: number][],
		now: number,
		all = false
	): Promise<void> {
		const known = new Set(await this.ids());
		const theirs = held.filter(([account]) => known.has(account));
		usage.setStored(this.sql, kind, theirs, now, all);
	}

	async clearSign(month: string, account: string, sign: AccountSign): Promise<void> {
		if (await this.counts(account)) usage.clearSign(this.sql, month, account, sign);
	}

	/** A device connected to our call service in a room `account` hosts. */
	async noteCall(session: string, account: string, now: number): Promise<void> {
		const host = (await this.counts(account)) ? account : NO_ACCOUNT;
		usage.noteCall(this.sql, session, host, now);
	}

	async countedDay(): Promise<string | null> {
		return usage.countedDay(this.sql) ?? null;
	}

	async countDay(day: string, sent: [session: string, bytes: number][]): Promise<void> {
		usage.countDay(this.sql, day, sent);
	}

	async tidyUsage(now: number): Promise<void> {
		usage.tidyUsage(this.sql, now);
	}

	async usageOfMonth(month: string): Promise<{ months: string[]; rows: UsageRow[] }> {
		return {
			months: usage.monthsWithUsage(this.sql),
			rows: usage.usageOfMonth(this.sql, month)
		};
	}

	async usageOf(account: string): Promise<{ month: string; numbers: UsageNumbers }[]> {
		return usage.usageOfAccount(this.sql, account);
	}
}
