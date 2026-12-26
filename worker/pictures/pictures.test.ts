import { runInDurableObject } from 'cloudflare:test';
import { beforeAll, describe, expect, it } from 'vitest';
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';
import {
	PICTURE_ASK_API,
	PICTURE_CHECK_API,
	reportPicturePath,
	type PictureState,
	type PictureVerdict
} from '../../src/lib/core/protocol/pictures/picture-check.ts';
import { roomBackgroundPath } from '../../src/lib/core/sync/room-background.ts';
import { roomImagePath } from '../../src/lib/core/sync/room-images.ts';
import { itemPath, type WorkshopPage } from '../../src/lib/core/workshop/workshop.ts';
import { picturePath } from '../../src/lib/core/workshop/workshop-pictures.ts';
import type { ReportList } from '../../src/lib/core/protocol/reports/reports-protocol.ts';
import { ADMIN_EMAIL, Device, openRoom, signedIn, testEnv } from '../testing/client.ts';
import { HELD_MARK } from '../testing/picture-checker.ts';
import { published } from '../testing/publish.ts';
import { dropChecked, dropLocked, openPictureTables } from './book.ts';
import { tellOwner } from './tell-owner.ts';

/** A picture's bytes: a PNG's first ones, then `rest`. */
const png = (rest: string) =>
	Uint8Array.from(`\x89PNG\r\n\x1a\n${rest}`, (letter) => letter.charCodeAt(0));
const held = (name: string) => png(`${name}: ${HELD_MARK}`);
const dataUrl = (bytes: Uint8Array) =>
	`data:image/png;base64,${btoa(String.fromCharCode(...bytes))}`;

const send = (device: Device, path: string, raw: Uint8Array<ArrayBuffer>) =>
	device.fetch(path, { method: 'POST', raw, headers: { 'Content-Type': 'image/png' } });
async function stateOf(device: Device, path: string, raw: Uint8Array<ArrayBuffer>) {
	const answer = await send(device, path, raw);
	expect(answer.status).toBe(200);
	return ((await answer.json()) as { state: PictureState }).state;
}

/** The newest open report asking about a picture, as an admin finds it. */
async function newestAsk() {
	const { reports } = (await (await admin.get('/api/reports')).json()) as ReportList;
	const report = reports.find(({ kind, status }) => kind === 'picture' && status === 'new');
	if (!report) throw new Error('No picture waits');
	return report;
}
const decide = (admin: Device, id: number, decision: PictureVerdict) =>
	admin.post(reportPicturePath(id), {
		decision,
		...(decision === 'remove' && { rule: 'sexual' })
	});

/** What an account waits to be told. */
const noticesOf = async (device: Device) => (await device.session()).user?.notices;

/** Signed in once: an email asks for only a few codes an hour. */
let admin: Device;
beforeAll(async () => {
	admin = await signedIn(ADMIN_EMAIL);
});

describe('a picture that doesn’t pass the check', () => {
	it('is held until its owner asks, and then waits for an admin, once', async () => {
		const dana = await signedIn('pictures-dana@example.com', 'PicturesDana');
		const picture = held('dana');
		expect(await stateOf(dana, PICTURE_CHECK_API, png('fine'))).toBe('fine');
		expect(await stateOf(dana, PICTURE_CHECK_API, picture)).toBe('held');
		expect(await stateOf(dana, PICTURE_ASK_API, picture)).toBe('asked');
		expect(await stateOf(dana, PICTURE_ASK_API, picture)).toBe('asked');

		const report = await newestAsk();
		expect(report).toMatchObject({
			title: 'PicturesDana asked about a picture',
			reporter: 'PicturesDana',
			about: { kind: 'account', account: { id: dana.id, earlier: 0 } }
		});
		const seen = await admin.get(reportPicturePath(report.id));
		expect(new Uint8Array(await seen.arrayBuffer())).toEqual(picture);
		// Nobody else reaches it, or decides, the one who asked included.
		expect((await dana.get(reportPicturePath(report.id))).status).toBe(404);
		expect((await decide(dana, report.id, 'allow')).status).toBe(404);
	});

	it.for([
		['allow', 'fine'],
		['remove', 'removed'],
		['child-abuse', 'removed']
	] as const)(
		'decided %s, it is %s from then on, and no admin can open it',
		async ([decision, state]) => {
			const guest = new Device();
			const picture = held(`guest ${decision}`);
			expect(await stateOf(guest, PICTURE_ASK_API, picture)).toBe('asked');
			const report = await newestAsk();
			expect(report.title).toBe('Someone asked about a picture');
			expect((await decide(admin, report.id, decision)).status).toBe(204);
			expect(await stateOf(guest, PICTURE_CHECK_API, picture)).toBe(state);
			expect(await stateOf(guest, PICTURE_ASK_API, picture)).toBe(state);
			expect((await admin.get(reportPicturePath(report.id))).status).toBe(404);
			expect((await decide(admin, report.id, 'allow')).status).toBe(404);
			const { reports } = (await (await admin.get('/api/reports')).json()) as ReportList;
			expect(reports.find(({ id }) => id === report.id)?.status).toBe('done');
		}
	);

	it('keeps a locked copy of child abuse for about a year, and tells nobody it was reported', async () => {
		const eve = await signedIn('pictures-eve@example.com', 'PicturesEve');
		const picture = held('eve');
		await stateOf(eve, PICTURE_ASK_API, picture);
		const { id } = await newestAsk();
		await decide(admin, id, 'child-abuse');
		const box = testEnv.REPORTS.get(testEnv.REPORTS.idFromName('all'));
		const locked = (before: number) =>
			runInDurableObject(box, (_box, { storage: { sql } }) => {
				dropLocked(sql, before);
				return sql
					.exec<{ account: string; username: string; email: string; bytes: ArrayBuffer }>(
						'SELECT account, username, email, bytes FROM locked_picture WHERE report = ?',
						id
					)
					.toArray()
					.map(({ bytes, ...whose }) => ({ ...whose, bytes: new Uint8Array(bytes) }));
			});
		expect(await locked(0)).toEqual([
			{
				account: eve.id,
				username: 'PicturesEve',
				email: 'pictures-eve@example.com',
				bytes: picture
			}
		]);
		expect(await box.log(eve.id)).toEqual([]);

		// Told just what the owner of a picture removed for sexual content is.
		const ivy = await signedIn('pictures-ivy@example.com', 'PicturesIvy');
		await stateOf(ivy, PICTURE_ASK_API, held('ivy'));
		await decide(admin, (await newestAsk()).id, 'remove');
		const told = async (device: Device) => {
			const saved = (await (await device.get('/api/account/export')).json()) as {
				user: { notices: object[] };
				adminActions: object[];
			};
			return [await noticesOf(device), saved.user.notices, saved.adminActions].map((list) =>
				list?.map((line) => ({ ...line, at: undefined }))
			);
		};
		expect(await told(eve)).toEqual(await told(ivy));
		expect(await told(eve)).toMatchObject([
			[{ picture: 'removed', rule: 'sexual' }],
			[{ picture: 'removed', rule: 'sexual' }],
			[{ action: 'picture-removed', rule: 'sexual' }]
		]);
		expect(await locked(Date.now() + 1)).toEqual([]);
	});

	it('tells its owner the next time when the notice couldn’t be kept', async () => {
		const flo = await signedIn('pictures-flo@example.com', 'PicturesFlo');
		const fails = () => {
			throw new Error('down');
		};
		const down = { idFromName: fails, idFromString: fails } as never;
		const env = { ACCOUNT_EMAILS: testEnv.ACCOUNT_EMAILS, ACCOUNT_NAMES: testEnv.ACCOUNT_NAMES };
		const broken = { ...env, REPORTS: testEnv.REPORTS, ACCOUNT_USERS: down };
		await tellOwner(broken, 'flo', { account: flo.id }, 'held');
		expect(await noticesOf(flo)).toBeUndefined();
		await tellOwner(testEnv, 'flo', { account: flo.id }, 'held');
		expect(await noticesOf(flo)).toMatchObject([{ picture: 'held' }]);
	});

	it('is removed only with the rule it broke, which its owner is told', async () => {
		const gil = await signedIn('pictures-gil@example.com', 'PicturesGil');
		const picture = held('gil');
		await stateOf(gil, PICTURE_ASK_API, picture);
		const { id } = await newestAsk();
		const remove = (rule?: string) =>
			admin.post(reportPicturePath(id), { decision: 'remove', rule });
		expect((await remove()).status).toBe(400);
		expect((await remove('ugly')).status).toBe(400);
		// One about someone under 18 must be locked away and reported, never only deleted.
		expect((await remove('minors')).status).toBe(400);
		expect((await admin.get(reportPicturePath(id))).status).toBe(200);
		expect(await stateOf(gil, PICTURE_CHECK_API, picture)).toBe('asked');

		expect((await remove('ownership')).status).toBe(204);
		expect(await noticesOf(gil)).toMatchObject([{ picture: 'removed', rule: 'ownership' }]);
		const box = testEnv.REPORTS.get(testEnv.REPORTS.idFromName('all'));
		expect(await box.log(gil.id)).toMatchObject([{ action: 'picture-removed', rule: 'ownership' }]);
	});

	it('has its report closed by a decision, never by its status', async () => {
		await stateOf(new Device(), PICTURE_ASK_API, held('status'));
		const { id } = await newestAsk();
		const close = () =>
			admin.fetch(`/api/reports/${id}`, { method: 'PATCH', body: { status: 'done' } });
		expect((await close()).status).toBe(409);
		await decide(admin, id, 'allow');
		expect((await close()).status).toBe(204);
	});

	it('has a report that can be deleted only once it is decided', async () => {
		await stateOf(new Device(), PICTURE_ASK_API, held('deleted'));
		const { id } = await newestAsk();
		const drop = () => admin.fetch(`/api/reports/${id}`, { method: 'DELETE' });
		expect((await drop()).status).toBe(409);
		await decide(admin, id, 'remove');
		expect((await drop()).status).toBe(204);
	});

	it('can’t be reported as one without its picture', async () => {
		const draft = { kind: 'picture', title: 'Mine', body: 'Please' };
		expect((await new Device().post('/api/reports', draft)).status).toBe(400);
	});
});

describe('where others would see it', () => {
	it('shows a Workshop picture only to who works on the item, until an admin allows it', async () => {
		const author = await signedIn('pictures-author@example.com', 'PicturesAuthor');
		const picture = held('logo');
		const { id } = await published(author, {
			pictures: { logo: dataUrl(picture), pictures: [] }
		});
		const { item } = (await (await author.get(itemPath(id))).json()) as WorkshopPage;
		const path = picturePath(id, item.logo ?? '');
		expect((await new Device().get(path)).status).toBe(404);
		expect(await noticesOf(author)).toMatchObject([{ picture: 'held', item: item.name }]);
		const own = await author.get(path);
		expect(own.status).toBe(200);
		expect(own.headers.get('Cache-Control')).toBe('private, no-store');

		await stateOf(author, PICTURE_ASK_API, picture);
		await decide(admin, (await newestAsk()).id, 'allow');
		expect((await new Device().get(path)).status).toBe(200);
	});

	it('shows nobody a Workshop picture an admin removed', async () => {
		const author = await signedIn('pictures-no@example.com', 'PicturesNo');
		const picture = held('no');
		const { id } = await published(author, { pictures: { pictures: [dataUrl(picture)] } });
		await stateOf(author, PICTURE_ASK_API, picture);
		await decide(admin, (await newestAsk()).id, 'remove');
		expect((await author.get(picturePath(id, await sha256Hex(picture)))).status).toBe(404);
	});

	it('keeps a profile picture from friends', async () => {
		const ann = await signedIn('pictures-ann@example.com', 'PicturesAnn');
		const bob = await signedIn('pictures-bob@example.com', 'PicturesBob');
		await ann.post('/api/friends/requests', { username: 'PicturesBob' });
		await bob.post('/api/friends/accept', { id: ann.id });
		const text = JSON.stringify({ picture: dataUrl(held('bob')) });
		const body = { ref: 'picture:player', type: 'application/json', text };
		await bob.put('/api/account/docs/media/picture-0123abcd', { baseRev: 0, body });
		const path = `/api/friends/picture/${bob.id}/1`;
		expect((await ann.get(path)).status).toBe(404);
		expect((await ann.get(path)).status).toBe(404);
		// Told once, however many friends open it.
		expect(await noticesOf(bob)).toMatchObject([{ picture: 'held' }]);
	});

	it('refuses one for a room, and says why', async () => {
		const { code, host } = await openRoom();
		const put = async (picture: Uint8Array) => {
			const raw = Uint8Array.from([...new TextEncoder().encode(`${host.key}\n`), ...picture]);
			const path = roomImagePath(code, await sha256Hex(picture));
			const headers = { 'Content-Type': 'image/png' };
			return new Device().fetch(path, { method: 'PUT', raw, headers });
		};
		expect((await put(png('board'))).status).toBe(204);
		const refused = await put(held('board'));
		expect(refused.status).toBe(422);
		expect(await refused.json()).toEqual({ state: 'held' });
	});

	it('refuses a layered background that holds one', async () => {
		const { code, host } = await openRoom();
		const put = async (picture: Uint8Array) => {
			const layers = [
				{ kind: 'colour', params: {} },
				{ kind: 'picture', params: {}, picture: dataUrl(picture) }
			];
			const text = JSON.stringify({ layers });
			const path = roomBackgroundPath(code, await sha256Hex(new TextEncoder().encode(text)));
			const raw = new TextEncoder().encode(`${host.key}\n${text}`);
			return new Device().fetch(path, { method: 'PUT', raw });
		};
		// A PNG's own first bytes, so the background takes it: 16 pixels a side.
		const drawn = (rest: string) => png(`\0\0\0\rIHDR\0\0\0\x10\0\0\0\x10${rest}`);
		expect((await put(drawn('moon'))).status).toBe(204);
		const refused = await put(drawn(HELD_MARK));
		expect(refused.status).toBe(422);
		expect(await refused.json()).toEqual({ state: 'held' });
	});
});

describe('what is kept of pictures checked', () => {
	it('forgets what a deleted account was told, and no other', async () => {
		const box = testEnv.REPORTS.get(testEnv.REPORTS.idFromName('all'));
		await box.firstTold('forgotten', 'gone', 'held', Date.now());
		await box.firstTold('forgotten', 'stays', 'held', Date.now());
		await box.forget('gone');
		const accounts = await runInDurableObject(box, (_box, { storage: { sql } }) =>
			sql
				.exec<{ account: string }>("SELECT account FROM picture_told WHERE hash = 'forgotten'")
				.toArray()
		);
		expect(accounts).toEqual([{ account: 'stays' }]);
	});

	it('keeps what was decided before admins named the rule', async () => {
		const guest = new Device();
		await stateOf(guest, PICTURE_ASK_API, held('before'));
		await decide(admin, (await newestAsk()).id, 'remove');
		const box = testEnv.REPORTS.get(testEnv.REPORTS.idFromName('all'));
		const hash = await sha256Hex(held('before'));
		await runInDurableObject(box, (_box, { storage: { sql } }) => {
			sql.exec('ALTER TABLE picture DROP COLUMN rule');
			openPictureTables(sql);
		});
		expect(await box.brokenRule(hash)).toBeUndefined();
		expect(await stateOf(guest, PICTURE_CHECK_API, held('before'))).toBe('removed');
	});

	it('goes after a while, but never what an admin decided', async () => {
		const guest = new Device();
		await stateOf(guest, PICTURE_ASK_API, held('kept'));
		await decide(admin, (await newestAsk()).id, 'remove');
		await stateOf(guest, PICTURE_CHECK_API, png('old'));
		const box = testEnv.REPORTS.get(testEnv.REPORTS.idFromName('all'));
		const states = await runInDurableObject(box, (_box, { storage: { sql } }) => {
			dropChecked(sql, Date.now() + 1);
			return sql
				.exec<{ state: string }>('SELECT DISTINCT state FROM picture WHERE report IS NULL')
				.toArray();
		});
		expect(states).toEqual([]);
		expect(await stateOf(guest, PICTURE_CHECK_API, held('kept'))).toBe('removed');
	});
});
