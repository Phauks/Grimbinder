import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { AccountEnv } from './objects.ts';
import { Device, signedIn, testEnv } from '../testing/client.ts';
import type { AccountName } from './objects/name.ts';
import { MAX_OLD_NAMES } from './objects/old-names.ts';

const rename = async (device: Device, username: string): Promise<number> =>
	(await device.put('/api/account/username', { username })).status;
const pageStatus = async (username: string): Promise<number> =>
	(await new Device().get(`/api/profiles/${username}`)).status;
const nameObject = (key: string) => {
	const names = (testEnv as unknown as AccountEnv).ACCOUNT_NAMES;
	return names.get(names.idFromName(key)) as DurableObjectStub<AccountName>;
};

describe('a username an account changed', () => {
	it('is kept for it: nobody else can take it, and nobody is found by it', async () => {
		const ann = await signedIn('ann-old@example.com', 'AnnOld');
		const bob = await signedIn('bob-old@example.com', 'BobOld');
		expect(await rename(ann, 'AnnNew')).toBe(200);
		expect(await rename(bob, 'annold')).toBe(409);
		const asked = await new Device().post('/api/auth/start', {
			email: 'new-old@example.com',
			username: 'AnnOld'
		});
		expect(asked.status).toBe(409);
		expect(await pageStatus('AnnOld')).toBe(404);
		expect(await pageStatus('AnnNew')).toBe(200);

		// Ann may go back to it, and her other name is kept in its place.
		expect(await rename(ann, 'AnnOld')).toBe(200);
		expect(await rename(bob, 'AnnNew')).toBe(409);
	});

	it('is free again after 90 days', async () => {
		const ann = await signedIn('ann-later@example.com', 'AnnLater');
		const bob = await signedIn('bob-later@example.com', 'BobLater');
		await rename(ann, 'AnnMoved');
		const name = nameObject('annlater');
		await runInDurableObject(name, async (_object, state) => {
			state.storage.sql.exec('UPDATE held SET until = ?', Date.now() - 1);
		});
		expect(await runDurableObjectAlarm(name)).toBe(true);
		expect(await rename(bob, 'AnnLater')).toBe(200);
	});

	it('is freed when newer ones pass the limit, and when the account is deleted', async () => {
		const ann = await signedIn('ann-hoard@example.com', 'Hoard0');
		const bob = await signedIn('bob-hoard@example.com', 'BobHoard');
		for (let i = 1; i <= MAX_OLD_NAMES + 1; i++) expect(await rename(ann, `Hoard${i}`)).toBe(200);
		expect(await rename(bob, 'Hoard1')).toBe(409);
		expect(await rename(bob, 'Hoard0')).toBe(200);

		const { oldUsernames } = (await (await ann.get('/api/account/export')).json()) as {
			oldUsernames: { name: string }[];
		};
		expect(oldUsernames.map(({ name }) => name)).toEqual(
			Array.from({ length: MAX_OLD_NAMES }, (_, i) => `Hoard${i + 1}`)
		);
		expect((await ann.delete('/api/account')).ok).toBe(true);
		expect(await rename(bob, 'Hoard1')).toBe(200);
	});
});
