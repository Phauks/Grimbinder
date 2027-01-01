import { expect, it } from 'vitest';
import type { SeatId } from '../src/lib/core/model/index.ts';
import type { VoiceServerMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import { memberId, newKey, openRoom, RoomPhone } from './testing/client.ts';

const SEATS = ['s1', 's2'] as SeatId[];
const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));

type ViewMessage = Extract<VoiceServerMessage, { type: 'voice-view' }>;
const talksOf = (phone: RoomPhone) =>
	(phone.last('voice-view') as ViewMessage | undefined)?.view?.talks;

/** A room with voice on and two seated players. */
async function seatedTwo() {
	const { code, host } = await openRoom();
	const seats = SEATS.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false }));
	say(host, { type: 'publish', gameId: 'g1', state: { seats } });
	const players: { phone: RoomPhone; id: string }[] = [];
	for (const seatId of SEATS) {
		const phone = await RoomPhone.connect(code, 'player', newKey());
		say(phone, { type: 'request', name: `Player ${seatId}` });
		await phone.until(() => phone.last('player-view'), 'joining');
		const id = await memberId(phone.key);
		say(host, { type: 'seat', memberId: id, seatId });
		players.push({ phone, id });
	}
	for (const phone of [host, ...players.map((p) => p.phone)]) say(phone, { type: 'voice-ready' });
	say(host, { type: 'voice-on', on: true, kind: 'audio' });
	return { host, ann: players[0], bea: players[1] };
}

it('Back to town ends private talks, however soon it is pressed again', async () => {
	const { host, ann, bea } = await seatedTwo();
	const talk = async () => {
		await ann.phone.until(() => talksOf(ann.phone)?.may, 'talks allowed');
		say(ann.phone, { type: 'voice-talk', do: 'invite', members: [bea.id] });
		const invite = await bea.phone.until(() => talksOf(bea.phone)?.invites?.[0], 'an invite');
		say(bea.phone, { type: 'voice-talk', do: 'join', talk: invite.id });
		for (const { phone } of [ann, bea])
			await phone.until(() => talksOf(phone)?.mine?.since, 'the talk');
	};
	const over = async () => {
		for (const { phone } of [ann, bea])
			await phone.until(() => !talksOf(phone)?.mine, 'the talk to end');
	};
	const rings = () => ann.phone.messages.filter((m) => m.type === 'call-town').length;

	await talk();
	say(host, { type: 'call-town' });
	await over();
	expect(rings()).toBe(1);

	// Too soon to ring again, but the new talk still ends.
	await talk();
	say(host, { type: 'call-town' });
	await over();
	expect(rings()).toBe(1);
});
