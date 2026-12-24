/** Town messages reach every device in the room, whenever it connected (Trevor, 2026-12-24). */
import { expect, it } from 'vitest';
import { ROOM_PING } from '../src/lib/core/sync/room-ping.ts';
import { newKey, openRoom, RoomPhone, signedIn, type FromRoom } from './testing/client.ts';

const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
const heard = (phone: RoomPhone) =>
	phone.messages
		.filter((m) => m.type === 'voice-chat')
		.map((m) => (m as FromRoom & { message: { text: string } }).message.text);

it('reaches a device that asked for the call in the same breath as its hello', async () => {
	const { code, host } = await openRoom();
	say(host, { type: 'voice-ready' });
	say(host, { type: 'voice-on', on: true, kind: 'chat' });
	await host.until(() => host.last('voice-view')?.on, 'chat on');
	// As the app does on every connection: hello, then voice-ready at once.
	const phones = await Promise.all(
		Array.from({ length: 15 }, async () => {
			const phone = await RoomPhone.connect(code, 'player', newKey());
			say(phone, { type: 'voice-ready' });
			return phone;
		})
	);
	for (const [n, phone] of phones.entries())
		await phone.until(() => phone.last('voice-view'), `the call on device ${n + 1}`);
	say(host, { type: 'voice-chat', text: 'Good morning' });
	for (const phone of phones) await phone.until(() => heard(phone).length, 'the message');
	expect(phones.map(heard)).toEqual(phones.map(() => ['Good morning']));
});

it('answers a device that asks whether it is still connected', async () => {
	const { code } = await openRoom();
	const phone = await RoomPhone.connect(code, 'player', newKey());
	phone.sendRaw(ROOM_PING);
	await phone.until(() => phone.last('pong'), 'the answer');
});

it('reaches people who join a listed game, whose accounts are asked first', async () => {
	const adult = async (email: string) => {
		const device = await signedIn(email);
		expect((await device.put('/api/account/adult', { adult: true })).status).toBe(200);
		return device;
	};
	const { code, host } = await openRoom(await adult('chat-host@example.com'));
	const listing = { name: 'Game', description: '', tags: [], language: 'en', talk: 'voice' };
	say(host, { type: 'listing', listing });
	await host.until(() => host.last('listing')?.listing, 'the listing');
	// They join the game itself, not its waiting room.
	say(host, { type: 'waiting-room', on: false });
	say(host, { type: 'voice-ready' });
	say(host, { type: 'voice-on', on: true, kind: 'chat' });
	await host.until(() => host.last('voice-view')?.on, 'chat on');
	const people = await Promise.all([1, 2, 3].map((n) => adult(`chat-player-${n}@example.com`)));
	const phones = await Promise.all(
		people.map(async (device) => {
			const phone = await RoomPhone.connect(code, 'player', newKey(), device);
			say(phone, { type: 'voice-ready' });
			return phone;
		})
	);
	for (const [n, phone] of phones.entries())
		await phone.until(() => phone.last('voice-view'), `the call on device ${n + 1}`);
	say(host, { type: 'voice-chat', text: 'Good morning' });
	for (const phone of phones) await phone.until(() => heard(phone).length, 'the message');
});
