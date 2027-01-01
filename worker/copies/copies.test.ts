import { runInDurableObject } from 'cloudflare:test';
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest';
import {
	ADMIN_COPIES_LIST,
	ADMIN_COPIES_TAKE,
	adminCopyPath,
	COPY_KEPT_MS,
	type CopyContents,
	type RestoreRequest,
	type RestoreResult,
	type ServerCopy
} from '../../src/lib/core/protocol/account/admin-copies-protocol.ts';
import type {
	ProfileDoc,
	SyncResponse
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import { itemPath, type WorkshopPage } from '../../src/lib/core/workshop/workshop.ts';
import {
	issuePath,
	type WorkshopIssueThread
} from '../../src/lib/core/workshop/workshop-issues.ts';
import { WORKSHOP_ANSWER_API } from '../../src/lib/core/workshop/workshop-people.ts';
import { picturePath } from '../../src/lib/core/workshop/workshop-pictures.ts';
import { FIRST_VERSION } from '../../src/lib/core/workshop/workshop-version.ts';
import { localAccounts } from '../account/objects.ts';
import { localReports } from '../report-box.ts';
import { ADMIN_EMAIL, Device, signedIn, testEnv } from '../testing/client.ts';
import { pngUrl } from '../testing/png.ts';
import { published } from '../testing/publish.ts';
import { listCopies, newestCopies, nightlyCopy, takeCopy } from './copies.ts';
import { accountFolder, partFile, readFile, writeFile } from './files.ts';

const DAY = 24 * 60 * 60 * 1000;

let admin: Device;
beforeAll(async () => {
	admin = await signedIn(ADMIN_EMAIL);
});
afterEach(() => vi.useRealTimers());

const later = (ms: number) => vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + ms });

async function take(): Promise<ServerCopy> {
	const answer = await admin.post(ADMIN_COPIES_TAKE);
	expect(answer.status).toBe(200);
	later(2000);
	return ((await answer.json()) as { copy: ServerCopy }).copy;
}

async function restore(copy: ServerCopy, asked: Partial<RestoreRequest>) {
	const answer = await admin.post(adminCopyPath(copy.id, 'restore'), {
		accounts: [],
		items: [],
		reports: [],
		games: false,
		replace: false,
		...asked
	});
	expect(answer.status).toBe(200);
	later(2000);
	return (await answer.json()) as RestoreResult;
}

const compare = async (copy: ServerCopy) =>
	(await (await admin.post(adminCopyPath(copy.id, 'compare'))).json()) as CopyContents;

const save = (device: Device, id: string, baseRev: number, body: unknown) =>
	device.put(`/api/account/docs/script/${id}`, { baseRev, body });

const scripts = async (device: Device) =>
	Object.fromEntries(
		(
			(await (await device.get('/api/account/docs/script')).json()) as { docs: ProfileDoc[] }
		).docs.map((doc) => [doc.id, doc.body])
	);

const sync = async (device: Device, since: number) =>
	(await (
		await device.post('/api/account/sync', { since, changes: [], kinds: ['script'] })
	).json()) as SyncResponse;

describe('a deleted account', () => {
	it('comes back with its documents, email and username, and nobody signed in', async () => {
		const owner = await signedIn('back@example.com', 'Back');
		await owner.put('/api/account/password', { password: 'a long enough password' });
		const { key } = (await (
			await owner.post('/api/account/keys', { name: 'Key', scopes: ['library:read'] })
		).json()) as { key: string };
		await save(owner, 'one', 0, ['imp']);
		await localAccounts(testEnv)
			.user(owner.id)
			.moderate({ give: { until: null, reason: 'Testing', at: 1 } });
		const copy = await take();
		// A device that synced past the copy.
		await save(owner, 'one', 1, ['pukka']);
		await save(owner, 'two', 0, ['chef']);
		const { cursor } = await sync(owner, 0);
		const old = owner.cookie;
		await owner.delete('/api/account');

		const { accounts } = await compare(copy);
		expect(accounts.find((a) => a.id === owner.id)).toMatchObject({ state: 'gone', docs: 1 });
		expect(accounts.find((a) => a.email === ADMIN_EMAIL)?.state).toBe('here');
		const result = await restore(copy, { accounts: [owner.id] });
		expect(result).toMatchObject({ accounts: [owner.id], docs: 1, problems: [] });

		owner.cookie = old;
		expect((await owner.session()).user).toBeNull();
		const script = { Authorization: `Bearer ${key}` };
		expect((await new Device().get('/api/account/docs/script', script)).status).toBe(401);
		const again = await signedIn('back@example.com');
		expect((await again.session()).user).toMatchObject({
			id: owner.id,
			username: 'Back',
			hasPassword: false
		});
		expect(await scripts(again)).toEqual({ one: ['imp'] });
		expect((await again.session()).user?.given).toMatchObject({ until: null, reason: 'Testing' });
		expect((await sync(again, cursor)).changes).toMatchObject([{ id: 'one', body: ['imp'] }]);
	});

	it('stays away while someone else uses its email, and gives way on its username', async () => {
		const first = await signedIn('reused@example.com', 'Reused');
		const second = await signedIn('named@example.com', 'Named');
		const copy = await take();
		await first.delete('/api/account');
		await second.delete('/api/account');
		const newer = await signedIn('reused@example.com');
		await signedIn('squatter@example.com', 'Named');

		const result = await restore(copy, { accounts: [first.id, second.id] });
		expect(result.problems).toEqual([{ id: first.id, problem: 'email-taken' }]);
		expect(result.withoutUsername).toEqual([second.id]);
		expect((await newer.session()).user?.id).toBe(newer.id);
		expect((await signedIn('named@example.com')).id).toBe(second.id);
	});
});

describe('an account that is still here', () => {
	it('gets back only what it no longer has', async () => {
		const owner = await signedIn('missing@example.com');
		await save(owner, 'kept', 0, 'old');
		await save(owner, 'lost', 0, 'lost');
		const copy = await take();
		const { cursor } = await sync(owner, 0);
		await save(owner, 'kept', 1, 'edited since');
		await save(owner, 'new', 0, 'made since');
		await owner.put('/api/account/docs/script/lost', { baseRev: 1, deleted: true });

		const result = await restore(copy, { accounts: [owner.id] });
		expect(result.docs).toBe(1);
		expect(await scripts(owner)).toEqual({ kept: 'edited since', new: 'made since', lost: 'lost' });
		// Still signed in, and every device hears of it.
		expect((await sync(owner, cursor)).changes.map((doc) => doc.id)).toContain('lost');
	});

	it('gets every document as it was when asked, and that can be undone', async () => {
		const owner = await signedIn('broken@example.com');
		await save(owner, 'a', 0, 'good');
		const copy = await take();
		await save(owner, 'a', 1, 'broken by a release');

		const { before } = await restore(copy, { accounts: [owner.id], replace: true });
		expect(await scripts(owner)).toEqual({ a: 'good' });
		await restore({ ...copy, id: before }, { accounts: [owner.id], replace: true });
		expect(await scripts(owner)).toEqual({ a: 'broken by a release' });
	});
});

describe('a large account', () => {
	it('is copied in parts and comes back whole, but for its pictures', async () => {
		const owner = await signedIn('large@example.com');
		const text = 'x'.repeat(900_000);
		const ids = Array.from({ length: 11 }, (_, i) => `s${i}`);
		for (const id of ids) expect((await save(owner, id, 0, { id, text })).status).toBe(200);
		const user = localAccounts(testEnv).user(owner.id);
		await runInDurableObject(user, (_, { storage }) => {
			storage.sql.exec(
				`INSERT INTO doc (kind, id, rev, updated_at, deleted, body) VALUES ('media', 'm', 1, 1, 0, '{}')`
			);
		});
		const copy = await take();
		const folder = accountFolder(copy.id, owner.id);
		const stored = await testEnv.COPIES.list({ prefix: `${folder}/` });
		expect(stored.objects.map((o) => o.key.slice(folder.length))).toEqual([
			'/0.json',
			'/1.json',
			'/2.json',
			'/account.json'
		]);

		await owner.delete('/api/account');
		expect((await restore(copy, { accounts: [owner.id] })).docs).toBe(ids.length);
		const docs = await runInDurableObject(user, (_, { storage }) =>
			storage.sql.exec('SELECT id, length(body) AS size FROM doc ORDER BY id').toArray()
		);
		expect(docs.map((doc) => doc.id)).toEqual([...ids].sort());
		expect(docs.every((doc) => Number(doc.size) > 900_000)).toBe(true);
	});
});

describe('the Workshop, reports and history', () => {
	it('an item taken down comes back with its files, versions and what people wrote', async () => {
		const author = await signedIn('author@example.com', 'Author');
		const fan = await signedIn('fan@example.com', 'Fan');
		const picture = pngUrl('logo');
		const { id } = await published(author, { pictures: { logo: picture, pictures: [] } });
		await published(author, { id, notes: 'Second' });
		await fan.post(itemPath(id, 'favourite'), { on: true });
		await fan.post(itemPath(id, 'review'), {
			recommend: true,
			text: 'Good',
			version: 2 * FIRST_VERSION
		});
		await fan.post(issuePath(id), {
			title: 'Typo',
			text: 'In the name',
			version: 2 * FIRST_VERSION
		});
		await author.post(issuePath(id, 1, 'reply'), { text: 'Fixed' });
		await author.post(itemPath(id, 'people'), { action: 'invite', name: 'Fan' });
		await fan.post(WORKSHOP_ANSWER_API, { item: id, accept: true });
		const copy = await take();
		await author.post(itemPath(id, 'remove'));

		expect((await compare(copy)).items).toContainEqual({
			id,
			name: 'My script',
			author: 'Author',
			state: 'gone'
		});
		expect((await restore(copy, { items: [id] })).items).toEqual([id]);
		const page = (await (await fan.get(itemPath(id))).json()) as WorkshopPage;
		expect(page).toMatchObject({
			favourite: true,
			item: { version: 2 * FIRST_VERSION, favourites: 1 },
			people: [{ name: 'Fan', accepted: true }]
		});
		expect((await fan.get(picturePath(id, page.item.logo ?? ''))).status).toBe(200);
		expect(page.reviews.mine).toMatchObject({ recommend: true, text: 'Good' });
		const thread = (await (await fan.get(issuePath(id, 1))).json()) as WorkshopIssueThread;
		expect(thread).toMatchObject({ issue: { title: 'Typo' }, replies: [{ text: 'Fixed' }] });
		expect(page.versions.map((v) => v.kept)).toEqual([true, true]);
		for (const version of [FIRST_VERSION, 2 * FIRST_VERSION]) {
			expect((await fan.post(itemPath(id, 'download', version))).status).toBe(200);
		}
	});

	it('a credited account is asked again when its item comes back', async () => {
		const author = await signedIn('creditor@example.com', 'Creditor');
		const person = await signedIn('credited@example.com', 'CreditedJo');
		const { id } = await published(author, {
			credits: [{ place: 'item', people: [{ name: 'Jo', work: 'flavour' }] }],
			accounts: [{ name: 'Jo', user: 'CreditedJo' }]
		});
		await person.post(WORKSHOP_ANSWER_API, { credit: id, accept: true });
		const copy = await take();
		await person.post(WORKSHOP_ANSWER_API, { credit: id, accept: false });
		await author.post(itemPath(id, 'remove'));
		expect((await restore(copy, { items: [id] })).items).toEqual([id]);
		const page = async (device: Device) =>
			(await (await device.get(itemPath(id))).json()) as WorkshopPage;
		expect((await page(person)).credited).toEqual([]);
		expect((await page(author)).credited).toEqual([
			{ name: 'Jo', user: 'CreditedJo', accepted: false }
		]);
	});

	it("an item comes back only with its author's account", async () => {
		const author = await signedIn('gone-author@example.com', 'GoneAuthor');
		const { id } = await published(author);
		const copy = await take();
		await author.delete('/api/account');
		expect((await restore(copy, { items: [id] })).problems).toEqual([{ id, problem: 'no-author' }]);
		const both = await restore(copy, { accounts: [author.id], items: [id] });
		expect(both).toMatchObject({ accounts: [author.id], items: [id], problems: [] });
	});

	it('a report whose sender deleted their account comes back without them', async () => {
		const sender = await signedIn('sender@example.com', 'Sender');
		const report = {
			kind: 'bug',
			title: 'From someone gone',
			body: 'Words',
			contact: 'sender@example.com'
		};
		const { id } = (await (await sender.post('/api/reports', report)).json()) as { id: number };
		const copy = await take();
		await sender.delete('/api/account');
		await admin.delete(`/api/reports/${id}`);
		expect((await restore(copy, { reports: [id] })).reports).toBe(1);
		const back = (await localReports(testEnv).list(false)).find((row) => row.id === id);
		expect(back).toMatchObject({ title: 'From someone gone', body: 'Words' });
		expect(JSON.stringify(back)).not.toContain('sender@example.com');
		expect(back?.userId).toBeUndefined();
	});

	it('reports and games that are gone come back, once', async () => {
		const report = { kind: 'bug', title: 'Keep me', body: 'Words' };
		const { id } = (await (await admin.post('/api/reports', report)).json()) as { id: number };
		const ledger = testEnv.GAME_LEDGER.get(testEnv.GAME_LEDGER.idFromName('all'));
		await ledger.opened({ site: 'production', room: 'r1', opened: 1 });
		await ledger.record({
			id: 'g1',
			site: 'production',
			room: 'r1',
			started: 1,
			ended: 2,
			finish: 'game-over',
			players: 7,
			phones: 7
		});
		const copy = await take();
		await admin.delete(`/api/reports/${id}`);
		const both = { reports: [id], games: true };
		expect(await restore(copy, both)).toMatchObject({ reports: 1, games: 0 });
		expect(await restore(copy, both)).toMatchObject({ reports: 0, games: 0 });
		expect((await ledger.list()).rooms).toHaveLength(1);
	});
});

describe('the copies themselves', () => {
	it('keep apart when two are taken at once', async () => {
		const now = Date.now() + DAY;
		const both = await Promise.all([
			takeCopy(testEnv, 'asked', now),
			takeCopy(testEnv, 'asked', now)
		]);
		expect(new Set(both.map((copy) => copy.id)).size).toBe(2);
		expect(both.map((copy) => copy.at)).toEqual([now, now]);
		const listed = (await listCopies(testEnv)).map((copy) => copy.id);
		expect(listed).toEqual(expect.arrayContaining(both.map((copy) => copy.id)));
	});

	it('are made nightly and deleted whole before they are 30 days old', async () => {
		const owner = await signedIn('nightly@example.com');
		const start = Date.now() + DAY;
		await nightlyCopy(testEnv, start);
		const [first] = await listCopies(testEnv);
		expect(first).toMatchObject({ reason: 'nightly', failed: 0 });
		const stored = await testEnv.COPIES.list({ prefix: `${first.id}/` });
		expect(stored.objects.map((o) => o.key)).toContain(
			`${first.id}/account/${owner.id}/account.json`
		);

		await nightlyCopy(testEnv, start + COPY_KEPT_MS - DAY - 1000);
		expect((await listCopies(testEnv)).map((c) => c.id)).toContain(first.id);
		await nightlyCopy(testEnv, start + COPY_KEPT_MS - DAY + 1000);
		expect((await listCopies(testEnv)).map((c) => c.id)).not.toContain(first.id);
		expect((await testEnv.COPIES.list({ prefix: `${first.id}/` })).objects).toEqual([]);
	});

	it('tell the newest from the newest that holds every account', async () => {
		const start = Date.now() + 40 * DAY;
		const full = await takeCopy(testEnv, 'nightly', start);
		const broken = await takeCopy(testEnv, 'nightly', start + DAY);
		const path = partFile(broken.id, 'index');
		const index = await readFile<object>(testEnv.COPIES, path);
		await writeFile(testEnv.COPIES, path, { ...index, failed: ['someone'] });
		const { newest, full: whole } = await newestCopies(testEnv);
		expect(newest).toMatchObject({ id: broken.id, failed: 1 });
		expect(whole?.id).toBe(full.id);
	});

	it('hold no password, session or API key', async () => {
		const owner = await signedIn('secrets@example.com');
		await owner.put('/api/account/password', { password: 'a long enough password' });
		await owner.post('/api/account/keys', { name: 'My key', scopes: ['library:read'] });
		await localAccounts(testEnv).user(owner.id).saveCopy('look');
		const text = JSON.stringify(await readFile(testEnv.COPIES, 'look/account.json'));
		expect(text).toContain('secrets@example.com');
		expect(text).not.toMatch(/hash|salt|token|My key|session/);
	});

	it('are for admins only, from our own pages', async () => {
		const copy = await take();
		const player = await signedIn('player@example.com');
		const paths = [
			ADMIN_COPIES_LIST,
			ADMIN_COPIES_TAKE,
			adminCopyPath(copy.id, 'compare'),
			adminCopyPath(copy.id, 'restore')
		];
		for (const path of paths) {
			expect((await player.post(path)).status).toBe(404);
			expect((await new Device().post(path)).status).toBe(404);
			const elsewhere = { Origin: 'https://example.net' };
			expect((await admin.post(path, {}, elsewhere)).status).toBe(403);
		}
		expect((await admin.post(adminCopyPath(copy.id, 'restore'), {})).status).toBe(400);
		expect((await admin.post(adminCopyPath('20200101T000000000Z00000000', 'compare'))).status).toBe(
			404
		);
		const list = (await (await admin.post(ADMIN_COPIES_LIST)).json()) as { copies: ServerCopy[] };
		expect(list.copies.map((c) => c.id)).toContain(copy.id);
	});
});
