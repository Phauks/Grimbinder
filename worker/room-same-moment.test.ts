/**
 * Messages that reach a room while it waits for an answer from somewhere else (an account, a
 * friend book): whatever they changed must still be there afterwards.
 */
import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import type { HostView, PlayerView } from '../src/lib/core/sync/room-protocol.ts';
import { friendBook } from './friends/routes.ts';
import { memberId, newKey, openRoom, RoomPhone, signedIn, testEnv } from './testing/client.ts';

const hostView = (phone: RoomPhone) => phone.last('host-view') as unknown as HostView;
const joined = (phone: RoomPhone) => phone.last('player-view') as unknown as PlayerView | undefined;

/** A signed-in device whose account says it is 18 or over, as a listed game asks. */
async function adult(email: string) {
	const device = await signedIn(email);
	expect((await device.put('/api/account/adult', { adult: true })).status).toBe(200);
	return device;
}

describe('messages arriving at the same moment', () => {
	it('keep everyone who joins a listed game together', async () => {
		const { code, host } = await openRoom(await adult('listed-host@example.com'));
		host.send({
			type: 'listing',
			listing: {
				name: 'Game',
				description: '',
				tags: [],
				players: 'everyone',
				language: 'en',
				talk: 'voice'
			}
		});
		await host.until(() => host.last('listing')?.listing, 'the listing');
		// A listed game has a waiting room until its Storyteller turns it off.
		host.send({ type: 'waiting-room', on: false });
		await host.until(() => host.last('waiting')?.on === false, 'the waiting room off');
		const people = await Promise.all(
			[1, 2, 3, 4].map((n) => adult(`listed-player-${n}@example.com`))
		);
		const keys = people.map(() => newKey());

		const phones = await Promise.all(
			people.map((device, i) => RoomPhone.connect(code, 'player', keys[i], device))
		);
		await Promise.all(phones.map((phone) => phone.until(() => joined(phone), 'joining')));
		for (const [i, phone] of phones.entries()) {
			phone.send({ type: 'request', name: `Player ${i + 1}` });
			await phone.until(() => joined(phone)?.me.name, 'its name');
		}

		const members = hostView(host).members.map((m) => m.memberId);
		expect(members.toSorted()).toEqual((await Promise.all(keys.map(memberId))).toSorted());
	});

	it('keep a name given while the Storyteller hands the game to a friend', async () => {
		const storyteller = await signedIn('handing-over@example.com');
		const friend = await signedIn('taking-over@example.com');
		const now = Date.now();
		await friendBook(testEnv, storyteller.id).befriend(friend.id, now);
		await friendBook(testEnv, friend.id).befriend(storyteller.id, now);
		const { code, host } = await openRoom(storyteller);
		const theirs = await RoomPhone.connect(code, 'player', newKey(), friend);
		const other = await RoomPhone.connect(code, 'player');
		await Promise.all([theirs, other].map((p) => p.until(() => joined(p), 'joining')));
		host.send({ type: 'open-transfer', codeHash: await sha256Hex('123456'), bringGame: false });
		await host.until(() => hostView(host).transfer, 'the transfer');

		host.send({ type: 'offer-transfer', to: friend.id });
		other.send({ type: 'request', name: 'Quick' });
		await theirs.until(() => theirs.last('transfer-offer'), 'the offer');

		const id = await memberId(other.key);
		expect(hostView(host).members.find((m) => m.memberId === id)?.name).toBe('Quick');
	});
});
