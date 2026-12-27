import { DurableObject } from 'cloudflare:workers';
import {
	NO_ACCOUNT,
	type AccountSign,
	type CountedUse,
	type StoredUse,
	type UsageNumbers,
	type UsageRow
} from '../../../src/lib/core/protocol/admin/usage-protocol.ts';
import * as usage from '../../usage/book.ts';

/**
 * Every account's id, for the admins' Accounts list (plan S27, Trevor 2026-10-30: "accounts
 * should allow seeing all accounts"). Durable Objects can't be listed, so each account adds
 * itself when it is made or next signs in (`AccountUser`) and leaves when it is deleted. Only
 * ids: each account says what it holds when an admin asks, so the list is never out of date.
 *
 * Also the names Supporters show on the Credits page (payments/credits.ts), kept only here: the
 * page needs them all at once. And what each account used by month (usage/book.ts).
 */
export class AccountDirectory extends DurableObject {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
		this.sql.exec(usage.USAGE_TABLES);
	}

	async add(userId: string): Promise<void> {
		await this.ctx.storage.put(`user:${userId}`, Date.now());
	}

	async remove(userId: string): Promise<void> {
		await this.ctx.storage.delete([`user:${userId}`, `credit:${userId}`]);
		usage.forgetUsage(this.sql, userId);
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

	/** Every name on the Credits page, without whose it is. */
	async credits(): Promise<string[]> {
		return [...(await this.ctx.storage.list<string>({ prefix: 'credit:' })).values()];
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
