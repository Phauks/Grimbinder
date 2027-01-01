import { describe, expect, it } from 'vitest';
import {
	itemPath,
	type WorkshopList,
	type WorkshopPage
} from '../src/lib/core/workshop/workshop.ts';
import { MAX_PICTURE_BYTES, picturePath } from '../src/lib/core/workshop/workshop-pictures.ts';
import { FIRST_VERSION } from '../src/lib/core/workshop/workshop-version.ts';
import { ADMIN_EMAIL, Device, signedIn, testEnv } from './testing/client.ts';
import { pngOf, pngUrl as png } from './testing/png.ts';
import { publish, published } from './testing/publish.ts';

const pageOf = async (id: string, device = new Device()) =>
	((await (await device.get(itemPath(id))).json()) as WorkshopPage).item;
const kept = async (id: string) =>
	(await testEnv.WORKSHOP_FILES.list({ prefix: `pictures/${id}/` })).objects.length;
const show = (id: string, hash: string, device = new Device()) => device.get(picturePath(id, hash));

describe("an item's pictures", () => {
	it('show on its page, the logo in Search too, and load for anyone', async () => {
		const author = await signedIn('art@example.com', 'Art');
		const { id } = await published(author, {
			pictures: { logo: png('logo'), pictures: [png('one'), png('two')] }
		});
		const item = await pageOf(id);
		expect(item.pictures).toHaveLength(2);
		const list = (await (await new Device().get('/api/workshop/items')).json()) as WorkshopList;
		const listed = list.items.find((other) => other.id === id);
		expect(listed?.logo).toBe(item.logo);
		expect(listed?.pictures).toBeUndefined();

		const answer = await show(id, item.logo ?? '');
		expect(answer.headers.get('Content-Type')).toBe('image/png');
		expect(answer.headers.get('X-Content-Type-Options')).toBe('nosniff');
		expect(new Uint8Array(await answer.arrayBuffer())).toEqual(pngOf('logo'));
	});

	it('are kept once each, and go when a new version leaves them out', async () => {
		const author = await signedIn('once@example.com', 'Once');
		const { id } = await published(author, {
			pictures: { logo: png('same'), pictures: [png('same'), png('same'), png('other')] }
		});
		expect((await pageOf(id)).pictures).toHaveLength(2);
		expect(await kept(id)).toBe(2);

		// A new version that says nothing of pictures keeps them; one names those it has by hash.
		await published(author, { id });
		const { logo, pictures = [] } = await pageOf(id);
		expect(pictures).toHaveLength(2);
		await published(author, { id, pictures: { pictures: [pictures[1]] } });
		expect(await pageOf(id)).toMatchObject({ pictures: [pictures[1]] });
		expect((await pageOf(id)).logo).toBeUndefined();
		expect((await show(id, logo ?? '')).status).toBe(404);
		// Added again before its file is deleted, it is back.
		await published(author, { id, pictures: { logo: png('same'), pictures: [] } });
		expect((await show(id, logo ?? '')).status).toBe(200);
	});

	it('are kept without what a photo says of where it was taken', async () => {
		const author = await signedIn('photo@example.com', 'Photo');
		const clean = pngOf('beach');
		const size = 'GPS 18.46 N'.length;
		const said = `${String.fromCharCode(0, 0, 0, size)}tEXtGPS 18.46 N\0\0\0\0`;
		const text = String.fromCharCode(...clean.slice(0, 8)) + said;
		const sent = `data:image/png;base64,${btoa(text + String.fromCharCode(...clean.slice(8)))}`;
		const { id } = await published(author, { pictures: { pictures: [sent] } });
		const [hash] = (await pageOf(id)).pictures ?? [];
		const shown = await (await show(id, hash)).arrayBuffer();
		expect(new Uint8Array(shown)).toEqual(clean);
	});

	it('must be pictures, not too large, and the item’s own', async () => {
		const author = await signedIn('strictart@example.com', 'StrictArt');
		const send = (picture: string) => publish(author, { pictures: { pictures: [picture] } });
		for (const wrong of [
			'https://example.org/a.png',
			`data:image/svg+xml;base64,${btoa('<svg/>')}`,
			png('x'.repeat(MAX_PICTURE_BYTES + 100))
		]) {
			expect((await send(wrong)).status, wrong.slice(0, 30)).toBe(400);
		}
		for (const unread of [`data:image/png;base64,${btoa('<html>')}`, 'a'.repeat(64)]) {
			expect(await (await send(unread)).json()).toEqual({ ok: false, reason: 'picture' });
		}
	});

	it('of a beta wait for its release', async () => {
		const author = await signedIn('betaart@example.com', 'BetaArt');
		const { id } = await published(author, { pictures: { pictures: [png('old')] } });
		const before = (await pageOf(id)).pictures ?? [];
		await published(author, { id, beta: true, pictures: { pictures: [png('new')] } });
		expect((await pageOf(id)).pictures).toEqual(before);
		expect(await kept(id)).toBe(2);
		await author.post(itemPath(id, 'release'), { version: 2 * FIRST_VERSION });
		const after = (await pageOf(id)).pictures ?? [];
		expect(after).not.toEqual(before);
		expect((await show(id, after[0])).status).toBe(200);
		expect((await show(id, before[0])).status).toBe(404);
	});

	it('of a hidden item show only to who works on it and admins', async () => {
		const author = await signedIn('hiddenart@example.com', 'HiddenArt');
		const admin = await signedIn(ADMIN_EMAIL);
		const { id } = await published(author, { pictures: { pictures: [png('seen')] } });
		const hash = (await pageOf(id)).pictures?.[0] ?? '';
		await admin.post(itemPath(id, 'hide'), { hidden: true });
		expect((await show(id, hash)).status).toBe(404);
		expect((await show(id, hash, await signedIn('otherart@example.com'))).status).toBe(404);
		expect((await show(id, hash, author)).headers.get('Cache-Control')).toBe('private, no-store');
		expect((await show(id, hash, admin)).status).toBe(200);
		await author.post(itemPath(id, 'remove'), {});
		expect((await show(id, hash, admin)).status).toBe(404);
	});
});
