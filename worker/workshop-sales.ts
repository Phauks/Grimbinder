/**
 * What the Workshop object keeps of paid items (src/lib/core/payments/sales.ts): who can be paid,
 * and every purchase as its provider last had it. Talking to the provider is the app Worker's
 * (workshop-sales-routes.ts), which has its keys.
 */
import { DurableObject } from 'cloudflare:workers';
import type { PaymentFees } from '../src/lib/core/payments/covered-fees.ts';
import { isTestProvider } from '../src/lib/core/payments/payment-provider.ts';
import type { FoundSale } from '../src/lib/core/payments/sales-provider.ts';
import {
	mustBeFree,
	SALE_CURRENCY,
	saleCounts,
	saleRefundUntil,
	type ItemSales,
	type Purchase,
	type SaleState,
	type SellerInfo,
	type SellerState
} from '../src/lib/core/payments/sales.ts';
import { managesItem, type WorkshopRole } from '../src/lib/core/workshop/workshop-people.ts';
import type { WorkshopKind, WorkshopMine } from '../src/lib/core/workshop/workshop.ts';
import { toItem, type ItemRow } from './workshop-item.ts';
import { addedAs, itemPlace, teamPlace, worksAt } from './workshop-people.ts';
import type { Reader } from './workshop-share.ts';

/** The provider new sales go to on this site; left out while sales are off. */
export interface SalesHere {
	provider: string;
	fees: PaymentFees;
}

/** Its tables, made with the object's others. `paid` is what the buyer paid, tax included. */
export const SALES_TABLES = `
	CREATE TABLE IF NOT EXISTS seller (
		account TEXT NOT NULL,
		provider TEXT NOT NULL,
		seller TEXT NOT NULL,
		state TEXT NOT NULL,
		PRIMARY KEY (account, provider)
	);
	CREATE TABLE IF NOT EXISTS sale (
		provider TEXT NOT NULL,
		id TEXT NOT NULL,
		account TEXT NOT NULL,
		item TEXT NOT NULL,
		seller TEXT NOT NULL,
		payment TEXT,
		paid INTEGER NOT NULL,
		currency TEXT NOT NULL,
		state TEXT NOT NULL,
		started INTEGER NOT NULL,
		paid_at INTEGER,
		PRIMARY KEY (provider, id)
	);
	CREATE INDEX IF NOT EXISTS sale_account ON sale (account, item);
	CREATE INDEX IF NOT EXISTS sale_item ON sale (item);
	CREATE INDEX IF NOT EXISTS sale_payment ON sale (provider, payment);
`;

interface SaleRow extends Record<string, SqlStorageValue> {
	provider: string;
	id: string;
	account: string;
	item: string;
	seller: string;
	payment: string | null;
	paid: number;
	currency: string;
	state: SaleState;
	started: number;
	paid_at: number | null;
}

/** One sale, as the app Worker needs it to ask its provider. */
export interface KeptSale {
	provider: string;
	id: string;
	sellerId: string;
	paymentId?: string;
	paidAt?: number;
}

/** What to look a sale up by. */
export type SaleKey = { saleId: string } | { paymentId: string };

/** A purchase about to start, or why it can't. */
export type SaleStart =
	| { ok: true; sellerId: string; name: string; price: number }
	| { ok: false; reason: 'gone' | 'have' | 'closed' };

export type PriceResult = 'done' | 'gone' | 'not-for-sale';

/** How long a payment page can still be paid on (docs.stripe.com/api/checkout/sessions, `expires_at`). */
const PAGE_OPEN_MS = 24 * 60 * 60 * 1000;

const kept = (row: SaleRow): KeptSale => ({
	provider: row.provider,
	id: row.id,
	sellerId: row.seller,
	...(row.payment === null ? {} : { paymentId: row.payment }),
	...(row.paid_at === null ? {} : { paidAt: row.paid_at })
});

const purchase = (row: SaleRow): Purchase => ({
	paid: row.paid,
	currency: row.currency,
	paidAt: row.paid_at ?? row.started,
	refundUntil: saleRefundUntil(row.paid_at ?? row.started)
});

/** The Workshop object's rows and the sales of its items; `Workshop` (workshop.ts) adds the rest. */
export abstract class WorkshopSales extends DurableObject {
	protected readonly sql: SqlStorage;

	constructor(ctx: DurableObjectState, env: Cloudflare.Env) {
		super(ctx, env);
		this.sql = ctx.storage.sql;
	}

	protected row(id: string): ItemRow | undefined {
		return this.sql.exec<ItemRow>('SELECT * FROM item WHERE id = ?', id).toArray()[0];
	}

	/** What `account` is to an item; undefined for anyone who doesn't work on it. */
	protected role(row: ItemRow, account: string | undefined): WorkshopRole | undefined {
		if (account === undefined) return undefined;
		if (row.author === account) return 'owner';
		if (worksAt(this.sql, teamPlace(row.author), account)) return 'member';
		return worksAt(this.sql, itemPlace(row.id), account) ? 'collaborator' : undefined;
	}

	/** The account's standing purchase of an item. */
	private bought(row: ItemRow, account: string | undefined): SaleRow | undefined {
		if (account === undefined || row.price_by === null) return undefined;
		return this.sql
			.exec<SaleRow>(
				`SELECT * FROM sale WHERE account = ? AND item = ? AND state = 'paid'`,
				account,
				row.id
			)
			.toArray()
			.find(({ provider }) => saleCounts(provider, row.price_by ?? ''));
	}

	/** Whether an item taken down is still there for `account`, who bought it. */
	protected keeps(row: ItemRow, account: string | undefined): boolean {
		return this.bought(row, account) !== undefined;
	}

	/**
	 * Whether `reader` has to buy an item before downloading it: anyone but those who work on it
	 * or were added to it, have its beta code or bought it.
	 */
	protected mustBuy(row: ItemRow, { account, code, admin }: Reader): boolean {
		if (row.price === null || admin) return false;
		if (code !== undefined && row.beta_code === code) return false;
		if (account === undefined) return true;
		if (this.role(row, account) || addedAs(this.sql, itemPlace(row.id), account)) return false;
		return !this.keeps(row, account);
	}

	private sellerOf(account: string, provider: string): SellerState {
		return this.seller(account, provider)?.state ?? 'none';
	}

	private seller(account: string, provider: string) {
		return this.sql
			.exec<{ seller: string; state: SellerState }>(
				'SELECT seller, state FROM seller WHERE account = ? AND provider = ?',
				account,
				provider
			)
			.toArray()[0];
	}

	protected sellerInfo(account: string, here: SalesHere): SellerInfo {
		return { seller: this.sellerOf(account, here.provider), fees: here.fees };
	}

	/** Whether it can be bought through `provider` now. */
	private onSale(row: ItemRow, provider: string): boolean {
		return (
			row.price !== null &&
			row.hidden === 0 &&
			row.withdrawn === 0 &&
			saleCounts(provider, row.price_by ?? '') &&
			this.sellerOf(row.author, provider) === 'ready'
		);
	}

	/** What an item's page says about its price; undefined when there is nothing to say. */
	protected itemSales(
		row: ItemRow,
		needs: readonly ItemRow[],
		reader: Reader,
		here: SalesHere | undefined
	): ItemSales | undefined {
		// A beta code opens the item it was entered for alone.
		const toBuy = [
			...(this.mustBuy(row, reader) ? [row] : []),
			...needs.filter((need) => this.mustBuy(need, { ...reader, code: undefined }))
		].map(({ id }) => id);
		const bought = this.bought(row, reader.account);
		const manage = here && managesItem(this.role(row, reader.account));
		if (!toBuy.length && !bought && !manage) return undefined;
		return {
			toBuy,
			open: here !== undefined && this.onSale(row, here.provider),
			...(bought ? { bought: purchase(bought) } : {}),
			...(manage ? { manage: this.sellerInfo(row.author, here) } : {})
		};
	}

	/** What an account bought and still has, newest first; a sandbox's only where it is used. */
	protected boughtBy(account: string, here: SalesHere | undefined): WorkshopMine['bought'] {
		return this.sql
			.exec<SaleRow>(
				`SELECT * FROM sale WHERE account = ? AND state = 'paid' ORDER BY paid_at DESC`,
				account
			)
			.toArray()
			.filter(({ provider }) => !isTestProvider(provider) || provider === here?.provider)
			.flatMap((sale) => {
				const row = this.row(sale.item);
				return row ? [{ item: toItem(row), purchase: purchase(sale) }] : [];
			});
	}

	/** Whether what it is, or something it needs, may not have a price. */
	protected notForSale(kind: WorkshopKind, game: string | null, needs: readonly string[]): boolean {
		if (mustBeFree(kind, game ?? undefined)) return true;
		return needs.some((need) => {
			const row = this.row(need);
			// A free script or connector beside it stays free; one for a game nobody may sell for doesn't.
			return row && mustBeFree(row.kind as WorkshopKind, row.game ?? undefined) === 'game';
		});
	}

	/** Sets what an item costs from now on, in cents, for whoever manages it; null for free. */
	async setPrice(
		account: string,
		id: string,
		price: number | null,
		provider: string
	): Promise<PriceResult> {
		const row = this.row(id);
		if (!row || row.withdrawn === 1 || !managesItem(this.role(row, account))) return 'gone';
		if (
			price !== null &&
			this.notForSale(row.kind as WorkshopKind, row.game, JSON.parse(row.needs))
		) {
			return 'not-for-sale';
		}
		this.writePrice(id, price, provider);
		return 'done';
	}

	/** `price_by` stays once an item is free, so what was bought before still counts. */
	protected writePrice(id: string, price: number | null, provider: string): void {
		this.sql.exec(
			'UPDATE item SET price = ?1, price_by = CASE WHEN ?1 IS NULL THEN price_by ELSE ?2 END WHERE id = ?3',
			price,
			provider,
			id
		);
	}

	/** Whether `reader` can buy an item through `provider` now, and from whom at what price. */
	async startSale(id: string, reader: Reader, provider: string): Promise<SaleStart> {
		const row = this.row(id);
		if (!row || !(await this.opens(id, reader))) return { ok: false, reason: 'gone' };
		if (!this.mustBuy(row, reader)) return { ok: false, reason: 'have' };
		const seller = this.seller(row.author, provider);
		if (!seller || row.price === null || !this.onSale(row, provider)) {
			return { ok: false, reason: 'closed' };
		}
		return { ok: true, sellerId: seller.seller, name: row.name, price: row.price };
	}

	abstract opens(id: string, reader: Reader): Promise<boolean>;

	/** Keeps a purchase whose payment page was just made. */
	async addSale(
		account: string,
		item: string,
		sale: KeptSale,
		price: number,
		now: number
	): Promise<void> {
		this.sql.exec(
			`INSERT INTO sale (provider, id, account, item, seller, paid, currency, state, started)
				VALUES (?, ?, ?, ?, ?, ?, ?, 'waiting', ?)`,
			sale.provider,
			sale.id,
			account,
			item,
			sale.sellerId,
			price,
			SALE_CURRENCY,
			now
		);
	}

	/** The sale a provider's notice is about. */
	async sale(provider: string, key: SaleKey): Promise<KeptSale | undefined> {
		const [column, value] = 'saleId' in key ? ['id', key.saleId] : ['payment', key.paymentId];
		const row = this.sql
			.exec<SaleRow>(`SELECT * FROM sale WHERE provider = ? AND ${column} = ?`, provider, value)
			.toArray()[0];
		return row && kept(row);
	}

	/** An account's sales of an item through `provider` that stand, or could still be paid. */
	async salesOf(
		account: string,
		item: string,
		provider: string,
		state: 'waiting' | 'paid',
		now: number
	): Promise<KeptSale[]> {
		return this.sql
			.exec<SaleRow>(
				`SELECT * FROM sale WHERE account = ? AND item = ? AND provider = ? AND state = ?
					ORDER BY started DESC`,
				account,
				item,
				provider,
				state
			)
			.toArray()
			.filter((row) => state === 'paid' || row.started > now - PAGE_OPEN_MS)
			.map(kept);
	}

	/**
	 * Keeps what the provider says a sale is now. False when it is a second payment for what the
	 * account has already (two payment pages open at once), which has to go back.
	 */
	async keepSale(provider: string, id: string, found: FoundSale): Promise<boolean> {
		const twice =
			found.state === 'paid' &&
			this.sql
				.exec(
					`SELECT 1 FROM sale AS other JOIN sale USING (account, item, provider)
						WHERE sale.provider = ? AND sale.id = ? AND other.id <> sale.id AND other.state = 'paid'`,
					provider,
					id
				)
				.toArray().length > 0;
		this.sql.exec(
			`UPDATE sale SET state = ?, payment = COALESCE(?, payment), paid = ?,
				currency = ?, paid_at = COALESCE(?, paid_at) WHERE provider = ? AND id = ?`,
			twice ? 'returned' : found.state,
			found.paymentId ?? null,
			found.paid,
			found.currency,
			found.paidAt ?? null,
			provider,
			id
		);
		return !twice;
	}

	/** An account's own id at a provider, once it started being paid through it. */
	async sellerAt(account: string, provider: string): Promise<string | undefined> {
		return this.seller(account, provider)?.seller;
	}

	/** Keeps the account's id at a provider; the first one stands if two came at once. */
	async addSeller(account: string, provider: string, sellerId: string): Promise<string> {
		this.sql.exec(
			`INSERT OR IGNORE INTO seller (account, provider, seller, state) VALUES (?, ?, ?, 'checking')`,
			account,
			provider,
			sellerId
		);
		return this.seller(account, provider)?.seller ?? sellerId;
	}

	/** Keeps whether the provider pays this seller now. */
	async keepSeller(provider: string, sellerId: string, state: SellerState): Promise<void> {
		this.sql.exec(
			'UPDATE seller SET state = ? WHERE provider = ? AND seller = ?',
			state,
			provider,
			sellerId
		);
	}

	/**
	 * Whether somebody has bought an item, or is on its payment page: taking it down then only
	 * ends its sale, since what was paid for stays theirs.
	 */
	protected sold(id: string, now: number): boolean {
		return (
			this.sql
				.exec(
					`SELECT 1 FROM sale WHERE item = ? AND (state = 'paid' OR (state = 'waiting' AND started > ?))`,
					id,
					now - PAGE_OPEN_MS
				)
				.toArray().length > 0
		);
	}

	/** A deleted account: its purchases go, and it is no longer paid. What it sold stays its buyers'. */
	protected forgetSales(account: string): void {
		this.sql.exec('DELETE FROM sale WHERE account = ?', account);
		this.sql.exec('DELETE FROM seller WHERE account = ?', account);
	}
}
