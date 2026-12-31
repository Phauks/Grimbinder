import { expect, it } from 'vitest';
import { newKey, openRoom, RoomPhone } from './testing/client.ts';

// Trevor, 2026-12-23: "we could add emoji reactions", in the place of the raised hand.
it('shows a quick emoji to everyone in the call, and drops one that may not go', async () => {
	const { code, host } = await openRoom();
	const player = await RoomPhone.connect(code, 'player', newKey());
	await player.until(() => player.last('player-view'), 'joining');
	const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
	const reactions = (phone: RoomPhone) =>
		phone.messages.flatMap((m) => (m.type === 'voice-react' ? [m.emoji] : []));
	say(player, { type: 'request', name: 'Ann' });
	for (const phone of [host, player]) {
		say(phone, { type: 'voice-ready' });
		await phone.until(() => phone.last('voice-view'), 'the call');
	}

	// Before the call is on nobody can.
	expect(host.last('voice-view')!.react).toBeUndefined();
	say(host, { type: 'voice-react', emoji: '👍' });

	say(host, { type: 'voice-on', on: true, kind: 'audio' });
	await host.until(() => host.last('voice-view')!.react === true, 'the call being on');
	// Nor can someone with no seat, who only listens, though they see everyone else's.
	expect(player.last('voice-view')!.react).toBeUndefined();
	say(player, { type: 'voice-react', emoji: '❤️' });
	say(host, { type: 'voice-react', emoji: 'hello' });
	say(host, { type: 'voice-react', emoji: '😂' });
	for (const phone of [host, player]) {
		await phone.until(() => reactions(phone).length > 0, 'the reaction');
		expect(reactions(phone)).toEqual(['😂']);
	}
	expect(player.last('voice-react')!.from).toBe('storyteller');

	// Off for the room, no device has the button and none gets through.
	say(host, { type: 'voice-reactions', on: false });
	for (const phone of [host, player])
		await phone.until(() => phone.last('voice-view')!.noReactions === true, 'reactions off');
	expect(host.last('voice-view')!.react).toBeUndefined();
	say(host, { type: 'voice-react', emoji: '👍' });
	// The call going round and back on doesn't turn them on again.
	say(host, { type: 'voice-on', on: true, kind: 'video' });
	await player.until(() => !player.last('voice-view')!.noVideo, 'video on');
	expect(player.last('voice-view')!.noReactions).toBe(true);
	say(host, { type: 'voice-reactions', on: true });
	await host.until(() => host.last('voice-view')!.react === true, 'reactions on');
	expect(host.last('voice-view')!.noReactions).toBeUndefined();
	for (const phone of [host, player]) expect(reactions(phone)).toEqual(['😂']);
});

it('refuses a player who turns reactions off', async () => {
	const { code, host } = await openRoom();
	const player = await RoomPhone.connect(code, 'player', newKey());
	await player.until(() => player.last('player-view'), 'joining');
	const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
	for (const phone of [host, player]) {
		say(phone, { type: 'voice-ready' });
		await phone.until(() => phone.last('voice-view'), 'the call');
	}
	say(host, { type: 'voice-on', on: true, kind: 'audio' });
	await player.until(() => player.last('voice-view')!.on === true, 'the call being on');
	const told = player.messages.length;
	say(player, { type: 'voice-reactions', on: false });
	// Answered after it, so it has been read by then.
	say(player, { type: 'voice-ready' });
	await player.until(
		() => player.messages.slice(told).some((m) => m.type === 'voice-view'),
		'the settings again'
	);
	expect(player.last('voice-view')!.noReactions).toBeUndefined();
});
