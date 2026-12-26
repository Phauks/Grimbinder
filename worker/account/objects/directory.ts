import { DurableObject } from 'cloudflare:workers';

/**
 * Every account's id, for the admins' Accounts list (plan S27, Trevor 2026-10-30: "accounts
 * should allow seeing all accounts"). Durable Objects can't be listed, so each account adds
 * itself when it is made or next signs in (`AccountUser`) and leaves when it is deleted. Only
 * ids: each account says what it holds when an admin asks, so the list is never out of date.
 *
 * Also the names Supporters show on the Credits page (payments/credits.ts), kept only here: the
 * page needs them all at once.
 */
export class AccountDirectory extends DurableObject {
	async add(userId: string): Promise<void> {
		await this.ctx.storage.put(`user:${userId}`, Date.now());
	}

	async remove(userId: string): Promise<void> {
		await this.ctx.storage.delete([`user:${userId}`, `credit:${userId}`]);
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
}
