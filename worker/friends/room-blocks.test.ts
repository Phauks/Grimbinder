import { describe, expect, it } from 'vitest';
import type {
	FriendsResponse,
	RoomBlocksRequest,
	RoomBlocksResponse
} from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import { STORYTELLER } from '../../src/lib/core/sync/room-voice.ts';
import { memberId, openRoom, RoomPhone, signedIn, type Device } from '../testing/client.ts';

const ask = async (device: Device, request: RoomBlocksRequest): Promise<string[]> => {
	const answer = await device.post('/api/friends/room-blocks', request);
	expect(answer.status).toBe(200);
	return ((await answer.json()) as RoomBlocksResponse).blocked;
};
const blockedBy = async (device: Device) =>
	((await (await device.get('/api/friends')).json()) as FriendsResponse).blocked.map(
		(person) => person.username
	);

/** `device` joins as a player; its speaker id. */
async function joins(code: string, device?: Device): Promise<string> {
	const phone = await RoomPhone.connect(code, 'player', undefined, device);
	await phone.until(() => phone.last('player-view'), 'joining');
	return memberId(phone.key);
}

describe('blocking someone in a game’s chat', () => {
	it('blocks the account behind a speaker, and names nobody', async () => {
		const { code } = await openRoom();
		const ann = await signedIn('ann-chat@example.com', 'AnnChat');
		const bob = await signedIn('bob-chat@example.com', 'BobChat');
		const [me, him, guest] = [await joins(code, ann), await joins(code, bob), await joins(code)];
		expect(await ask(ann, { code })).toEqual([]);
		expect(await ask(ann, { code, speaker: him, block: true })).toEqual([him]);
		expect(await blockedBy(ann)).toEqual(['BobChat']);
		expect(await ask(ann, { code })).toEqual([him]);
		// Bob isn't told, and it is Ann's block alone.
		expect(await ask(bob, { code })).toEqual([]);

		// A guest has no account to block, and nobody blocks themselves.
		expect(await ask(ann, { code, speaker: guest, block: true })).toEqual([him]);
		expect(await ask(ann, { code, speaker: me, block: true })).toEqual([him]);
		expect(await ask(ann, { code, speaker: 'constructor', block: true })).toEqual([him]);

		expect(await ask(ann, { code, speaker: him, block: false })).toEqual([]);
		expect(await blockedBy(ann)).toEqual([]);
	});

	it('never blocks someone who can’t be found, whose username the list would show', async () => {
		const { code } = await openRoom();
		const ann = await signedIn('ann-hidden@example.com', 'AnnHidden');
		const bob = await signedIn('bob-hidden@example.com', 'BobHidden');
		await bob.put('/api/friends/settings', { findable: false });
		await joins(code, ann);
		const him = await joins(code, bob);
		expect(await ask(ann, { code, speaker: him, block: true })).toEqual([]);
		expect(await blockedBy(ann)).toEqual([]);
	});

	it('answers only someone in the room', async () => {
		const { code } = await openRoom();
		const ann = await signedIn('ann-outside@example.com', 'AnnOutside');
		const bob = await signedIn('bob-outside@example.com', 'BobOutside');
		const him = await joins(code, bob);
		expect(await ask(ann, { code, speaker: him, block: true })).toEqual([]);
		expect(await blockedBy(ann)).toEqual([]);
		expect(await ask(ann, { code: 'nope' })).toEqual([]);
	});

	it('reaches the Storyteller too', async () => {
		const sam = await signedIn('sam-chat@example.com', 'SamChat');
		const ann = await signedIn('ann-player@example.com', 'AnnPlayer');
		const { code } = await openRoom(sam);
		await joins(code, ann);
		expect(await ask(ann, { code, speaker: STORYTELLER, block: true })).toEqual([STORYTELLER]);
		expect(await blockedBy(ann)).toEqual(['SamChat']);
	});
});
