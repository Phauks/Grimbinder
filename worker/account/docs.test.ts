import { describe, expect, it } from 'vitest';
import {
	MAX_DOC_BYTES,
	MAX_SYNC_BYTES,
	type ProfileDoc,
	type SyncResponse
} from '../../src/lib/core/protocol/account/account-protocol.ts';
import { signedIn, type Device } from '../testing/client.ts';

const save = (device: Device, id: string, baseRev: number, body: unknown) =>
	device.put(`/api/account/docs/script/${id}`, { baseRev, body });

const list = async (device: Device) =>
	((await (await device.get('/api/account/docs/script')).json()) as { docs: ProfileDoc[] }).docs;

describe("an account's documents", () => {
	it('are its own: another account neither sees nor changes them', async () => {
		const ann = await signedIn('ann@example.com');
		const bob = await signedIn('bob@example.com');
		expect((await save(ann, 'mine', 0, ['imp'])).status).toBe(200);
		expect(await list(bob)).toEqual([]);
		expect((await save(bob, 'mine', 0, ['poisoner'])).status).toBe(200);
		expect(await list(ann)).toMatchObject([{ id: 'mine', body: ['imp'] }]);
	});

	it('refuse a save made from an old copy, and answer with the newest', async () => {
		const phone = await signedIn('clash@example.com');
		const laptop = await signedIn('clash@example.com');
		await save(phone, 'a', 0, 'first');
		expect((await save(laptop, 'a', 1, 'laptop')).status).toBe(200);
		const late = await save(phone, 'a', 1, 'phone');
		expect(late.status).toBe(409);
		expect(await late.json()).toMatchObject({ rev: 2, body: 'laptop' });
		expect(await list(phone)).toMatchObject([{ rev: 2, body: 'laptop' }]);
	});

	it('hold as much as Import takes, alone and in a sync, and refuse more', async () => {
		const device = await signedIn('large@example.com');
		// Three bytes a character, the most the database is ever given.
		const largest = '\u6708'.repeat(MAX_DOC_BYTES - 2);
		expect((await save(device, 'alone', 0, largest)).status).toBe(200);
		expect((await save(device, 'more', 0, `${largest}.`)).status).toBe(413);

		const script = 'x'.repeat(MAX_DOC_BYTES - 2);
		const small = 'x'.repeat(MAX_SYNC_BYTES - MAX_DOC_BYTES - 400);
		const answer = await device.post('/api/account/sync', {
			since: 0,
			changes: [
				{ kind: 'script', id: 'large', baseRev: 0, body: script },
				{ kind: 'script', id: 'small', baseRev: 0, body: small }
			],
			kinds: ['script']
		});
		const { results } = (await answer.json()) as SyncResponse;
		expect(results.map((result) => result.status)).toEqual(['saved', 'saved']);

		// Another device gets them all, over as many answers as it takes.
		const other = await signedIn('large@example.com');
		const sizes: Record<string, number> = {};
		for (let since = 0, more = true; more;) {
			const page = (await (
				await other.post('/api/account/sync', { since, changes: [], kinds: ['script'] })
			).json()) as SyncResponse;
			for (const doc of page.changes) sizes[doc.id] = (doc.body as string).length;
			({ cursor: since, more } = page);
		}
		expect(sizes).toEqual({
			alone: largest.length,
			large: script.length,
			small: small.length
		});
	});

	it('need a signed-in session', async () => {
		const device = await signedIn('gone@example.com');
		device.cookie = undefined;
		expect((await device.get('/api/account/docs/script')).status).toBe(401);
		expect((await save(device, 'a', 0, 'x')).status).toBe(401);
	});

	it('sync: each device gets what changed since it last asked, deletions included', async () => {
		const phone = await signedIn('sync@example.com');
		const laptop = await signedIn('sync@example.com');
		const sync = async (device: Device, since: number, changes: unknown[] = []) =>
			(await (
				await device.post('/api/account/sync', { since, changes, kinds: ['script'] })
			).json()) as SyncResponse;

		const pushed = await sync(phone, 0, [
			{ kind: 'script', id: 'a', baseRev: 0, body: 'A' },
			{ kind: 'script', id: 'b', baseRev: 0, body: 'B' }
		]);
		expect(pushed.results.map((r) => r.status)).toEqual(['saved', 'saved']);

		const first = await sync(laptop, 0);
		expect(first.changes.map((d) => d.id)).toEqual(['a', 'b']);
		expect((await sync(laptop, first.cursor)).changes).toEqual([]);

		await sync(phone, pushed.cursor, [{ kind: 'script', id: 'a', baseRev: 1, deleted: true }]);
		const next = await sync(laptop, first.cursor);
		expect(next.changes).toMatchObject([{ id: 'a', deleted: true, rev: 2 }]);
		expect(next.changes[0]).not.toHaveProperty('body');
	});
});
