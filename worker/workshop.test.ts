import { runDurableObjectAlarm } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COPY_KEPT_MS } from '../src/lib/features/account/admin-copies-protocol.ts';
import {
	itemPath,
	KEPT_FILES,
	workshopChecksum,
	type WorkshopDownload,
	type WorkshopList,
	type WorkshopPage
} from '../src/lib/core/workshop/workshop.ts';
import { issuePath } from '../src/lib/core/workshop/workshop-issues.ts';
import type { WorkshopWritten } from './workshop-api.ts';
import { ADMIN_EMAIL, Device, signedIn, testEnv } from './testing/client.ts';
import { publish, published } from './testing/publish.ts';

const ITEMS = '/api/workshop/items';

const listed = async (device = new Device()) =>
	((await (await device.get(ITEMS)).json()) as WorkshopList).items.map((item) => item.id);

const download = (id: string, version?: number) =>
	new Device().post(itemPath(id, 'download', version));

const files = async (id: string) =>
	(await testEnv.WORKSHOP_FILES.list({ prefix: `items/${id}/` })).objects.length;

afterEach(() => vi.useRealTimers());

describe('publishing', () => {
	it('puts an item in Search that anyone can download, by its author name', async () => {
		const author = await signedIn('author@example.com', 'Author');
		const { id } = await published(author);
		const { item } = (await (await new Device().get(`${ITEMS}/${id}`)).json()) as WorkshopPage;
		expect(item).toMatchObject({ author: 'Author', version: 1, downloads: 0 });
		expect(JSON.stringify(item)).not.toMatch(/author@example|\baccount/);
		const got = (await (await download(id)).json()) as WorkshopDownload;
		expect(got.file).toEqual([{ id: '_meta', name: 'Mine' }, 'imp', 'chef']);
		expect(await workshopChecksum(got.file, undefined)).toBe(got.checksum);
	});

	it('needs an account with a username', async () => {
		expect((await publish(new Device())).status).toBe(401);
		expect((await publish(await signedIn('nameless@example.com'))).status).toBe(409);
	});

	it('refuses a file that changed on the way, or that the app would refuse', async () => {
		const author = await signedIn('strict@example.com', 'Strict');
		const changed = await publish(author, { checksum: await workshopChecksum(['imp'], undefined) });
		expect(changed.status).toBe(400);
		expect((await publish(author, { file: [{ id: '_meta', name: 5 }, 7] })).status).toBe(400);
		expect(await listed()).not.toContain('Strict');
	});

	it('takes a new version from its author alone', async () => {
		const author = await signedIn('versions@example.com', 'Versions');
		const { id } = await published(author);
		const other = await signedIn('thief@example.com', 'Thief');
		expect(await (await publish(other, { id })).json()).toEqual({ ok: false, reason: 'not-yours' });
		expect(await published(author, { id })).toEqual({ ok: true, id, version: 2 });
	});

	it(`keeps the files of the newest ${KEPT_FILES} versions`, async () => {
		const { id: account } = await signedIn('many@example.com', 'Many');
		const store = testEnv.WORKSHOPS.get(testEnv.WORKSHOPS.idFromName('all'));
		const file = ['imp'];
		const item = {
			kind: 'script' as const,
			name: 'Many versions',
			about: '',
			game: 'botc',
			tags: [],
			notes: '',
			listed: true,
			needs: [],
			file,
			checksum: await workshopChecksum(file, undefined)
		};
		const first = await store.publish(account, 'Many', item, Date.now());
		if (!first.ok) throw new Error(first.reason);
		for (let i = 0; i < KEPT_FILES; i++) {
			await store.publish(account, 'Many', { ...item, id: first.id }, Date.now());
		}
		expect((await download(first.id, 1)).status).toBe(404);
		expect((await download(first.id, 2)).status).toBe(200);
	});
});

describe('taking an item down', () => {
	it('is for its author and admins', async () => {
		const author = await signedIn('down@example.com', 'Down');
		const first = await published(author);
		const second = await published(author);
		const other = await signedIn('other@example.com', 'Other');
		expect((await other.post(`${ITEMS}/${first.id}/remove`)).status).toBe(404);
		expect((await author.post(`${ITEMS}/${first.id}/remove`)).status).toBe(200);
		expect((await download(first.id)).status).toBe(404);
		const admin = await signedIn(ADMIN_EMAIL);
		expect((await admin.post(`${ITEMS}/${second.id}/remove`)).status).toBe(200);
		expect(await listed()).not.toContain(second.id);
	});

	it('keeps its files 30 days for a copy to need, then deletes them', async () => {
		const author = await signedIn('files@example.com', 'Files');
		const { id } = await published(author);
		const kept = await published(author);
		await author.post(`${ITEMS}/${id}/remove`);
		expect(await files(id)).toBe(1);
		const store = testEnv.WORKSHOPS.get(testEnv.WORKSHOPS.idFromName('all'));
		await runDurableObjectAlarm(store);
		expect(await files(id)).toBe(1);
		vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + COPY_KEPT_MS + 1000 });
		expect(await runDurableObjectAlarm(store)).toBe(true);
		expect(await files(id)).toBe(0);
		expect(await files(kept.id)).toBe(1);
	});

	it('hidden by an admin, it shows to its author alone and downloads for nobody', async () => {
		const author = await signedIn('hidden@example.com', 'Hidden');
		const { id } = await published(author);
		expect((await author.post(`${ITEMS}/${id}/hide`, { hidden: true })).status).toBe(404);
		const admin = await signedIn(ADMIN_EMAIL);
		expect((await admin.post(`${ITEMS}/${id}/hide`, { hidden: true })).status).toBe(200);
		expect(await listed()).not.toContain(id);
		expect((await new Device().get(`${ITEMS}/${id}`)).status).toBe(404);
		expect((await author.get(`${ITEMS}/${id}`)).status).toBe(200);
		expect((await download(id)).status).toBe(404);
		expect((await author.get(`${ITEMS}/${id}/file`)).status).toBe(404);
	});

	it('happens to every item and favourite of a deleted account', async () => {
		const author = await signedIn('leaver@example.com', 'Leaver');
		const { id } = await published(author);
		const keeper = await signedIn('keeper@example.com', 'Keeper');
		const kept = await published(keeper);
		await author.post(`${ITEMS}/${kept.id}/favourite`, { on: true });
		expect((await author.delete('/api/account')).status).toBe(200);
		expect(await listed()).not.toContain(id);
		const page = (await (await keeper.get(`${ITEMS}/${kept.id}`)).json()) as WorkshopPage;
		expect(page.item.favourites).toBe(0);
	});
});

describe('reviews and issues', () => {
	it('what someone wrote is in their copy of their data, and goes with their account', async () => {
		const author = await signedIn('reviewed@example.com', 'Reviewed');
		const reader = await signedIn('reader@example.com', 'Reader');
		const { id } = await published(author);
		await reader.post(itemPath(id, 'review'), { recommend: false, text: 'Too short', version: 1 });
		await reader.post(issuePath(id), { title: 'Typo', text: 'In the name', version: 1 });
		await reader.post(issuePath(id, 1, 'reply'), { text: 'And the notes' });

		const mine = (await (await reader.get('/api/account/export')).json()) as {
			workshop: WorkshopWritten;
		};
		expect(mine.workshop.reviews).toMatchObject([{ item: id, text: 'Too short' }]);
		expect(mine.workshop.issues).toMatchObject([
			{ item: id, issue: 1, title: 'Typo', text: 'In the name' },
			{ item: id, issue: 1, text: 'And the notes' }
		]);

		expect((await reader.delete('/api/account')).status).toBe(200);
		const page = (await (await author.get(itemPath(id))).json()) as WorkshopPage;
		expect(page.reviews.count).toBe(0);
		expect(page.issues.list).toEqual([]);
	});

	it('an author reviews nothing of their own', async () => {
		const author = await signedIn('self@example.com', 'Self');
		const { id } = await published(author);
		const answer = await author.post(itemPath(id, 'review'), {
			recommend: true,
			text: '',
			version: 1
		});
		expect(answer.ok).toBe(false);
	});
});
