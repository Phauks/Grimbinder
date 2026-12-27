import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { COPY_KEPT_MS } from '../src/lib/core/protocol/account/admin-copies-protocol.ts';
import {
	fileBytes,
	itemPath,
	KEPT_FILES,
	maxFile,
	workshopChecksum,
	type WorkshopDownload,
	type WorkshopList,
	type WorkshopMine,
	type WorkshopPage,
	type WorkshopPublishRequest
} from '../src/lib/core/workshop/workshop.ts';
import {
	BETA_CODE_HEADER,
	type ShareChange,
	type ShareResult
} from '../src/lib/core/workshop/workshop-share.ts';
import {
	WORKSHOP_ANSWER_API,
	WORKSHOP_TEAM_API
} from '../src/lib/core/workshop/workshop-people.ts';
import {
	FOLLOWED_NEW_MS,
	type FollowedItems,
	followPath,
	WORKSHOP_FOLLOWS_API
} from '../src/lib/core/workshop/workshop-follows.ts';
import {
	fingerprint,
	type ItemLanguages
} from '../src/lib/core/workshop/languages/item-languages.ts';
import {
	WORKSHOP_NUMBERS_API,
	type WorkshopNumbers
} from '../src/lib/core/workshop/workshop-numbers.ts';
import { FIRST_VERSION, versionLabel } from '../src/lib/core/workshop/workshop-version.ts';
import {
	type BlockedWork,
	WORKSHOP_BLOCKED_API
} from '../src/lib/core/workshop/workshop-blocked.ts';
import { issuePath } from '../src/lib/core/workshop/workshop-issues.ts';
import { FILE_ROOM } from '../src/lib/core/payments/plans.ts';
import type { WorkshopWritten } from './workshop-api.ts';
import { ADMIN_EMAIL, Device, signedIn, testEnv } from './testing/client.ts';
import { publish, published } from './testing/publish.ts';
import { renumber } from './workshop-files.ts';
import { fileKey } from './workshop-tables.ts';

const ITEMS = '/api/workshop/items';

const listed = async (device = new Device()) =>
	((await (await device.get(ITEMS)).json()) as WorkshopList).items.map((item) => item.id);

/** Reads as someone who entered `code`. */
const coded = (code?: string): Record<string, string> => (code ? { [BETA_CODE_HEADER]: code } : {});
const page = async (device: Device, id: string, code?: string) =>
	(await (await device.get(itemPath(id), coded(code))).json()) as WorkshopPage;

/** The number of version n.0, which a publish that says nothing of who needs it gets. */
const V = (n: number) => n * FIRST_VERSION;
const download = (id: string, version?: number) =>
	new Device().post(itemPath(id, 'download', version));

const files = async (id: string) =>
	(await testEnv.WORKSHOP_FILES.list({ prefix: `items/${id}/` })).objects.length;

afterEach(() => vi.useRealTimers());

describe('what the people you block made', () => {
	const blockedWork = async (device: Device) =>
		(await (await device.get(WORKSHOP_BLOCKED_API)).json()) as BlockedWork;

	it('is told to you alone, until you unblock them', async () => {
		const author = await signedIn('blocked-author@example.com', 'BlockedAuthor');
		const reader = await signedIn('blocking-reader@example.com', 'BlockingReader');
		const other = await signedIn('other-author@example.com', 'OtherAuthor');
		const { id } = await published(author);
		const { id: kept } = await published(other);
		await author.post(itemPath(kept, 'review'), { recommend: false, text: 'No', version: 1 });
		expect(await blockedWork(reader)).toEqual({ items: [], reviews: [] });

		await reader.post('/api/friends/block', { username: 'BlockedAuthor' });
		const { items, reviews } = await blockedWork(reader);
		expect(items).toEqual([id]);
		const page = (await (await reader.get(`${ITEMS}/${kept}`)).json()) as WorkshopPage;
		expect(reviews).toEqual(page.reviews.list.map((review) => review.id));
		expect(reviews).toHaveLength(1);
		expect(await blockedWork(other)).toEqual({ items: [], reviews: [] });
		expect(await listed(reader)).toContain(id);

		await reader.post('/api/friends/unblock', { id: author.id });
		expect(await blockedWork(reader)).toEqual({ items: [], reviews: [] });
		expect((await new Device().get(WORKSHOP_BLOCKED_API)).status).toBe(401);
	});
});

describe('publishing', () => {
	it('puts an item in Search that anyone can download, by its author name', async () => {
		const author = await signedIn('author@example.com', 'Author');
		const { id } = await published(author);
		const { item } = (await (await new Device().get(`${ITEMS}/${id}`)).json()) as WorkshopPage;
		expect(item).toMatchObject({ author: 'Author', version: V(1), downloads: 0 });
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

	it('takes a file as large as its kind may be', async () => {
		const author = await signedIn('large@example.com', 'Large');
		const pack = (audio: string) => ({
			kind: 'sound-pack',
			format: 1,
			id: 'long',
			name: 'Long',
			sounds: [{ id: 'song', name: 'Song', audio: `data:audio/mpeg;base64,${audio}` }]
		});
		const file = pack('A'.repeat(maxFile('sound-pack') - fileBytes(pack(''))));
		expect(fileBytes(file)).toBe(maxFile('sound-pack'));
		const { id } = await published(author, { kind: 'sound-pack', game: undefined, file });
		const got = (await (await download(id)).json()) as WorkshopDownload;
		expect(fileBytes(got.file)).toBe(maxFile('sound-pack'));
	});

	it('takes a new version from its author alone', async () => {
		const author = await signedIn('versions@example.com', 'Versions');
		const { id } = await published(author);
		const other = await signedIn('thief@example.com', 'Thief');
		expect(await (await publish(other, { id })).json()).toEqual({ ok: false, reason: 'not-yours' });
		expect(await published(author, { id })).toEqual({ ok: true, id, version: V(2) });
	});

	it('says when someone published after the version a new one started from', async () => {
		const author = await signedIn('newer-author@example.com', 'NewerAuthor');
		const helper = await signedIn('newer-helper@example.com', 'NewerHelper');
		const { id } = await published(author);
		const people = itemPath(id, 'people');
		await author.post(people, { action: 'invite', name: 'NewerHelper', role: 'collaborator' });
		await helper.post(WORKSHOP_ANSWER_API, { accept: true, item: id });
		await published(helper, { id, over: V(1) });

		const newer = { ok: false, reason: 'newer', newest: V(2), by: 'NewerHelper' };
		expect(await (await publish(author, { id, over: V(1) })).json()).toEqual(newer);
		// A device that doesn't know what it started from is told of other people's.
		expect(await (await publish(author, { id })).json()).toEqual(newer);
		expect((await page(author, id)).item.version).toBe(V(2));
		// Told of it, they may still publish over it.
		expect(await published(author, { id, over: V(2) })).toMatchObject({ version: V(3) });
	});

	it('takes one of two versions published at once', async () => {
		const author = await signedIn('at-once@example.com', 'AtOnce');
		const { id } = await published(author);
		const answers = await Promise.all([1, 2].map(() => publish(author, { id, over: V(1) })));
		const results = (await Promise.all(answers.map((a) => a.json()))) as { ok: boolean }[];
		expect(results.filter((result) => result.ok)).toHaveLength(1);
		expect(results.find((result) => !result.ok)).toMatchObject({ reason: 'newer', newest: V(2) });
	});

	it('numbers a new version by who needs it', async () => {
		const author = await signedIn('numbers@example.com', 'Numbers');
		const { id } = await published(author);
		const next = async (update?: string) =>
			versionLabel((await published(author, { id, ...(update ? { update } : {}) })).version);
		expect(await next('storyteller')).toBe('1.1');
		expect(await next('fix')).toBe('1.1.1');
		expect(await next()).toBe('2.0');
		expect((await publish(author, { id, update: 'nobody' })).status).toBe(400);
	});

	it('gives versions from before they were numbered this way their numbers', async () => {
		const author = await signedIn('counted@example.com', 'Counted');
		const { id } = await published(author);
		await published(author, { id });
		await published(author, { id, beta: true });
		await author.post(issuePath(id), { title: 'Typo', text: 'In the name', version: V(1) });
		const store = testEnv.WORKSHOPS.get(testEnv.WORKSHOPS.idFromName('all'));
		await runInDurableObject(store, async (_, { storage }) => {
			const files = testEnv.WORKSHOP_FILES;
			for (const n of [1, 2, 3]) {
				const stored = await files.get(fileKey(id, V(n)));
				await files.put(fileKey(id, n), await stored!.arrayBuffer());
				await files.delete(fileKey(id, V(n)));
				storage.sql.exec(
					'UPDATE version SET version = ? WHERE item = ? AND version = ?',
					n,
					id,
					V(n)
				);
			}
			storage.sql.exec('UPDATE item SET version = 2 WHERE id = ?', id);
			storage.sql.exec('UPDATE issue SET version = 1 WHERE item = ?', id);
			await renumber({ storage, files });
			await renumber({ storage, files });
		});
		const { item, versions, issues } = await page(author, id);
		expect(versionLabel(item.version)).toBe('1.0');
		expect(versions.map((v) => versionLabel(v.version))).toEqual(['1.1', '1.0', '0.1']);
		expect((await download(id)).status).toBe(200);
		expect((await download(id, versions[2].version)).status).toBe(200);
		expect(versionLabel(issues.list[0].version)).toBe('0.1');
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
			ai: [],
			notes: '',
			update: 'everyone' as const,
			access: 'everyone' as const,
			needs: [],
			file,
			checksum: await workshopChecksum(file, undefined)
		};
		const first = await store.publish(account, 'Many', item, Date.now(), FILE_ROOM.free);
		if (!first.ok) throw new Error(first.reason);
		for (let i = 0; i < KEPT_FILES; i++) {
			await store.publish(account, 'Many', { ...item, id: first.id }, Date.now(), FILE_ROOM.free);
		}
		expect((await download(first.id, V(1))).status).toBe(404);
		expect((await download(first.id, V(2))).status).toBe(200);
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

	it('picked by an admin, it says so in the list until it is taken off', async () => {
		const author = await signedIn('picked@example.com', 'Picked');
		const { id } = await published(author);
		const linked = await published(author, { access: 'link' });
		const picked = async () =>
			((await (await new Device().get(ITEMS)).json()) as WorkshopList).items.find(
				(item) => item.id === id
			)?.picked;
		expect((await author.post(itemPath(id, 'pick'), { picked: true })).status).toBe(404);
		expect(await picked()).toBeUndefined();
		const admin = await signedIn(ADMIN_EMAIL);
		expect((await admin.post(itemPath(id, 'pick'), { picked: 'yes' })).status).toBe(400);
		expect((await admin.post(itemPath(linked.id, 'pick'), { picked: true })).status).toBe(404);
		expect((await admin.post(itemPath(id, 'pick'), { picked: true })).status).toBe(200);
		expect(await picked()).toBeGreaterThan(0);
		expect((await admin.post(itemPath(id, 'pick'), { picked: false })).status).toBe(200);
		expect(await picked()).toBeUndefined();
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
		await reader.post(itemPath(id, 'review'), {
			recommend: false,
			text: 'Too short',
			version: V(1)
		});
		await reader.post(issuePath(id), { title: 'Typo', text: 'In the name', version: V(1) });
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
			version: V(1)
		});
		expect(answer.ok).toBe(false);
	});
});

describe('private sharing and beta versions', () => {
	const opens = async (device: Device, id: string, code?: string) =>
		(await device.get(itemPath(id), coded(code))).status === 200;
	const share = async (device: Device, id: string, change: ShareChange) =>
		(await (await device.post(itemPath(id, 'share'), change)).json()) as ShareResult;
	const newCode = async (device: Device, id: string) => {
		const shared = await share(device, id, { code: 'new' });
		if (!shared.ok || !shared.betaCode.code) throw new Error('No code');
		return shared.betaCode.code;
	};

	it('a private item opens for the people added and nobody else', async () => {
		const author = await signedIn('private@example.com', 'Private');
		const friend = await signedIn('friend@example.com', 'Friend');
		const stranger = await signedIn('stranger@example.com', 'Stranger');
		const { id } = await published(author, { access: 'people' });
		expect(await listed()).not.toContain(id);
		expect(await opens(friend, id)).toBe(false);
		await author.post(itemPath(id, 'people'), { action: 'invite', name: 'Friend', role: 'viewer' });
		expect(await opens(friend, id)).toBe(true);
		expect((await friend.post(itemPath(id, 'download'))).status).toBe(200);
		expect((await friend.post(itemPath(id, 'favourite'), { on: true })).status).toBe(200);
		for (const other of [stranger, new Device()]) {
			expect(await opens(other, id)).toBe(false);
			expect((await other.post(itemPath(id, 'download'))).status).toBe(404);
			expect((await other.get(itemPath(id, 'file'))).status).toBe(404);
		}
		expect((await stranger.post(itemPath(id, 'favourite'), { on: true })).status).toBe(404);
		const written = { title: 'Hi', text: 'There', version: V(1) };
		expect((await stranger.post(issuePath(id), written)).status).toBe(404);
		// Only who manages it sees who was added.
		expect((await page(friend, id)).people).toEqual([]);
		expect((await page(author, id)).people).toEqual([
			{ name: 'Friend', accepted: true, role: 'viewer' }
		]);
		const mine = (await (await friend.get('/api/workshop/mine')).json()) as WorkshopMine;
		expect(mine.given.map((item) => item.id)).toEqual([id]);
	});

	it('a link item opens for anyone but is not in Search', async () => {
		const author = await signedIn('linked@example.com', 'Linked');
		const { id } = await published(author, { access: 'link' });
		expect(await listed()).not.toContain(id);
		expect(await opens(new Device(), id)).toBe(true);
		expect(await share(author, id, { access: 'everyone' })).toMatchObject({ access: 'everyone' });
		expect(await listed()).toContain(id);
	});

	it('a beta version is for testers until it is released, and changes nothing before', async () => {
		const author = await signedIn('beta@example.com', 'Beta');
		const tester = await signedIn('tester@example.com', 'Tester');
		const { id } = await published(author);
		await author.post(itemPath(id, 'people'), { action: 'invite', name: 'Tester', role: 'tester' });
		expect(await published(author, { id, name: 'New name', beta: true })).toMatchObject({
			version: V(2)
		});
		const seen = await page(new Device(), id);
		expect(seen.item).toMatchObject({ name: 'My script', version: V(1) });
		expect(seen.versions.map((v) => v.version)).toEqual([V(1)]);
		expect((await download(id, V(2))).status).toBe(404);
		const forTester = await page(tester, id);
		expect(forTester.tester).toBe(true);
		expect(forTester.versions[0]).toMatchObject({ version: V(2), beta: true });
		expect((await tester.post(itemPath(id, 'download', V(2)))).status).toBe(200);

		expect((await tester.post(itemPath(id, 'release'), { version: V(2) })).status).toBe(404);
		expect((await author.post(itemPath(id, 'release'), { version: V(2) })).status).toBe(200);
		const after = await page(new Device(), id);
		expect(after.item).toMatchObject({ name: 'New name', version: V(2) });
		expect(after.versions[0].beta).toBeUndefined();
		expect((await download(id, V(2))).status).toBe(200);
		// The next version counts on from the newest, and an older beta never comes back.
		await published(author, { id, beta: true });
		expect(await published(author, { id })).toMatchObject({ version: V(4) });
		expect((await author.post(itemPath(id, 'release'), { version: V(3) })).status).toBe(404);
	});

	it('the version everyone gets keeps its file however many betas follow', async () => {
		const author = await signedIn('betas@example.com', 'Betas');
		const { id } = await published(author);
		const file = ['imp'];
		const beta: WorkshopPublishRequest = {
			id,
			kind: 'script',
			name: 'My script',
			about: '',
			game: 'botc',
			tags: [],
			ai: [],
			notes: '',
			update: 'everyone',
			access: 'everyone',
			needs: [],
			file,
			checksum: await workshopChecksum(file, undefined),
			beta: true
		};
		const store = testEnv.WORKSHOPS.get(testEnv.WORKSHOPS.idFromName('all'));
		for (let i = 0; i <= KEPT_FILES; i++) {
			await store.publish(author.id, 'Betas', beta, Date.now(), FILE_ROOM.free);
		}
		expect((await download(id)).status).toBe(200);
		expect((await author.post(itemPath(id, 'download', V(2)))).status).toBe(404);
	});

	it('the beta code opens the item and its beta, until a new one or none', async () => {
		const author = await signedIn('coder@example.com', 'Coder');
		const { id } = await published(author, { access: 'people' });
		await published(author, { id, access: 'people', beta: true });
		const code = await newCode(author, id);
		const anyone = new Device();
		expect((await anyone.post(itemPath(id, 'code'), { code: 'AAAAAAAA' })).status).toBe(404);
		// As people type it: small letters and a hyphen.
		const typed = `${code.slice(0, 4)}-${code.slice(4)}`.toLowerCase();
		expect((await anyone.post(itemPath(id, 'code'), { code: typed })).status).toBe(200);
		expect((await page(anyone, id, code)).versions[0]).toMatchObject({ version: V(2), beta: true });
		const got = await anyone.post(itemPath(id, 'download', V(2)), {}, coded(code));
		expect(got.status).toBe(200);
		expect((await page(author, id)).betaCode).toEqual({ code, uses: 1 });
		expect((await page(anyone, id, code)).betaCode).toBeUndefined();

		const next = await newCode(author, id);
		expect(await opens(anyone, id, code)).toBe(false);
		expect(await opens(anyone, id, next)).toBe(true);
		await share(author, id, { code: 'off' });
		expect(await opens(anyone, id, next)).toBe(false);
	});

	it('sharing is for whoever manages the item, not its collaborators', async () => {
		const author = await signedIn('manager@example.com', 'Manager');
		const helper = await signedIn('helper@example.com', 'Helper');
		const { id } = await published(author, { access: 'link' });
		const people = itemPath(id, 'people');
		await author.post(people, { action: 'invite', name: 'Helper', role: 'collaborator' });
		await helper.post(WORKSHOP_ANSWER_API, { accept: true, item: id });
		expect((await helper.post(itemPath(id, 'share'), { access: 'everyone' })).status).toBe(404);
		// A collaborator's version leaves who can see it as it was.
		expect(await published(helper, { id, access: 'everyone', over: V(1) })).toMatchObject({
			version: V(2)
		});
		expect((await page(author, id)).item.access).toBe('link');
		expect((await page(helper, id)).betaCode).toBeUndefined();
	});

	it('nobody is on a team without being asked', async () => {
		const team = await signedIn('team@example.com', 'Team');
		const member = await signedIn('asked@example.com', 'Asked');
		const invite = { action: 'invite', name: 'Asked' };
		expect((await team.post(WORKSHOP_TEAM_API, { ...invite, role: 'tester' })).status).toBe(400);
		expect((await team.post(WORKSHOP_TEAM_API, invite)).status).toBe(200);
		const mine = (await (await member.get('/api/workshop/mine')).json()) as WorkshopMine;
		expect(mine.teams).toEqual([]);
		expect(mine.invitations).toEqual([{ from: 'Team', team: 'Team' }]);
	});

	it('an item others can open never needs a private one', async () => {
		const author = await signedIn('needy@example.com', 'Needy');
		const stranger = await signedIn('guesser@example.com', 'Guesser');
		const { id: need } = await published(author, { access: 'people' });
		const refused = async (device: Device, extra: Record<string, unknown>) =>
			(await (await publish(device, { needs: [need], ...extra })).json()) as unknown;
		expect(await refused(author, {})).toEqual({ ok: false, reason: 'needs-private' });
		expect(await refused(stranger, { access: 'people' })).toEqual({
			ok: false,
			reason: 'needs-missing'
		});
		const { id } = await published(author, { needs: [need], access: 'people' });
		expect(await share(author, id, { access: 'link' })).toEqual({
			ok: false,
			reason: 'needs-private'
		});
		// Nor by a beta that was published while the item was private too.
		const { id: later } = await published(author, { access: 'people' });
		await published(author, { id: later, needs: [need], access: 'people', beta: true });
		expect(await share(author, later, { access: 'link' })).toMatchObject({ ok: true });
		expect((await author.post(itemPath(later, 'release'), { version: V(2) })).status).toBe(404);
		await share(author, later, { access: 'people' });
		expect((await author.post(itemPath(later, 'release'), { version: V(2) })).status).toBe(200);
	});
});

describe('an item in several languages', () => {
	const translated = (text: string, original: string) => ({
		text,
		of: fingerprint(original),
		checked: true as const
	});
	const languages: ItemLanguages = {
		original: 'en',
		words: {
			es: {
				name: translated('Mi guion', 'My script'),
				about: translated('Para seis.', 'For six.')
			}
		}
	};

	it('keeps them beside the file, and lists the item’s name in each', async () => {
		const author = await signedIn('lang@example.com', 'Polyglot');
		const { id } = await published(author, { about: 'For six.', languages });
		const { item } = (await (await new Device().get(itemPath(id))).json()) as WorkshopPage;
		const es = { name: 'Mi guion', about: 'Para seis.' };
		expect(item.languages).toEqual({ original: 'en', others: { es } });
		const all = ((await (await new Device().get(ITEMS)).json()) as WorkshopList).items;
		expect(all.find((other) => other.id === id)?.languages?.others).toEqual({
			es: { name: 'Mi guion' }
		});
		const got = (await (await download(id)).json()) as WorkshopDownload;
		expect(got.languages).toEqual(languages);
		expect(await workshopChecksum(got.file, undefined, got.languages)).toBe(got.checksum);
	});

	it('an item with no translations says its language, and its download is as before', async () => {
		const author = await signedIn('lang-one@example.com', 'Oneword');
		const { id } = await published(author, { languages: { original: 'es', words: {} } });
		const { item } = (await (await new Device().get(itemPath(id))).json()) as WorkshopPage;
		expect(item.languages).toEqual({ original: 'es', others: {} });
		const got = (await (await download(id)).json()) as WorkshopDownload;
		expect(got).not.toHaveProperty('languages');
		expect(await workshopChecksum(got.file)).toBe(got.checksum);
	});

	it('a beta’s languages wait for its release', async () => {
		const author = await signedIn('lang-beta@example.com', 'Betaword');
		const { id } = await published(author);
		await published(author, { id, languages, beta: true });
		const said = async () =>
			((await (await new Device().get(itemPath(id))).json()) as WorkshopPage).item.languages;
		expect(await said()).toBeUndefined();
		await author.post(itemPath(id, 'release'), { version: V(2) });
		expect((await said())?.others.es).toEqual({ name: 'Mi guion' });
	});

	it('refuses languages it can’t read, or that changed on the way', async () => {
		const author = await signedIn('lang-bad@example.com', 'Badword');
		expect((await publish(author, { languages: { original: 'Spanish', words: {} } })).status).toBe(
			400
		);
		const checksum = await workshopChecksum([{ id: '_meta', name: 'Mine' }, 'imp', 'chef']);
		expect((await publish(author, { languages, checksum })).status).toBe(400);
	});
});

describe('whether AI was used', () => {
	const said = async (id: string) =>
		((await (await new Device().get(itemPath(id))).json()) as WorkshopPage).item.ai;

	it('every publish says, and who works on the item may change it', async () => {
		const author = await signedIn('ai@example.com', 'Candid');
		const other = await signedIn('ai-other@example.com', 'Aiother');
		expect((await publish(author, { ai: undefined })).status).toBe(400);
		const { id } = await published(author, { ai: ['pictures', 'words'] });
		expect(await said(id)).toEqual({ parts: ['words', 'pictures'] });
		expect((await other.post(itemPath(id, 'ai'), { parts: [] })).status).toBe(404);
		expect((await author.post(itemPath(id, 'ai'), { parts: ['code'] })).status).toBe(400);
		expect((await author.post(itemPath(id, 'ai'), { parts: [] })).status).toBe(200);
		expect(await said(id)).toEqual({ parts: [] });
		// A beta says it for everyone once it is released.
		await published(author, { id, ai: ['rules'], beta: true });
		expect(await said(id)).toEqual({ parts: [] });
		await author.post(itemPath(id, 'release'), { version: V(2) });
		expect(await said(id)).toEqual({ parts: ['rules'] });
		// Made by people, AI only added it to the app: that answer stands alone.
		expect((await author.post(itemPath(id, 'ai'), { parts: ['app'] })).status).toBe(200);
		expect(await said(id)).toEqual({ parts: ['app'] });
		expect((await author.post(itemPath(id, 'ai'), { parts: ['app', 'rules'] })).status).toBe(400);
	});

	it("an admin's correction stays, whatever its author says or publishes", async () => {
		const author = await signedIn('ai-false@example.com', 'Aifalse');
		const { id } = await published(author);
		await published(author, { id, beta: true });
		const admin = await signedIn(ADMIN_EMAIL);
		expect((await admin.post(itemPath(id, 'ai'), { parts: ['words'] })).status).toBe(200);
		const corrected = { parts: ['words'], admin: true };
		expect(await said(id)).toEqual(corrected);
		expect((await author.post(itemPath(id, 'ai'), { parts: [] })).status).toBe(404);
		await author.post(itemPath(id, 'release'), { version: V(2) });
		expect(await said(id)).toEqual(corrected);
		expect(await published(author, { id })).toMatchObject({ version: V(3) });
		expect(await said(id)).toEqual(corrected);
		expect((await admin.post(itemPath(id, 'ai'), { parts: [] })).status).toBe(200);
		expect(await said(id)).toEqual({ parts: [], admin: true });
	});
});

// Trending counts what an item gained, not when it was published (Trevor, 2026-12-23).
describe('what an item gained lately', () => {
	const lately = async (id: string) =>
		((await (await new Device().get(ITEMS)).json()) as WorkshopList).items.find(
			(item) => item.id === id
		)?.lately;

	it('counts the last seven days of downloads and favourites, however old the item is', async () => {
		vi.useFakeTimers({ toFake: ['Date'], now: Date.now() });
		const author = await signedIn('trending@example.com', 'Trending');
		const { id } = await published(author);
		expect(await lately(id)).toBeUndefined();
		await download(id);
		await author.post(itemPath(id, 'favourite'), { on: true });
		expect(await lately(id)).toEqual({ downloads: 1, favourites: 1 });

		vi.setSystemTime(Date.now() + 3 * 24 * 60 * 60 * 1000);
		await download(id);
		await author.post(itemPath(id, 'favourite'), { on: false });
		expect(await lately(id)).toEqual({ downloads: 2, favourites: 0 });

		vi.setSystemTime(Date.now() + 5 * 24 * 60 * 60 * 1000);
		expect(await lately(id)).toEqual({ downloads: 1, favourites: 0 });
		vi.setSystemTime(Date.now() + 5 * 24 * 60 * 60 * 1000);
		expect(await lately(id)).toBeUndefined();
	});
});

// A creator's numbers: counts by day and version, and only for who works on the item (2026-12-25).
describe('a creator’s numbers', () => {
	const numbers = async (device: Device, path = WORKSHOP_NUMBERS_API) =>
		(await (await device.get(path)).json()) as WorkshopNumbers;

	it('counts new downloads apart from updates, by version, with favourites', async () => {
		const author = await signedIn('day-counts@example.com', 'DayCounts');
		const { id } = await published(author);
		expect(await numbers(author)).toMatchObject({ items: [{ id, downloads: 0, days: [] }] });

		await download(id);
		await new Device().post(itemPath(id, 'download'), { held: true });
		const reader = await signedIn('fan@example.com', 'Fan');
		await reader.post(itemPath(id, 'favourite'), { on: true });

		const mine = await numbers(author);
		const today = Math.floor(Date.now() / (24 * 60 * 60 * 1000));
		expect(mine.since).toBe(new Date().toISOString().slice(0, 10));
		expect(mine.items[0]).toMatchObject({ id, downloads: 2 });
		expect(mine.items[0].days).toEqual([
			[today, 0, 0, 0, 1],
			[today, V(1), 1, 1, 0]
		]);
		expect(await numbers(author, itemPath(id, 'numbers'))).toMatchObject({ items: [{ id }] });
	});

	it('keeps them from everyone else but admins', async () => {
		const author = await signedIn('kept-numbers@example.com', 'KeptNumbers');
		const { id } = await published(author);
		const other = await signedIn('nosy@example.com', 'Nosy');
		expect((await new Device().get(itemPath(id, 'numbers'))).status).toBe(401);
		expect((await new Device().get(WORKSHOP_NUMBERS_API)).status).toBe(401);
		expect((await other.get(itemPath(id, 'numbers'))).status).toBe(404);
		expect((await numbers(other)).items).toEqual([]);
		const admin = await signedIn(ADMIN_EMAIL, 'Admin');
		expect((await admin.get(itemPath(id, 'numbers'))).status).toBe(200);
	});
});

describe('following a creator', () => {
	const news = async (device: Device) => {
		const answer = await device.get(WORKSHOP_FOLLOWS_API);
		return ((await answer.json()) as FollowedItems).items.map((item) => item.id);
	};

	it('shows what they published for everyone lately, until you stop', async () => {
		const maker = await signedIn('maker@example.com', 'Maker');
		const reader = await signedIn('follower@example.com', 'Follower');
		const { id } = await published(maker);
		const hidden = await published(maker, { name: 'By link', access: 'link' });
		expect(await news(reader)).toEqual([]);

		expect(await (await reader.get(followPath('maker'))).json()).toEqual({ following: false });
		expect((await reader.post(followPath('maker'), { on: true })).status).toBe(200);
		expect(await (await reader.get(followPath('Maker'))).json()).toEqual({ following: true });
		expect(await news(reader)).toEqual([id]);
		expect(await news(reader)).not.toContain(hidden.id);

		vi.useFakeTimers({ toFake: ['Date'], now: Date.now() + FOLLOWED_NEW_MS + 1000 });
		expect(await news(reader)).toEqual([]);
		vi.useRealTimers();

		await reader.post(followPath('Maker'), { on: false });
		expect(await news(reader)).toEqual([]);
	});

	it('needs an account, someone else and a username there is', async () => {
		const maker = await signedIn('alone@example.com', 'Alone');
		expect((await new Device().get(WORKSHOP_FOLLOWS_API)).status).toBe(401);
		expect((await new Device().post(followPath('Alone'), { on: true })).status).toBe(401);
		expect((await maker.post(followPath('Alone'), { on: true })).status).toBe(400);
		expect((await maker.post(followPath('Nobody9'), { on: true })).status).toBe(404);
	});

	it('is in your own copy of your data, and goes with either account', async () => {
		const maker = await signedIn('leaver@example.com', 'Leaver');
		const reader = await signedIn('keeper@example.com', 'Keeper');
		await reader.post(followPath('Leaver'), { on: true });
		const store = testEnv.WORKSHOPS.get(testEnv.WORKSHOPS.idFromName('all'));
		expect((await store.written(reader.id)).following).toEqual(['Leaver']);
		await maker.delete('/api/account');
		expect((await store.written(reader.id)).following).toEqual([]);
	});
});
