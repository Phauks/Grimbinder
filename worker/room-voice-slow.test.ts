import { runInDurableObject } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { newKey, openRoom, RoomPhone, testEnv } from './testing/client.ts';

// There is no call service here, so the call's own record of who is in it is written by hand.
it('says whose connection is slow to a device that opens the call, and that none is once it is off', async () => {
	const { code, host } = await openRoom();
	const player = await RoomPhone.connect(code, 'player', newKey());
	await player.until(() => player.last('player-view'), 'joining');
	const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
	const slow = () => player.last('voice-slows')?.speakers as string[] | undefined;

	say(host, { type: 'voice-ready' });
	say(host, { type: 'voice-on', on: true, kind: 'audio' });
	await host.until(() => host.last('voice-view')?.on === true, 'the call');
	const rooms = testEnv.ROOMS;
	await runInDurableObject(rooms.get(rooms.idFromName(code)), (_room, { storage }) =>
		storage.put('voice-sfu', {
			pubs: {
				ann: { sessionId: 'a', tracks: [], slow: true },
				bob: { sessionId: 'b', tracks: [] }
			},
			pulls: {},
			pending: {},
			dirty: {}
		})
	);

	say(player, { type: 'voice-ready' });
	await player.until(() => slow()?.length, 'who is slow');
	expect(slow()).toEqual(['ann']);

	say(host, { type: 'voice-on', on: false, kind: 'audio' });
	await player.until(() => slow()?.length === 0, 'nobody slow');
});
