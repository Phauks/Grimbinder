import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { FILE_ROOM } from '../src/lib/core/payments/plans.ts';
import { PICTURE_HELD_STATUS } from '../src/lib/core/protocol/pictures/picture-check.ts';
import {
	TABLE_PICTURES_API,
	type TablePictureAnswer
} from '../src/lib/core/tabletop-simulator/pictures.ts';
import { runInDurableObject } from 'cloudflare:test';
import type { AccountEnv } from './account/objects.ts';
import { Device, testEnv } from './testing/client.ts';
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
});
