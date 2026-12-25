import { describe, expect, it } from 'vitest';
import type { FriendsResponse } from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import type { GroupChangeResponse } from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import { openRoom, signedIn, testEnv, type Device } from '../testing/client.ts';
import { friendBook } from './routes.ts';

const listOf = async (device: Device): Promise<FriendsResponse> =>
	(await device.get('/api/friends')).json();

async function friendsPair(name: string) {
	const ann = await signedIn(`ann-${name}@example.com`, `ann-${name}`);
	const bob = await signedIn(`bob-${name}@example.com`, `bob-${name}`);
	await ann.post('/api/friends/requests', { username: `bob-${name}` });
	await bob.post('/api/friends/accept', { id: ann.id });
	return { ann, bob };
}

describe('what waits for an answer', () => {
	it('counts scripts friends sent, until they are dismissed', async () => {
		const { ann, bob } = await friendsPair('script');
		expect((await listOf(bob)).counts).toEqual({ scripts: 0, groupRequests: 0 });
		await friendBook(testEnv, bob.id).receiveScript(
			ann.id,
			{ name: 'Night', hash: '#s=abc' },
			Date.now()
		);
		expect((await listOf(bob)).counts).toEqual({ scripts: 1, groupRequests: 0 });
	});

	it('counts requests to join a group for its owner alone', async () => {
		const { ann, bob } = await friendsPair('group');
		const made = (await (
			await ann.post('/api/friends/groups/create', { name: 'Tuesday' })
		).json()) as Extract<GroupChangeResponse, { ok: true }>;
		await bob.post('/api/friends/groups/join', { code: made.code });
		expect((await listOf(ann)).counts?.groupRequests).toBe(1);
		await ann.post('/api/friends/groups/approve', { code: made.code, id: bob.id });
		expect((await listOf(ann)).counts?.groupRequests).toBe(0);
		// Bob is a member now; what waits for Ann is not his to answer.
		const cat = await signedIn('cat-group@example.com', 'cat-group');
		await cat.post('/api/friends/groups/join', { code: made.code });
		expect((await listOf(ann)).counts?.groupRequests).toBe(1);
		expect((await listOf(bob)).counts?.groupRequests).toBe(0);
	});
});

describe('a room that closed', () => {
	it('takes its invites and its friends out of the game with it', async () => {
		const { ann, bob } = await friendsPair('closed');
		const { code, host } = await openRoom();
		const now = Date.now();
		await friendBook(testEnv, ann.id).joinedRoom(code, now);
		await friendBook(testEnv, bob.id).receiveInvite(ann.id, { code, title: 'Imp night' }, now);
		const before = await listOf(bob);
		expect(before.invites?.map((invite) => invite.title)).toEqual(['Imp night']);
		expect(before.presence?.[ann.id]?.inGame).toBe(true);

		host.send({ type: 'close' });
		await host.until(() => host.closed, 'the room to close');
		const after = await listOf(bob);
		expect(after.invites).toEqual([]);
		expect(after.presence?.[ann.id]?.inGame).toBeUndefined();
		expect(await friendBook(testEnv, bob.id).invites(now)).toEqual([]);
	});
});
