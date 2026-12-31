import { runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';
import { REFUND_API } from '../../src/lib/core/payments/payments-api.ts';
import { FILE_ROOM } from '../../src/lib/core/payments/plans.ts';
import { FILES_PATH, MAX_FILE_BYTES } from '../../src/lib/core/protocol/account/account-files.ts';
import { MAX_SOUND_PACK_CHARS } from '../../src/lib/core/sound/sound-pack.ts';
import { itemPath } from '../../src/lib/core/workshop/workshop.ts';
import { WORKSHOP_ANSWER_API } from '../../src/lib/core/workshop/workshop-people.ts';
import { Device, goPro, signedIn, testEnv } from '../testing/client.ts';
import { publish, published } from '../testing/publish.ts';
import type { AccountEnv } from './objects.ts';

/** Uploads a small picture of its own and says how that went. */
async function upload(device: Device, name: string): Promise<number> {
	const bytes = new Uint8Array(new TextEncoder().encode(name));
	const answer = await device.fetch(`${FILES_PATH}${await sha256Hex(bytes)}`, {
		method: 'PUT',
		raw: bytes,
		headers: { 'Content-Type': 'application/octet-stream' }
	});
	return answer.status;
}

/** Makes the account hold `bytes` already, in a file it still uses. */
async function fill(id: string, bytes: number): Promise<void> {
	const users = (testEnv as unknown as AccountEnv).ACCOUNT_USERS;
	await runInDurableObject(users.get(users.idFromName(id)), (_user, state) => {
		state.storage.sql.exec(
			"INSERT OR REPLACE INTO file (hash, bytes, at) VALUES ('held', ?, ?)",
			bytes,
			Date.now()
		);
	});
}

describe("an account's pictures and sounds", () => {
	it('have 300 MB of room, 5 GB with Pro, and stay when Pro ends', async () => {
		const device = new Device();
		const id = await device.signIn('room@example.com');
		await fill(id, FILE_ROOM.free - 10);
		expect(await upload(device, 'fits')).toBe(200);
		expect(await upload(device, 'too much')).toBe(507);

		await goPro(device);
		expect(await upload(device, 'too much')).toBe(200);
		await fill(id, FILE_ROOM.pro);
		expect(await upload(device, 'more than Pro has')).toBe(507);

		// Over the free room once Pro is over: nothing goes, and nothing new fits.
		await fill(id, FILE_ROOM.free * 2);
		expect((await device.post(REFUND_API, { back: 500 })).status).toBe(200);
		expect(await upload(device, 'after')).toBe(507);
		const kept = await device.get(
			`${FILES_PATH}${await sha256Hex(new TextEncoder().encode('too much'))}`
		);
		expect(await kept.text()).toBe('too much');
	});

	it('hold the largest pack Import takes, and refuse more', async () => {
		const device = await signedIn('large-pack@example.com');
		const pack = 'x'.repeat(MAX_SOUND_PACK_CHARS);
		expect(await upload(device, pack)).toBe(200);
		const kept = await device.get(
			`${FILES_PATH}${await sha256Hex(new TextEncoder().encode(pack))}`
		);
		expect((await kept.arrayBuffer()).byteLength).toBe(pack.length);
		expect(await upload(device, 'x'.repeat(MAX_FILE_BYTES + 1))).toBe(413);
	});

	it("share their room with the account's Workshop items", async () => {
		const author = await signedIn('shares-room@example.com', 'Shares');
		const says = async (answer: Promise<Response>) => (await answer).json();
		// The account's own files fill it, so nothing goes in the Workshop.
		await fill(author.id, FILE_ROOM.free);
		expect(await says(publish(author))).toEqual({ ok: false, reason: 'no-room' });
		await fill(author.id, 0);
		const { id } = await published(author);

		// And the other way round.
		const store = testEnv.WORKSHOPS.get(testEnv.WORKSHOPS.idFromName('all'));
		const held = await store.bytesOf(author.id);
		expect(held).toBeGreaterThan(0);
		await fill(author.id, FILE_ROOM.free - held);
		expect(await upload(author, 'one more')).toBe(507);

		// A new version takes its owner's room, whoever publishes it, and so does being handed one.
		const helper = await signedIn('helps-room@example.com', 'Helps');
		const people = itemPath(id, 'people');
		await author.post(people, { action: 'invite', name: 'Helps', role: 'collaborator' });
		await helper.post(WORKSHOP_ANSWER_API, { accept: true, item: id });
		expect(await says(publish(helper, { id }))).toEqual({ ok: false, reason: 'no-room' });
		const handOver = () => says(author.post(people, { action: 'hand-over', name: 'Helps' }));
		await fill(helper.id, FILE_ROOM.free);
		expect(await handOver()).toEqual({ ok: false, reason: 'full' });
		await goPro(helper);
		expect(await handOver()).toMatchObject({ ok: true });
	});
});
