import { describe, expect, it } from 'vitest';
import type {
	FriendsResponse,
	RequestResponse
} from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import { signedIn, testEnv, type Device } from '../testing/client.ts';
import { recordGame } from './routes.ts';

const listOf = async (device: Device): Promise<FriendsResponse> =>
	(await device.get('/api/friends')).json();
const names = (accounts: { username: string | null }[]) => accounts.map(({ username }) => username);
const block = (device: Device, who: { id: string } | { username: string }) =>
	device.post('/api/friends/block', who);

describe('blocking someone with nothing between you', () => {
	it('works from their profile, by username, whatever its capitals', async () => {
		const ann = await signedIn('ann-profile@example.com', 'AnnProfile');
		const bob = await signedIn('bob-profile@example.com', 'BobProfile');
		expect((await block(ann, { username: 'bobprofile' })).status).toBe(200);
		expect(names((await listOf(ann)).blocked)).toEqual(['BobProfile']);

		// Bob is never told: his request looks sent, and never arrives.
		const asked = await bob.post('/api/friends/requests', { username: 'AnnProfile' });
		expect(((await asked.json()) as RequestResponse).ok).toBe(true);
		const mine = await listOf(ann);
		expect([...mine.incoming, ...mine.friends]).toEqual([]);
		expect(names((await listOf(bob)).outgoing)).toEqual(['AnnProfile']);
		expect((await listOf(bob)).blocked).toEqual([]);
	});

	it('works from Recent players, and takes them off it', async () => {
		const ann = await signedIn('ann-recent@example.com', 'AnnRecent');
		const bob = await signedIn('bob-recent@example.com', 'BobRecent');
		await recordGame(testEnv, 'game-1', [{ id: ann.id }, { id: bob.id }]);
		expect(names((await listOf(ann)).recent ?? [])).toEqual(['BobRecent']);
		expect((await block(ann, { id: bob.id })).status).toBe(200);
		const after = await listOf(ann);
		expect(names(after.blocked)).toEqual(['BobRecent']);
		expect(after.recent).toEqual([]);

		// Another game together doesn't bring them back.
		await recordGame(testEnv, 'game-2', [{ id: ann.id }, { id: bob.id }]);
		expect((await listOf(ann)).recent).toEqual([]);
	});

	it('never works by an id alone, on yourself, or on a name nobody has', async () => {
		const ann = await signedIn('ann-refused@example.com', 'AnnRefused');
		const bob = await signedIn('bob-refused@example.com', 'BobRefused');
		expect((await block(ann, { id: bob.id })).status).toBe(404);
		expect((await block(ann, { username: 'annrefused' })).status).toBe(404);
		expect((await block(ann, { username: 'nobody-here' })).status).toBe(404);
		expect((await listOf(ann)).blocked).toEqual([]);
	});

	it('only Block takes a username or a recent player', async () => {
		const ann = await signedIn('ann-only@example.com', 'AnnOnly');
		const bob = await signedIn('bob-only@example.com', 'BobOnly');
		await recordGame(testEnv, 'game-3', [{ id: ann.id }, { id: bob.id }]);
		for (const action of ['accept', 'decline', 'cancel', 'remove', 'unblock']) {
			for (const who of [{ id: bob.id }, { username: 'BobOnly' }]) {
				expect((await ann.post(`/api/friends/${action}`, who)).status).toBe(404);
			}
		}
		expect((await listOf(ann)).friends).toEqual([]);
	});
});
