/**
 * Every code admins made (src/lib/core/promo/promo.ts), in one SQLite Durable Object
 * (`idFromName('all')`) of the shared data Worker: what each gives, its codes and who used them.
 * One object, so two people who press at the same moment can't both use a card that works once.
 */
import { DurableObject } from 'cloudflare:workers';
import {
	MAX_SHOWN_USES,
	PROMO_LETTERS,
	promoState,
	shownCode,
	type PromoCount,
	type PromoRefusal,
	type PromoSettings,
	type PromoSummary
} from '../../src/lib/core/promo/promo.ts';
import { triesAgain, type Reward, type RewardResult } from '../../src/lib/core/promo/rewards.ts';
import { randomToken, sha256 } from '../account/crypto.ts';

const DAY_MS = 24 * 60 * 60 * 1000;
/** Wrong codes an account may try in a day (UTC). */
export const MAX_MISSES = 20;

/** Someone about to use a code. `mailbox` tells one email address with two accounts. */
export interface PromoPerson {
	account: string;
	mailbox: string;
}

/** One use: the rewards as they were then, and what became of each. */
export interface KeptUse {
	id: string;
	gives: Reward[];
	results: (RewardResult | null)[];
}

export interface FoundPromo extends PromoSummary {
	refusal?: PromoRefusal;
	/** They can't use it again, but this is what they got; one unfinished is tried again. */
	mine?: KeptUse;
}
export type Claimed =
	/** With the code's name; `ranOut` when this was the last use and the admins want to know. */
	{ ok: true; use: KeptUse; name: string; ranOut: boolean } | { ok: false; refusal: PromoRefusal };

interface UseRow extends Record<string, SqlStorageValue> {
	id: string;
	account: string | null;
	at: number;
	gives: string;
	results: string;
	given: string;
}
interface PromoRow extends Record<string, SqlStorageValue> {
	id: string;
	settings: string;
	is_on: number;
	made_at: number;
	changed_at: number;
	used: number;
	people: number;
}

/** Some of it still has to be given: each reward reads as `failed` before it is. */
const unfinished = ({ results }: KeptUse): boolean => results.some(triesAgain);
const keptUse = ({ id, gives, results }: UseRow): KeptUse => ({
	id,
	gives: JSON.parse(gives) as Reward[],
	results: JSON.parse(results) as KeptUse['results']
});

export class PromoBook extends DurableObject {
	private readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: unknown) {
		super(ctx, env as never);
		this.sql = ctx.storage.sql;
		this.sql.exec(`
			CREATE TABLE IF NOT EXISTS promo (
				id TEXT PRIMARY KEY,
				-- PromoSettings as JSON.
				settings TEXT NOT NULL,
				is_on INTEGER NOT NULL DEFAULT 1,
				made_at INTEGER NOT NULL,
				-- When it was last switched on or off.
				changed_at INTEGER NOT NULL
			);
			CREATE TABLE IF NOT EXISTS code (
				code TEXT PRIMARY KEY,
				promo TEXT NOT NULL,
				used INTEGER NOT NULL DEFAULT 0
			);
			CREATE INDEX IF NOT EXISTS code_promo ON code (promo);
			CREATE TABLE IF NOT EXISTS used (
				id TEXT PRIMARY KEY,
				promo TEXT NOT NULL,
				code TEXT NOT NULL,
				-- Their mailbox, scrambled with this object's secret and the promo; only to count people.
				person TEXT NOT NULL,
				-- The account, scrambled the same way: finds its uses when it is deleted, also after
				-- a year and a change of email.
				owner TEXT NOT NULL,
				-- NULL once the account is deleted, or a year later.
				account TEXT,
				at INTEGER NOT NULL,
				-- The rewards as they were then, and a RewardResult or null for each, as JSON.
				gives TEXT NOT NULL,
				results TEXT NOT NULL,
				-- The numbers of the rewards an admin handed over, as JSON.
				given TEXT NOT NULL DEFAULT '[]'
			);
			CREATE INDEX IF NOT EXISTS used_promo ON used (promo, at);
			CREATE INDEX IF NOT EXISTS used_account ON used (account);
			-- Wrong codes tried today, by account.
			CREATE TABLE IF NOT EXISTS miss (account TEXT PRIMARY KEY, day INTEGER NOT NULL, n INTEGER NOT NULL);
			CREATE TABLE IF NOT EXISTS secret (id INTEGER PRIMARY KEY CHECK (id = 1), value TEXT NOT NULL);
		`);
		this.sql.exec('INSERT OR IGNORE INTO secret (id, value) VALUES (1, ?)', randomToken());
	}

	#rows(where = 'TRUE', ...values: SqlStorageValue[]): PromoRow[] {
		return this.sql
			.exec<PromoRow>(
				`SELECT id, settings, is_on, made_at, changed_at,
				   (SELECT COUNT(*) FROM used WHERE promo = promo.id) AS used,
				   (SELECT COUNT(DISTINCT person) FROM used WHERE promo = promo.id) AS people
				 FROM promo WHERE ${where} ORDER BY made_at DESC, rowid DESC`,
				...values
			)
			.toArray();
	}

	#summary({ id, settings, is_on, made_at, used, people }: PromoRow): PromoSummary {
		return {
			id,
			settings: JSON.parse(settings) as PromoSettings,
			on: is_on === 1,
			madeAt: made_at,
			used,
			people
		};
	}

	#promo(id: string): PromoSummary | undefined {
		const [row] = this.#rows('id = ?', id);
		return row && this.#summary(row);
	}

	/** The newest first. */
	async list(): Promise<PromoSummary[]> {
		return this.#rows().map((row) => this.#summary(row));
	}

	/** Its id, or undefined when another code reads the same. */
	async make(settings: PromoSettings, now: number): Promise<string | undefined> {
		const { make } = settings;
		const taken = (code: string) =>
			this.sql.exec('SELECT 1 FROM code WHERE code = ?', code).toArray().length > 0;
		if (make.kind === 'shared' && taken(make.word)) return undefined;
		const id = randomToken(9);
		this.sql.exec(
			'INSERT INTO promo (id, settings, made_at, changed_at) VALUES (?, ?, ?, ?)',
			id,
			JSON.stringify(settings),
			now,
			now
		);
		const add = (code: string) =>
			this.sql.exec('INSERT INTO code (code, promo) VALUES (?, ?)', code, id);
		if (make.kind === 'shared') add(make.word);
		else {
			for (let made = 0; made < make.count;) {
				const code = make.start + randomPart(make.length);
				if (taken(code)) continue;
				add(code);
				made++;
			}
		}
		return id;
	}

	/** Every setting but how its codes are made. False when it is gone. */
	async change(id: string, settings: PromoSettings): Promise<boolean> {
		const old = this.#promo(id);
		if (!old) return false;
		const next: PromoSettings = { ...settings, make: old.settings.make };
		if (next.make.kind === 'shared') next.uses = null;
		this.sql.exec('UPDATE promo SET settings = ? WHERE id = ?', JSON.stringify(next), id);
		return true;
	}

	/** Its name, or undefined when it is gone. */
	async turn(id: string, on: boolean, now: number): Promise<string | undefined> {
		this.sql.exec(
			'UPDATE promo SET is_on = ?, changed_at = ? WHERE id = ? AND is_on <> ?',
			on ? 1 : 0,
			now,
			id,
			on ? 1 : 0
		);
		return this.#promo(id)?.settings.name;
	}

	async details(id: string) {
		const promo = this.#promo(id);
		if (!promo) return undefined;
		const codes = this.sql
			.exec<{ code: string; used: number }>(
				'SELECT code, used FROM code WHERE promo = ? ORDER BY rowid',
				id
			)
			.toArray();
		const uses = this.sql
			.exec<UseRow>(
				'SELECT * FROM used WHERE promo = ? ORDER BY at DESC, rowid DESC LIMIT ?',
				id,
				MAX_SHOWN_USES
			)
			.toArray()
			.map((row) => ({
				...keptUse(row),
				account: row.account,
				at: row.at,
				given: JSON.parse(row.given) as number[]
			}));
		return { ...promo, codes, uses };
	}

	/** Ticks off a reward an admin hands over. The promo's name, or undefined when it is gone. */
	async handedOver(
		id: string,
		use: string,
		reward: number,
		given: boolean
	): Promise<{ name: string; account?: string } | undefined> {
		const [row] = this.sql
			.exec<UseRow>('SELECT * FROM used WHERE id = ? AND promo = ?', use, id)
			.toArray();
		const promo = this.#promo(id);
		if (!row || !promo || keptUse(row).results[reward]?.state !== 'collect') return undefined;
		const others = (JSON.parse(row.given) as number[]).filter((each) => each !== reward);
		this.sql.exec(
			'UPDATE used SET given = ? WHERE id = ?',
			JSON.stringify(given ? [...others, reward] : others),
			use
		);
		return { name: promo.settings.name, ...(row.account && { account: row.account }) };
	}

	/** Whether the account may try another code; `wrong` counts one that doesn't exist. */
	#mayTry(account: string, now: number, wrong = false): boolean {
		const day = Math.floor(now / DAY_MS);
		this.sql.exec('DELETE FROM miss WHERE day < ?', day);
		if (wrong) {
			this.sql.exec(
				`INSERT INTO miss (account, day, n) VALUES (?, ?, 1)
				 ON CONFLICT (account) DO UPDATE SET n = n + 1`,
				account,
				day
			);
		}
		const [row] = this.sql
			.exec<{ n: number }>('SELECT n FROM miss WHERE account = ?', account)
			.toArray();
		return (row?.n ?? 0) < MAX_MISSES;
	}

	/** `who`, a mailbox or an account, as this promo's rows hold it. */
	async #scrambled(promo: string, who: string): Promise<string> {
		const { value } = this.sql.exec<{ value: string }>('SELECT value FROM secret').one();
		return sha256(`${value}:${promo}:${who}`);
	}

	/** What `code` is and whether it works now, for `person` when someone is signed in. */
	async look(code: string, now: number, person?: PromoPerson): Promise<FoundPromo | PromoRefusal> {
		if (person && !this.#mayTry(person.account, now)) return 'slow';
		const [found] = this.sql
			.exec<{ promo: string; used: number }>('SELECT promo, used FROM code WHERE code = ?', code)
			.toArray();
		const promo = found && this.#promo(found.promo);
		if (!promo) {
			if (person) this.#mayTry(person.account, now, true);
			return 'unknown';
		}
		const who = person && (await this.#scrambled(promo.id, person.mailbox));
		return this.#seen(promo, code, now, person?.account, who);
	}

	/** No waiting in here, so what it finds still holds when `claim` writes. */
	#seen(
		promo: PromoSummary,
		code: string,
		now: number,
		account?: string,
		person?: string
	): FoundPromo {
		const { settings } = promo;
		const mine = person
			? this.sql
					.exec<UseRow>(
						'SELECT * FROM used WHERE promo = ? AND (person = ? OR account = ?) ORDER BY at DESC, rowid DESC',
						promo.id,
						person,
						account!
					)
					.toArray()
			: [];
		// Only what this account got: the same mailbox may have another one.
		const own = mine.filter((row) => row.account === account).map(keptUse);
		const again = own.find(unfinished);
		if (again) return { ...promo, mine: again };
		if (mine.length >= settings.perPerson) return { ...promo, refusal: 'yours', mine: own[0] };
		const state = promoState(settings, promo.on, promo, now);
		if (state !== 'on') return { ...promo, refusal: state };
		const { used } = this.sql
			.exec<{ used: number }>('SELECT used FROM code WHERE code = ?', code)
			.one();
		const newcomer = mine.length === 0;
		const full =
			(settings.uses !== null && used >= settings.uses) ||
			(newcomer && settings.people !== null && promo.people >= settings.people);
		return full ? { ...promo, refusal: 'used-up' } : promo;
	}

	/**
	 * Uses the code for `person`, once the caller checked whatever else it asks of them. Its
	 * rewards read as `failed` until `settle` says what became of each. `choice` is the reward
	 * they picked. Asked again before that, it is the same use.
	 */
	async claim(
		code: string,
		person: PromoPerson,
		choice: number | undefined,
		now: number
	): Promise<Claimed> {
		const [found] = this.sql
			.exec<{ promo: string }>('SELECT promo FROM code WHERE code = ?', code)
			.toArray();
		if (!found) return { ok: false, refusal: 'unknown' };
		const who = await this.#scrambled(found.promo, person.mailbox);
		const owner = await this.#scrambled(found.promo, person.account);
		const promo = this.#promo(found.promo);
		if (!promo) return { ok: false, refusal: 'unknown' };
		const seen = this.#seen(promo, code, now, person.account, who);
		if (seen.refusal) return { ok: false, refusal: seen.refusal };
		const { gives, choose, tell, name } = promo.settings;
		if (seen.mine) return { ok: true, use: seen.mine, name, ranOut: false };
		if (choose && (choice === undefined || !gives[choice])) return { ok: false, refusal: 'choose' };
		const use: KeptUse = {
			id: randomToken(12),
			gives,
			results: gives.map((_, i) => (choose && i !== choice ? null : { state: 'failed' }))
		};
		this.sql.exec(
			`INSERT INTO used (id, promo, code, person, owner, account, at, gives, results)
			 VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
			use.id,
			promo.id,
			code,
			who,
			owner,
			person.account,
			now,
			JSON.stringify(use.gives),
			JSON.stringify(use.results)
		);
		this.sql.exec('UPDATE code SET used = used + 1 WHERE code = ?', code);
		const after = this.#promo(promo.id) as PromoSummary;
		const ranOut = tell && promoState(after.settings, true, after, now) === 'used-up';
		return { ok: true, use, name, ranOut };
	}

	async settle(use: string, results: KeptUse['results']): Promise<void> {
		this.sql.exec('UPDATE used SET results = ? WHERE id = ?', JSON.stringify(results), use);
	}

	/** What the account got from codes, for "Download my data": never an admin's name for one. */
	async usedBy(account: string): Promise<(KeptUse & { code: string; at: number })[]> {
		return this.sql
			.exec<UseRow & { code: string; settings: string }>(
				`SELECT used.*, settings FROM used JOIN promo ON promo.id = used.promo
				 WHERE account = ? ORDER BY at`,
				account
			)
			.toArray()
			.map((row) => {
				const { make } = JSON.parse(row.settings) as PromoSettings;
				const start = make.kind === 'separate' ? make.start : undefined;
				return { ...keptUse(row), code: shownCode(row.code, start), at: row.at };
			});
	}

	/** The account is deleted: its uses still count, for nobody in particular. */
	async forget(account: string): Promise<void> {
		this.sql.exec('DELETE FROM miss WHERE account = ?', account);
		const promos = this.sql.exec<{ promo: string }>('SELECT DISTINCT promo FROM used').toArray();
		for (const { promo } of promos) {
			const owner = await this.#scrambled(promo, account);
			this.sql.exec(
				`UPDATE used SET account = NULL, owner = '', person = ?, gives = '[]', results = '[]',
				   given = '[]' WHERE owner = ?`,
				`gone:${randomToken(9)}`,
				owner
			);
		}
	}

	/**
	 * Forgets wrong tries before today, who used a code before `before` and what they got, and all of a code nobody could use
	 * since. Until then the scrambled mailbox stays, as the code's limits count people by it.
	 */
	async dropBefore(before: number, now: number): Promise<void> {
		this.sql.exec('DELETE FROM miss WHERE day < ?', Math.floor(now / DAY_MS));
		this.sql.exec(
			`UPDATE used SET account = NULL, gives = '[]', results = '[]', given = '[]' WHERE at < ?`,
			before
		);
		for (const row of this.#rows()) {
			const { settings, on, used, people } = this.#summary(row);
			const { last } = this.sql
				.exec<{ last: number | null }>('SELECT MAX(at) AS last FROM used WHERE promo = ?', row.id)
				.one();
			const state = promoState(settings, on, { used, people } satisfies PromoCount, before);
			const over =
				state === 'ended' ||
				(state === 'off' && row.changed_at < before) ||
				(state === 'used-up' && (last ?? 0) < before);
			if (!over) continue;
			for (const table of ['used', 'code'])
				this.sql.exec(`DELETE FROM ${table} WHERE promo = ?`, row.id);
			this.sql.exec('DELETE FROM promo WHERE id = ?', row.id);
		}
	}
}

/** Characters of `PROMO_LETTERS`, each as likely as any other. */
function randomPart(length: number): string {
	return [...crypto.getRandomValues(new Uint8Array(length))]
		.map((byte) => PROMO_LETTERS[byte & 31])
		.join('');
}
