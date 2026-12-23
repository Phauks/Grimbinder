/**
 * Creators' sales with no money and no other company, for local runs and tests, as
 * `practice.ts` is for subscriptions: a seller is ready as soon as they ask, and paying always
 * works at once.
 */
import { BOUGHT_HASH, type SellerState } from '../../../src/lib/core/payments/sales.ts';
import type {
	FoundSale,
	SaleNotice,
	SaleOrder,
	SalesProvider
} from '../../../src/lib/core/payments/sales-provider.ts';

export class PracticeSales implements SalesProvider {
	readonly id = 'practice-test';
	readonly fees = { rate: 0.029, fixed: 30 };
	/** By its payment too, which has the sale's own id. */
	readonly #sold = new Map<string, FoundSale & { sellerId: string }>();

	async addSeller(accountId: string): Promise<string> {
		return `practice-${accountId}`;
	}

	async sellerPage(_sellerId: string, returnTo: string): Promise<string> {
		return returnTo;
	}

	async seller(): Promise<SellerState> {
		return 'ready';
	}

	async checkout({ sellerId, amount, returnTo }: SaleOrder): Promise<{ id: string; url: string }> {
		const id = crypto.randomUUID();
		this.#sold.set(id, {
			sellerId,
			state: 'paid',
			paidAt: Date.now(),
			paid: amount,
			currency: 'USD',
			paymentId: id
		});
		return { id, url: `${returnTo}${BOUGHT_HASH}/${id}` };
	}

	async find(saleId: string, sellerId: string): Promise<FoundSale | undefined> {
		const sold = this.#sold.get(saleId);
		if (sold?.sellerId !== sellerId) return undefined;
		const { state, paidAt, paid, currency, paymentId } = sold;
		return { state, paidAt, paid, currency, paymentId };
	}

	async refund(paymentId: string, sellerId: string): Promise<void> {
		const sold = this.#sold.get(paymentId);
		if (sold?.sellerId === sellerId) sold.state = 'returned';
	}

	/** `{ saleId?, sellerId?, state? }`, "signed" with a header; a state is what happened to it. */
	async readNotice(headers: Headers, body: string): Promise<SaleNotice> {
		if (headers.get('Practice-Signature') !== 'practice') return { genuine: false };
		const { saleId, sellerId, state } = JSON.parse(body) as {
			saleId?: string;
			sellerId?: string;
			state?: FoundSale['state'];
		};
		const sold = saleId && this.#sold.get(saleId);
		if (sold && state) sold.state = state;
		return { genuine: true, saleId, sellerId };
	}
}
