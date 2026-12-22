import { runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';
import {
	CHECKOUT_API,
	NOTICES_API,
	REFUND_API,
	type PaymentsPage
} from '../../src/lib/core/payments/payments-api.ts';
import { FILE_ROOM } from '../../src/lib/core/payments/plans.ts';
import { FILES_PATH } from '../../src/lib/features/account/account-files.ts';
import { itemPath } from '../../src/lib/core/workshop/workshop.ts';
import { WORKSHOP_ANSWER_API } from '../../src/lib/core/workshop/workshop-people.ts';
import { Device, signedIn, testEnv } from '../testing/client.ts';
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

/** Buys a plan from the pretend provider. Returns the subscription's id. */
async function goPro(device: Device): Promise<string> {
	const bought = await device.post(CHECKOUT_API, { plan: 'monthly' });
	const id = ((await bought.json()) as PaymentsPage).url.split('#paid/')[1];
	await device.post(
		`${NOTICES_API}practice-test`,
		{ id },
		{
			'Practice-Signature': 'practice'
		}
	);
	return id;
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
