import { DurableObject } from 'cloudflare:workers';

/** What an admin can close (core/protocol/account/closing.ts). */
export type ClosedKind = 'account' | 'group';

/**
 * Every account's id, for the admins' Accounts list (plan S27, Trevor 2026-10-30: "accounts
 * should allow seeing all accounts"). Durable Objects can't be listed, so each account adds
 * itself when it is made or next signs in (`AccountUser`) and leaves when it is deleted. Only
 * ids: each account says what it holds when an admin asks, so the list is never out of date.
 *
 * Also what admins closed, for the nightly job, and the names Supporters show on the
 * Credits page (payments/credits.ts), kept only here: the page needs them all at once.
 */
export class AccountDirectory extends DurableObject {
	async add(userId: string): Promise<void> {
		await this.ctx.storage.put(`user:${userId}`, Date.now());
	}

	async remove(userId: string): Promise<void> {
		await this.ctx.storage.delete([
			`user:${userId}`,
			`credit:${userId}`,
			`closing:account:${userId}`
		]);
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

	/** Every name on the Credits page, without whose it is. */
	async credits(): Promise<string[]> {
		const closed = new Set((await this.closing()).map(({ id }) => id));
		const names = await this.ctx.storage.list<string>({ prefix: 'credit:' });
		return [...names].filter(([key]) => !closed.has(key.slice('credit:'.length))).map(([, n]) => n);
	}
}
