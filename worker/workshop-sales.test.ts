import { describe, expect, it } from 'vitest';
import { SALES_NOTICES_API, SELLER_API, type SalesPage } from '../src/lib/core/payments/sales.ts';
import {
	DELETED_AUTHOR,
	itemPath,
	type WorkshopAction,
	type WorkshopDownload,
	type WorkshopList,
	type WorkshopMine,
	type WorkshopPage
} from '../src/lib/core/workshop/workshop.ts';
import { ADMIN_EMAIL, Device, signedIn, SITE, testEnv } from './testing/client.ts';
import { publish, published } from './testing/publish.ts';
import { handleWorkshop } from './workshop-routes.ts';

const GAME = {
	kind: 'game',
	name: 'Hidden Wolves',
	game: undefined,
	file: {
		id: 'hidden-wolves',
		name: 'Hidden Wolves',
		game: { day: { kind: 'majority', votes: 'together' } }
	}
};

const adult = async (email: string, name?: string) => {
	const device = await signedIn(email, name);
	expect((await device.put('/api/account/adult', { adult: true })).status).toBe(200);
	return device;
};
const ask = (device: Device, id: string, action: WorkshopAction, body?: unknown) =>
	device.post(itemPath(id, action), body);
const pageOf = async (device: Device, id: string) =>
	(await (await device.get(itemPath(id))).json()) as WorkshopPage;
const mineOf = async (device: Device) =>
	(await (await device.get('/api/workshop/mine')).json()) as WorkshopMine;
const listed = async () =>
	((await (await new Device().get('/api/workshop/items')).json()) as WorkshopList).items;

/** A creator who can be paid, with a $5 game. */
async function shop(name: string) {
	const seller = await adult(`${name.toLowerCase()}@example.com`, name);
	expect((await seller.post(SELLER_API)).status).toBe(200);
	// Where the payment company sends them back to, which looks whether they can be paid now.
	await mineOf(seller);
	const { id } = await published(seller, { ...GAME, price: 500 });
	return { seller, id };
}

/** Buys an item. The practice company is paid at once, so opening its page again shows it. */
async function buy(buyer: Device, id: string): Promise<string> {
	const answer = await ask(buyer, id, 'buy');
	expect(answer.status).toBe(200);
	const { url } = (await answer.json()) as SalesPage;
	await pageOf(buyer, id);
	return url.split('#bought/')[1];
}

const notice = (body: unknown, headers = { 'Practice-Signature': 'practice' }) =>
	new Device().post(`${SALES_NOTICES_API}practice-test`, body, headers);

let buyers = 0;
const newBuyer = () => adult(`buyer-${++buyers}@example.com`);

describe('a price', () => {
	it('is set by whoever manages the item, from the ones on offer', async () => {
		const { seller, id } = await shop('Pricer');
		expect((await listed()).find((item) => item.id === id)?.price).toBe(500);
		expect((await ask(await newBuyer(), id, 'price', { price: 100 })).status).toBe(404);
		expect((await ask(seller, id, 'price', { price: 123 })).status).toBe(400);
		expect((await ask(seller, id, 'price', { price: null })).status).toBe(200);
		expect((await listed()).find((item) => item.id === id)).not.toHaveProperty('price');
		expect((await ask(new Device(), id, 'download')).status).toBe(200);
	});

	it('needs someone of 18, and is never set by an API key', async () => {
		const young = await signedIn('young@example.com', 'Young');
		expect((await publish(young, { ...GAME, price: 500 })).status).toBe(403);
		const { id } = await published(young, GAME);
		expect((await ask(young, id, 'price', { price: 500 })).status).toBe(403);
		expect((await young.post(SELLER_API)).status).toBe(403);
		expect((await ask(young, id, 'buy')).status).toBe(403);
	});

	it('is refused on what is made for Clocktower, or needs it', async () => {
		const maker = await adult('maker@example.com', 'Maker');
		const refused = { ok: false, reason: 'not-for-sale' };
		expect(await (await publish(maker, { price: 500 })).json()).toEqual(refused);
		const script = await published(maker);
		expect((await ask(maker, script.id, 'price', { price: 500 })).status).toBe(400);
		const game = await published(maker, GAME);
		const needing = {
			...GAME,
			kind: 'special-rule',
			game: game.id,
			needs: [script.id],
			price: 500,
			file: {
				kind: 'special-rule',
				format: 2,
				id: 'silent-wolves',
				name: 'Silent Wolves',
				games: [{ id: 'botc', version: 1 }],
				sources: [],
				setup: { text: ['Wolves may not speak on the first day.'] }
			}
		};
		expect(await (await publish(maker, needing)).json()).toEqual(refused);
		expect((await published(maker, { ...needing, needs: [game.id] })).ok).toBe(true);
	});

	it('is not on sale until its owner can be paid', async () => {
		const maker = await adult('unpaid@example.com', 'Unpaid');
		const { id } = await published(maker, { ...GAME, price: 500 });
		const buyer = await newBuyer();
		expect((await pageOf(buyer, id)).sales).toEqual({ toBuy: [id], open: false });
		expect((await ask(buyer, id, 'buy')).status).toBe(409);
		expect((await mineOf(maker)).selling?.seller).toBe('none');
		await maker.post(SELLER_API);
		// Looked at again on My items, as the creator comes back from signing up.
		expect((await mineOf(maker)).selling?.seller).toBe('ready');
		expect((await pageOf(buyer, id)).sales?.open).toBe(true);
	});
});

describe('buying', () => {
	it('opens the item to its buyer alone, new versions too', async () => {
		const { seller, id } = await shop('Seller');
		const buyer = await newBuyer();
		const other = await newBuyer();
		for (const device of [buyer, new Device()]) {
			expect((await ask(device, id, 'download')).status).toBe(402);
			expect((await device.get(itemPath(id, 'file'))).status).toBe(402);
			expect((await pageOf(device, id)).sales?.toBuy).toEqual([id]);
		}
		await buy(buyer, id);
		expect((await pageOf(buyer, id)).sales).toMatchObject({
			toBuy: [],
			bought: { paid: 500, currency: 'USD' }
		});
		const got = (await (await ask(buyer, id, 'download')).json()) as WorkshopDownload;
		expect(got).toMatchObject({ version: 1, limited: true, paid: true });
		await published(seller, { ...GAME, id });
		expect(((await (await ask(buyer, id, 'download')).json()) as WorkshopDownload).version).toBe(2);
		expect((await ask(other, id, 'download')).status).toBe(402);
		expect((await ask(buyer, id, 'buy')).status).toBe(409);
		expect((await mineOf(buyer)).bought.map(({ item }) => item.id)).toEqual([id]);
		expect((await ask(seller, id, 'download')).status).toBe(200);
	});

	it('needs an account, and what an item needs is bought on its own', async () => {
		const { seller, id } = await shop('Needed');
		const outer = await published(seller, { ...GAME, name: 'Outer', needs: [id] });
		expect((await ask(new Device(), id, 'buy')).status).toBe(401);
		expect((await pageOf(await newBuyer(), outer.id)).sales).toMatchObject({ toBuy: [id] });
		expect((await ask(new Device(), outer.id, 'download')).status).toBe(200);
	});

	it('sends a second payment for the same item straight back', async () => {
		const { id } = await shop('Twice');
		const buyer = await newBuyer();
		const pages = [await ask(buyer, id, 'buy')];
		const store = testEnv.WORKSHOPS.get(testEnv.WORKSHOPS.idFromName('all'));
		// Two payment pages open at once: the second was asked for before the first was paid.
		const first = ((await pages[0].json()) as SalesPage).url.split('#bought/')[1];
		const now = Date.now();
		await store.addSale(
			buyer.id,
			id,
			{ provider: 'practice-test', id: 'other-page', sellerId: 'someone' },
			500,
			now
		);
		const paid = {
			state: 'paid' as const,
			paidAt: now,
			paid: 500,
			currency: 'USD',
			paymentId: 'x'
		};
		expect(await store.keepSale('practice-test', 'other-page', paid)).toBe(true);
		expect(await store.keepSale('practice-test', first, { ...paid, paymentId: first })).toBe(false);
		expect((await mineOf(buyer)).bought).toHaveLength(1);
	});
});

describe('a refund', () => {
	it('gives it all back within 14 days, and ends the download', async () => {
		const { id } = await shop('Refunder');
		const buyer = await newBuyer();
		await buy(buyer, id);
		expect((await ask(await newBuyer(), id, 'return')).status).toBe(404);
		expect((await ask(buyer, id, 'return')).status).toBe(200);
		expect((await ask(buyer, id, 'download')).status).toBe(402);
		expect((await mineOf(buyer)).bought).toEqual([]);
		expect((await ask(buyer, id, 'return')).status).toBe(404);
		// It can be bought again.
		await buy(buyer, id);
		expect((await ask(buyer, id, 'download')).status).toBe(200);
	});

	it("made by the creator, or a dispute at the buyer's bank, counts once we are told", async () => {
		const { id } = await shop('Told');
		const buyer = await newBuyer();
		const saleId = await buy(buyer, id);
		expect((await notice({ saleId, state: 'returned' }, {} as never)).status).toBe(400);
		expect((await ask(buyer, id, 'download')).status).toBe(200);
		expect((await notice({ saleId, state: 'returned' })).status).toBe(204);
		expect((await ask(buyer, id, 'download')).status).toBe(402);
		expect((await notice({ saleId: 'nobody' })).status).toBe(204);
	});
});

describe('taking down an item somebody bought', () => {
	it('by its owner ends its sale, and its buyer keeps it', async () => {
		const { seller, id } = await shop('Closer');
		const buyer = await newBuyer();
		await buy(buyer, id);
		expect((await ask(seller, id, 'remove')).status).toBe(200);
		expect((await listed()).some((item) => item.id === id)).toBe(false);
		expect((await mineOf(seller)).published).toEqual([]);
		expect((await seller.get(itemPath(id))).status).toBe(404);
		expect((await new Device().get(itemPath(id))).status).toBe(404);
		expect((await ask(buyer, id, 'download')).status).toBe(200);
		expect((await ask(buyer, id, 'return')).status).toBe(200);
		expect((await ask(buyer, id, 'download')).status).toBe(404);
	});

	it('by an admin stops every download, and leaves the refund', async () => {
		const { id } = await shop('Banned');
		const buyer = await newBuyer();
		await buy(buyer, id);
		const admin = await signedIn(ADMIN_EMAIL);
		expect((await admin.get(itemPath(id, 'file'))).status).toBe(200);
		expect((await ask(admin, id, 'remove')).status).toBe(200);
		expect((await ask(buyer, id, 'download')).status).toBe(404);
		expect((await mineOf(buyer)).bought).toHaveLength(1);
		expect((await ask(buyer, id, 'return')).status).toBe(200);
	});

	it('happens when its owner deletes their account, and a refund still works', async () => {
		const { seller, id } = await shop('Goer');
		const buyer = await newBuyer();
		await buy(buyer, id);
		expect((await seller.delete('/api/account')).status).toBe(200);
		expect((await pageOf(buyer, id)).item.author).toBe(DELETED_AUTHOR);
		expect((await ask(buyer, id, 'download')).status).toBe(200);
		expect((await ask(buyer, id, 'return')).status).toBe(200);
	});

	it('leaves nothing when nobody bought it', async () => {
		const { seller, id } = await shop('Unsold');
		expect((await ask(seller, id, 'remove')).status).toBe(200);
		const admin = await signedIn(ADMIN_EMAIL);
		expect((await admin.get(itemPath(id))).status).toBe(404);
	});
});

describe('while sales are off, as on every deployed site', () => {
	/** The same Workshop, from a site whose settings name nobody to sell through. */
	const off = async (device: Device, path: string, body?: unknown) => {
		const url = new URL(path, SITE);
		const request = new Request(url, {
			method: body === undefined ? 'GET' : 'POST',
			headers: {
				...(body === undefined ? {} : { Origin: SITE, 'Content-Type': 'application/json' }),
				...(device.cookie ? { Cookie: device.cookie } : {})
			},
			...(body === undefined ? {} : { body: JSON.stringify(body) })
		});
		return (await handleWorkshop(request, { ...testEnv, WORKSHOP_SALES: undefined }, url))!;
	};

	it('nothing can be priced or bought, and nothing about prices shows', async () => {
		const maker = await adult('off@example.com', 'Off');
		const { id } = await published(maker, GAME);
		expect((await off(maker, itemPath(id, 'price'), { price: 500 })).status).toBe(403);
		expect((await off(maker, SELLER_API, {})).status).toBe(403);
		expect((await off(maker, itemPath(id, 'buy'), {})).status).toBe(403);
		expect((await off(maker, `${SALES_NOTICES_API}practice-test`, {})).status).toBe(404);
		expect(await (await off(maker, itemPath(id))).json()).not.toHaveProperty('sales');
		expect(await (await off(maker, '/api/workshop/mine')).json()).not.toHaveProperty('selling');
		expect((await off(new Device(), itemPath(id, 'download'), {})).status).toBe(200);
	});

	it('an item priced in pretend money on a preview is not listed', async () => {
		const { id } = await shop('Preview');
		expect((await listed()).some((item) => item.id === id)).toBe(true);
		const { items } = (await (
			await off(new Device(), '/api/workshop/items')
		).json()) as WorkshopList;
		expect(items.some((item) => item.id === id)).toBe(false);
	});
});
