/** The call, chat and stream of a room with several towns (plan M246). */
import { expect, it } from 'vitest';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { newKey, RoomPhone, type FromRoom } from './testing/client.ts';
import { twoTowns } from './testing/two-towns.ts';

const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
const phase = (phone: RoomPhone) =>
	(phone.last('voice-view')?.view as { phase: string } | undefined)?.phase;
const heard = (phone: RoomPhone) =>
	phone.messages
		.filter((m) => m.type === 'voice-chat')
		.map((m) => (m as FromRoom & { message: { text: string } }).message.text);

/** Two towns with chat on, their Storyteller in the first. */
async function talking() {
	const room = await twoTowns();
	const everyone = [room.morgan, ...room.phones];
	for (const device of everyone) say(device, { type: 'voice-ready' });
	say(room.morgan, { type: 'voice-on', on: true, kind: 'chat' });
	for (const device of everyone) await device.until(() => device.last('voice-view')?.on, 'chat on');
	return room;
}

it('keeps what is written in the town it was written in', async () => {
	const { morgan, phones } = await talking();
	const [ana, bo] = phones;
	say(morgan, { type: 'voice-chat', text: 'To the first' });
	await ana.until(() => heard(ana).length, 'the first town’s');
	say(morgan, { type: 'open-game-town', town: 1 });
	await morgan.until(() => morgan.last('game-towns')?.open === 1, 'the second town');
	say(morgan, { type: 'voice-chat', text: 'To the second' });
	await bo.until(() => heard(bo).length, 'the second town’s');
	say(bo, { type: 'voice-chat', text: 'From Bo' });
	await morgan.until(() => heard(morgan).includes('From Bo'), 'Bo’s');
	expect(heard(ana)).toEqual(['To the first']);
	expect(heard(bo)).toEqual(['To the second', 'From Bo']);
});

it('has its night in one town alone, and a player who moves follows it', async () => {
	const { morgan, phones } = await talking();
	const [ana, bo] = phones;
	say(morgan, { type: 'open-game-town', town: 1 });
	await morgan.until(() => morgan.last('game-towns')?.open === 1, 'the second town');
	say(morgan, { type: 'voice-phase', phase: 'night' });
	await bo.until(() => phase(bo) === 'night', 'night in the second town');
	expect(phase(ana)).toBe('day');
	say(morgan, {
		type: 'move-between-towns',
		moves: [{ from: 0, seatId: 's1', to: 1, onto: 's2' }]
	});
	await ana.until(() => phase(ana) === 'night', 'the second town’s night');
});

it('streams the town its streamer is in, or the one they chose', async () => {
	const { code, morgan, phones } = await talking();
	const [ana, bo] = phones;
	const secret = newKey() + newKey();
	say(morgan, { type: 'stream-allow', on: true });
	await ana.until(() => ana.last('stream-status')?.on, 'streaming allowed');
	const hash = await sha256Hex(secret);
	say(ana, { type: 'stream-start', hash, agreed: true, adult: true, layout: 'table' });
	await ana.until(() => ana.last('stream-status')?.live, 'the stream');
	const page = await RoomPhone.connect(code, 'stream', secret);
	type Seats = { person?: { name: string } }[];
	const shown = () =>
		((page.last('stream-view')?.seats ?? []) as Seats).flatMap((s) => s.person?.name ?? []);
	for (const phone of phones)
		say(phone, { type: 'stream-me', voice: true, camera: false, adult: true });
	await page.until(() => shown().join() === 'Ana', 'the first town');

	say(ana, { type: 'stream-town', town: 1 });
	await page.until(() => shown().join() === 'Bo', 'the second town');
	// Only its streamer chooses.
	say(bo, { type: 'stream-town', town: 0 });
	say(ana, { type: 'stream-town', town: null });
	await page.until(() => shown().join() === 'Ana', 'the town she is in');

	// Moving ends neither the stream nor anyone's yes, and the page goes along.
	say(morgan, {
		type: 'move-between-towns',
		moves: [{ from: 0, seatId: 's1', to: 1, onto: 's2' }]
	});
	await page.until(() => shown().join() === 'Bo,Ana', 'the town she moved to');
	expect(page.messages.some((m) => m.type === 'stream-over')).toBe(false);
});
