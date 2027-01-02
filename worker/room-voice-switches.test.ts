import { expect, it } from 'vitest';
import { newKey, openRoom, RoomPhone } from './testing/client.ts';

// Room Settings are everyone's to see and only the room's runner's to change (Trevor,
// 2026-12-23: "Players should be allowed to see this, but not edit").
it("shows a player the room's call settings, and refuses their changes", async () => {
	const { code, host } = await openRoom();
	const player = await RoomPhone.connect(code, 'player', newKey());
	await player.until(() => player.last('player-view'), 'joining');
	const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
	say(player, { type: 'request', name: 'Ann' });
	for (const phone of [host, player]) {
		say(phone, { type: 'voice-ready' });
		await phone.until(() => phone.last('voice-view'), 'the call');
	}
	const settings = () => {
		const { on, noVoice, noVideo, noChat, external, discord } = player.last('voice-view')!;
		const talk = (player.last('voice-moderation')?.view as { talk?: { vote?: string } })?.talk;
		return { on, noVoice, noVideo, noChat, external, discord, talk };
	};

	say(host, { type: 'voice-on', on: true, kind: 'audio' });
	say(host, { type: 'voice-nomination-talk', part: 'vote', choice: 'host' });
	await player.until(
		() => settings().on === true && settings().talk?.vote === 'host',
		'the settings'
	);
	const before = settings();
	expect(before).toMatchObject({ noVideo: true, talk: { vote: 'host' } });
	expect(before.noVoice).toBeUndefined();

	say(player, { type: 'voice-on', on: false, kind: 'audio' });
	say(player, { type: 'voice-on', on: true, kind: 'video' });
	say(player, { type: 'voice-on', on: true, kind: 'chat' });
	say(player, { type: 'voice-discord', external: true });
	say(player, { type: 'voice-discord', external: true, link: 'https://discord.gg/abcdef' });
	say(player, { type: 'voice-record', on: true });
	say(player, { type: 'voice-nomination-talk', part: 'vote' });
	// Answered after them, so they have been read by then.
	const told = player.messages.length;
	say(player, { type: 'voice-ready' });
	const since = () => player.messages.slice(told).map((m) => m.type);
	await player.until(
		() => since().includes('voice-view') && since().includes('voice-moderation'),
		'the settings again'
	);
	expect(settings()).toEqual(before);
});

// Trevor, 2027-01-02: "allow opening an external call that does not require adding a link".
it('tells everyone the call is external, with a link or none', async () => {
	const { code, host } = await openRoom();
	const player = await RoomPhone.connect(code, 'player', newKey());
	await player.until(() => player.last('player-view'), 'joining');
	const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
	say(player, { type: 'request', name: 'Ann' });
	for (const phone of [host, player]) {
		say(phone, { type: 'voice-ready' });
		await phone.until(() => phone.last('voice-view'), 'the call');
	}
	const view = () => player.last('voice-view')!;
	const link = 'https://discord.gg/abcdef';

	say(host, { type: 'voice-discord', external: true });
	await player.until(() => view().external === true, 'the external call');
	expect(view()).toMatchObject({ on: true, noVoice: true, noVideo: true });
	expect(view().discord).toBeUndefined();

	say(host, { type: 'voice-discord', external: true, link });
	await player.until(() => view().discord === link, 'its link');
	expect(view().external).toBe(true);

	say(host, { type: 'voice-discord' });
	await player.until(() => view().external === undefined, 'the call in the app');
	expect(view().discord).toBeUndefined();
	expect(view().noVoice).toBeUndefined();
});

// Trevor, 2027-01-02: "video sharing and reactions should be able to be used without having the
// webcam enabled or on".
it('has quick emoji and screen sharing with voice and video off', async () => {
	const { code, host } = await openRoom();
	const player = await RoomPhone.connect(code, 'player', newKey());
	await player.until(() => player.last('player-view'), 'joining');
	const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
	for (const phone of [host, player]) {
		say(phone, { type: 'voice-ready' });
		await phone.until(() => phone.last('voice-view'), 'the call');
	}
	say(host, { type: 'voice-reactions', on: true });
	await host.until(() => host.last('voice-view')!.react === true, 'reactions');
	expect(host.last('voice-view')).toMatchObject({ on: true, noVoice: true, noVideo: true });
	expect(host.last('voice-view')!.noChat).toBe(true);
	say(host, { type: 'voice-react', emoji: '👍' });
	await player.until(() => player.last('voice-react'), 'the reaction');

	say(host, { type: 'voice-screens', on: true });
	await host.until(() => host.last('voice-view')!.mayShare === true, 'screen sharing');
	say(host, { type: 'voice-reactions', on: false });
	await host.until(() => host.last('voice-view')!.noReactions === true, 'reactions off');
	expect(host.last('voice-view')!.screens).toBe(true);
	say(host, { type: 'voice-screens', on: false });
	await player.until(() => player.last('voice-view')!.on === false, 'nothing on');
});
