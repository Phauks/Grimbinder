/**
 * Prices, buying and refunds of Workshop items, and creators being paid: the part of
 * `/api/workshop` that asks the payment company (payments/sales.ts). What it answers is kept by
 * the Workshop object (workshop-sales.ts). A signed-in person only, never an API key.
 */
import type { SalesProvider } from '../src/lib/core/payments/sales-provider.ts';
import {
	ourShare,
	readPrice,
	SALES_NOTICES_API,
	SELLER_API,
	saleRefundUntil,
	type SalesPage
} from '../src/lib/core/payments/sales.ts';
import { readCappedText } from '../src/lib/core/sync/request-body.ts';
import type { ItemTarget, WorkshopMine } from '../src/lib/core/workshop/workshop.ts';
import { isAdult, type AccountEnv } from './account/objects.ts';
import { readBody } from './account/routes.ts';
import { fail, json } from './friends/routes.ts';
import { noStore } from './http.ts';
import { salesOpen, salesProviders, type SalesEnv } from './payments/sales.ts';
import type { WorkshopApi } from './workshop-api.ts';
import type { KeptSale, SalesHere } from './workshop-sales.ts';

export type SalesRoutesEnv = AccountEnv & SalesEnv & { PAYMENT_STARTS?: RateLimit };

/** More than any provider's notice; Stripe's are a few KB. */
const MAX_NOTICE_BYTES = 256_000;

const GONE = 'This is no longer in the Workshop.';
const NOT_OPEN = 'Selling is not open yet.';
const TOO_MANY = 'Too many tries. Wait a minute and try again.';
const NOT_ANSWERING = 'Payments are not answering. Try again in a minute.';

/** One request's look at the Workshop's sales. */
export class Sales {
	readonly #env: SalesRoutesEnv;
	readonly #store: WorkshopApi;
	readonly #providers: readonly SalesProvider[];
	/** Where new sales go; undefined while they are off. */
	readonly #open: SalesProvider | undefined;

	constructor(env: SalesRoutesEnv, url: URL, store: WorkshopApi) {
		this.#env = env;
		this.#store = store;
		this.#providers = salesProviders(env, url);
		this.#open = salesOpen(env, this.#providers);
	}

	/** What the Workshop object needs to know of it; undefined while sales are off. */
	get here(): SalesHere | undefined {
		return this.#open && { provider: this.#open.id, fees: this.#open.fees };
	}

	/** Whether `account` may set a price now, and why not. */
	async refusesPrice(account: string): Promise<Response | undefined> {
		if (!this.#open) return fail(403, NOT_OPEN);
		return this.#refusesAge(account);
	}

	async #refusesAge(account: string): Promise<Response | undefined> {
		return (await isAdult(this.#env, account))
			? undefined
			: fail(403, 'Say that you are 18 or over first.');
	}

	/** Brings what `account` was paying for up to date, as it comes back from the payment page. */
	async settle(account: string, item: string): Promise<void> {
		for (const provider of this.#providers) {
			try {
				const waiting = await this.#store.salesOf(
					account,
					item,
					provider.id,
					'waiting',
					Date.now()
				);
				for (const sale of waiting) await this.#look(provider, sale);
			} catch (error) {
				// The page still opens; the provider's notice brings it up to date later.
				console.error('sales:', error);
			}
		}
	}

	/** Reads a sale from its provider again and keeps what it is now. */
	async #look(provider: SalesProvider, { id, sellerId }: KeptSale): Promise<void> {
		const found = await provider.find(id, sellerId);
		if (!found) return;
		const stands = await this.#store.keepSale(provider.id, id, found);
		// Paid twice for the same item: the second goes straight back.
		if (!stands && found.paymentId) await provider.refund(found.paymentId, sellerId);
	}

	/** `mine` with whether they can be paid looked at again, while that was still being checked. */
	async fresh(account: string, mine: WorkshopMine): Promise<WorkshopMine> {
		const provider = this.#open;
		if (!provider || mine.selling?.seller !== 'checking') return mine;
		try {
			const sellerId = await this.#store.sellerAt(account, provider.id);
			if (!sellerId) return mine;
			const seller = await provider.seller(sellerId);
			await this.#store.keepSeller(provider.id, sellerId, seller);
			return { ...mine, selling: { ...mine.selling, seller } };
		} catch (error) {
			console.error('sales:', error);
			return mine;
		}
	}

	/** A provider says something changed; undefined for any other path. Its signature says who sent it. */
	async notice(request: Request, path: string): Promise<Response | undefined> {
		if (!path.startsWith(SALES_NOTICES_API)) return undefined;
		const provider = this.#providers.find(({ id }) => id === path.slice(SALES_NOTICES_API.length));
		if (!provider) return fail(404, 'Not found');
		if (request.method !== 'POST') return fail(405, 'Method not allowed');
		const body = await readCappedText(request, MAX_NOTICE_BYTES);
		if (body === undefined) return fail(413, 'Too large');
		try {
			const notice = await provider.readNotice(request.headers, body, Date.now());
			if (!notice.genuine) return fail(400, 'Not signed');
			const { saleId, paymentId, sellerId } = notice;
			const key = saleId ? { saleId } : paymentId ? { paymentId } : undefined;
			const sale = key && (await this.#store.sale(provider.id, key));
			if (sale) await this.#look(provider, sale);
			if (sellerId) {
				await this.#store.keepSeller(provider.id, sellerId, await provider.seller(sellerId));
			}
			return new Response(null, { status: 204, headers: noStore });
		} catch (error) {
			// It sends the notice again later.
			console.error('sales:', error);
			return fail(502, NOT_ANSWERING);
		}
	}

	/** What a signed-in person asks for; undefined for any other path. */
	async handle(
		request: Request,
		url: URL,
		target: ItemTarget | undefined,
		account: string,
		code: string | undefined
	): Promise<Response | undefined> {
		if (request.method !== 'POST') return undefined;
		try {
			if (url.pathname === SELLER_API) return await this.#sellerPage(url, account);
			if (target?.action === 'price') return await this.#price(request, target.id, account);
			if (target?.action === 'buy') return await this.#buy(url, target.id, account, code);
			if (target?.action === 'return') return await this.#return(target.id, account);
			return undefined;
		} catch (error) {
			console.error('sales:', error);
			return fail(502, NOT_ANSWERING);
		}
	}

	async #price(request: Request, id: string, account: string): Promise<Response> {
		const price = readPrice((await readBody(request))?.price);
		if (price === undefined) return fail(400, 'Choose one of the prices.');
		// Making it free is always possible.
		const refused = price === null ? undefined : await this.refusesPrice(account);
		if (refused) return refused;
		const result = await this.#store.setPrice(account, id, price, this.#open?.id ?? '');
		if (result === 'gone') return fail(404, GONE);
		if (result === 'not-for-sale') return fail(400, 'This has to be free.');
		return json({ ok: true });
	}

	async #tooMany(account: string): Promise<boolean> {
		const limit = this.#env.PAYMENT_STARTS;
		return limit !== undefined && !(await limit.limit({ key: account })).success;
	}

	async #sellerPage(url: URL, account: string): Promise<Response> {
		const provider = this.#open;
		if (!provider) return fail(403, NOT_OPEN);
		const refused = await this.#refusesAge(account);
		if (refused) return refused;
		if (await this.#tooMany(account)) return fail(429, TOO_MANY);
		const sellerId =
			(await this.#store.sellerAt(account, provider.id)) ??
			(await this.#store.addSeller(account, provider.id, await provider.addSeller(account)));
		// Fixed, so a link can't send anyone to another site afterwards.
		const page = await provider.sellerPage(sellerId, `${url.origin}/workshop/mine`);
		return json({ url: page } satisfies SalesPage);
	}

	async #buy(url: URL, id: string, account: string, code: string | undefined): Promise<Response> {
		const provider = this.#open;
		if (!provider) return fail(403, NOT_OPEN);
		const refused = await this.#refusesAge(account);
		if (refused) return refused;
		if (await this.#tooMany(account)) return fail(429, TOO_MANY);
		// One they have just paid for on another device is theirs already.
		await this.settle(account, id);
		const start = await this.#store.startSale(id, { account, code }, provider.id);
		if (!start.ok) {
			if (start.reason === 'gone') return fail(404, GONE);
			return fail(
				409,
				start.reason === 'have' ? 'You already have this.' : 'This is not on sale now.'
			);
		}
		const { sellerId, name, price: amount } = start;
		const returnTo = `${url.origin}/workshop/${id}`;
		const order = { sellerId, name, amount, share: ourShare(amount), returnTo };
		const sale = await provider.checkout(order);
		// Kept before they can pay: without it, nobody would know what the payment was for.
		await this.#store.addSale(
			account,
			id,
			{ provider: provider.id, id: sale.id, sellerId },
			amount,
			Date.now()
		);
		return json({ url: sale.url } satisfies SalesPage);
	}

	async #return(id: string, account: string): Promise<Response> {
		const now = Date.now();
		for (const provider of this.#providers) {
			const [sale] = await this.#store.salesOf(account, id, provider.id, 'paid', now);
			if (!sale) continue;
			// As the provider has it now: the creator may have sent it back already.
			const found = await provider.find(sale.id, sale.sellerId);
			if (!found) continue;
			if (found.state === 'paid') {
				if (
					!found.paymentId ||
					found.paidAt === undefined ||
					now >= saleRefundUntil(found.paidAt)
				) {
					return fail(409, 'The time for a refund is over.');
				}
				await provider.refund(found.paymentId, sale.sellerId);
			}
			await this.#store.keepSale(provider.id, sale.id, { ...found, state: 'returned' });
			return json({ ok: true });
		}
		return fail(404, 'You have not bought this.');
	}
}
