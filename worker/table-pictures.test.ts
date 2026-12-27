import { beforeAll, describe, expect, it } from 'vitest';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { SITE_URL } from '../src/lib/core/brand.ts';
import type { ReportList } from '../src/lib/core/protocol/reports/reports-protocol.ts';
import { FILE_ROOM } from '../src/lib/core/payments/plans.ts';
import {
	PICTURE_HELD_STATUS,
	PICTURE_LINK_API
} from '../src/lib/core/protocol/pictures/picture-check.ts';
import { ADMIN_LOG_API, type AdminLog } from '../src/lib/core/protocol/admin/act-protocol.ts';
import {
	TABLE_PICTURES_API,
	type TablePictureAnswer
} from '../src/lib/core/tabletop-simulator/pictures.ts';
import { runInDurableObject } from 'cloudflare:test';
import { reportPicturePath } from '../src/lib/core/protocol/pictures/picture-check.ts';
import type { PictureVerdict } from '../src/lib/core/protocol/pictures/picture-check.ts';
import type { AccountEnv } from './account/objects.ts';
import { AccountFiles } from './account/objects/files.ts';
import { ADMIN_EMAIL, Device, signedIn, testEnv } from './testing/client.ts';
import { HELD_MARK } from './testing/picture-checker.ts';

/** A PNG as far as its first bytes say, with `words` in it. */
const png = (words: string) =>
	new Uint8Array([0x89, 0x50, 0x4e, 0x47, ...new TextEncoder().encode(words)]);

async function upload(device: Device, bytes: Uint8Array<ArrayBuffer>): Promise<Response> {
	return device.fetch(`${TABLE_PICTURES_API}/${await sha256Hex(bytes)}`, {
		method: 'PUT',
		raw: bytes,
		headers: { 'Content-Type': 'application/octet-stream' }
	});
}

/** Signed in once: an email asks for only a few codes an hour. */
let admin: Device;
beforeAll(async () => {
	admin = await signedIn(ADMIN_EMAIL);
});

async function uploaded(device: Device, words: string): Promise<string> {
	const answer = await upload(device, png(words));
	expect(answer.status).toBe(200);
	return ((await answer.json()) as TablePictureAnswer).path;
}

describe("an exported table's pictures", () => {
	it('load for anyone with the link, which never says whose they are', async () => {
		const device = new Device();
		const id = await device.signIn('table@example.com');
		const path = await uploaded(device, 'seer');
		expect(path).not.toContain(id);
		expect(await uploaded(device, 'seer')).toBe(path);

		const got = await new Device().get(path);
		expect(got.status).toBe(200);
		expect(got.headers.get('Content-Type')).toBe('image/png');
		expect(new Uint8Array(await got.arrayBuffer())).toEqual(png('seer'));
	});

	it('go when their account deletes them, or itself', async () => {
		const device = new Device();
		await device.signIn('table-deletes@example.com');
		const first = await uploaded(device, 'first');
		expect((await device.delete(TABLE_PICTURES_API)).status).toBe(200);
		expect((await device.get(first)).status).toBe(404);

		const second = await uploaded(device, 'second');
		expect((await device.delete('/api/account')).status).toBe(200);
		expect((await device.get(second)).status).toBe(404);
	});

	it('are refused signed out, when not a picture, held by the check, or out of room', async () => {
		expect((await upload(new Device(), png('nobody'))).status).toBe(401);
		const device = new Device();
		const id = await device.signIn('table-refused@example.com');
		expect((await upload(device, new TextEncoder().encode('<svg/>'))).status).toBe(415);
		expect((await upload(device, png(HELD_MARK))).status).toBe(PICTURE_HELD_STATUS);

		const users = (testEnv as unknown as AccountEnv).ACCOUNT_USERS;
		await runInDurableObject(users.get(users.idFromName(id)), (_user, state) => {
			state.storage.sql.exec(
				"INSERT INTO file (hash, bytes, at) VALUES ('held', ?, ?)",
				FILE_ROOM.free,
				Date.now()
			);
		});
		expect((await upload(device, png('no room'))).status).toBe(507);
	});

	it('are refused from a suspended account', async () => {
		const device = await signedIn('table-suspended@example.com', 'TableSuspended');
		const act = { action: 'suspend', account: device.id, rule: 'other', reason: 'Test.', days: 1 };
		expect((await admin.post('/api/admin/act', act)).status).toBe(200);
		expect((await upload(device, png('suspended'))).status).toBe(403);
	});

	it('come back under new links once deleted, so the old ones stay gone', async () => {
		const device = new Device();
		await device.signIn('table-again@example.com');
		const before = await uploaded(device, 'again');
		await device.delete(TABLE_PICTURES_API);
		const after = await uploaded(device, 'again');
		expect(after).not.toBe(before);
		expect((await device.get(before)).status).toBe(404);
		expect((await device.get(after)).status).toBe(200);
	});

	it('are not left behind by an upload that ends after they were deleted', async () => {
		const users = (testEnv as unknown as AccountEnv).ACCOUNT_USERS;
		await runInDurableObject(users.get(users.newUniqueId()), async (_user, state) => {
			const kept = new Set<string>();
			let arrive = () => {};
			const arrived = new Promise<void>((resolve) => (arrive = resolve));
			const slow = {
				put: async (key: string) => {
					await arrived;
					kept.add(key);
				},
				delete: async (keys: string | string[]) => [keys].flat().forEach((key) => kept.delete(key)),
				list: async () => ({ objects: [...kept].map((key) => ({ key })) })
			} as unknown as R2Bucket;
			const files = new AccountFiles(state.storage.sql, slow, () => 'someone');
			files.createTable();
			const bytes = png('late');
			const upload = files.putTablePicture(await sha256Hex(bytes), bytes.buffer, 1000);
			// The upload is past its own first steps, and waiting for the bucket.
			await expect.poll(() => files.used()).toBeGreaterThan(0);
			await files.clearTablePictures();
			arrive();
			expect(await upload).toEqual({ refused: 'unavailable' });
			expect([...kept]).toEqual([]);
		});
	});

	it('are listed by link in Download my data', async () => {
		const device = new Device();
		await device.signIn('table-export@example.com');
		const path = await uploaded(device, 'exported');
		const data = JSON.parse(await (await device.get('/api/account/export')).text()) as {
			tablePictures: string[];
		};
		expect(data.tablePictures).toEqual([`${SITE_URL}${path}`]);
	});
});

describe('an admin with the link of a table picture', () => {
	const open = async (from: Device, link: string) => from.post(PICTURE_LINK_API, { link });
	const opened = async (link: string) =>
		((await (await open(admin, link)).json()) as { report?: number }).report;
	const decide = (report: number, decision: PictureVerdict) =>
		admin.post(reportPicturePath(report), {
			decision,
			...(decision === 'remove' && { rule: 'ownership' })
		});
	const noticesOf = async (device: Device) => (await device.session()).user?.notices;

	it('hides it at once, finds whose it is, and removes it, which its owner is told', async () => {
		const owner = await signedIn('table-owner@example.com', 'TableOwner');
		const path = await uploaded(owner, 'reported');
		expect((await open(owner, path)).status).toBe(404);

		const report = (await opened(`https://example.com${path}`))!;
		expect((await owner.get(path)).status).toBe(404);
		expect(await opened(path)).toBe(report);
		const { reports } = (await (await admin.get('/api/reports')).json()) as ReportList;
		expect(reports.find(({ id }) => id === report)?.about?.account).toMatchObject({
			id: owner.id
		});
		expect(await noticesOf(owner)).toBeUndefined();
		// The admin log has its report alone, so nothing of it shows in the owner's data.
		const { lines } = (await (await admin.post(ADMIN_LOG_API)).json()) as AdminLog;
		const [line, ...others] = lines.filter((each) => each.report === report);
		expect([line.action, line.account, others]).toEqual(['picture-opened', undefined, []]);

		expect((await decide(report, 'remove')).status).toBe(204);
		expect((await owner.get(path)).status).toBe(404);
		expect(await noticesOf(owner)).toMatchObject([
			{ picture: 'removed', table: true, rule: 'ownership' }
		]);
		expect(await opened(path)).toBeUndefined();
	});

	it('keeps it hidden until someone decides: its report can’t be deleted before', async () => {
		const owner = await signedIn('table-undecided@example.com', 'TableUndecided');
		const path = await uploaded(owner, 'undecided');
		const report = (await opened(path))!;
		const drop = () => admin.fetch(`/api/reports/${report}`, { method: 'DELETE' });
		expect((await drop()).status).toBe(409);
		expect((await owner.get(path)).status).toBe(404);
		await decide(report, 'remove');
		expect((await drop()).status).toBe(204);
		expect((await owner.get(path)).status).toBe(404);
	});

	it('shows it again when nothing is wrong with it', async () => {
		const owner = await signedIn('table-allowed@example.com', 'TableAllowed');
		const path = await uploaded(owner, 'allowed');
		await decide((await opened(path))!, 'allow');
		expect((await owner.get(path)).status).toBe(200);
		expect(await noticesOf(owner)).toBeUndefined();
	});

	it('never lets its owner learn that it was reported as child abuse', async () => {
		const owner = await signedIn('table-locked@example.com', 'TableLocked');
		const path = await uploaded(owner, 'locked');
		await decide((await opened(path))!, 'child-abuse');
		expect((await owner.get(path)).status).toBe(404);
		expect(await noticesOf(owner)).toBeUndefined();
		const data = await (await owner.get('/api/account/export')).text();
		expect(data).not.toContain('Tabletop Simulator picture');
		expect(data).not.toContain('picture-removed');
	});
});

it('an owner is told when the check holds a table picture that was online', async () => {
	const owner = await signedIn('table-held@example.com', 'TableHeld');
	const path = await uploaded(owner, 'later held');
	const box = testEnv.REPORTS.get(testEnv.REPORTS.idFromName('all'));
	await runInDurableObject(box, (_box, { storage: { sql } }) => {
		sql.exec("UPDATE picture SET state = 'held' WHERE hash = ?", path.split('/').at(-1)!);
	});
	expect((await new Device().get(path)).status).toBe(404);
	expect((await owner.session()).user?.notices).toMatchObject([{ picture: 'held', table: true }]);
});
