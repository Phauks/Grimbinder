import { runDurableObjectAlarm } from 'cloudflare:test';
import { expect, it } from 'vitest';
import { LIVE_AWAY_MS, SLOW_AWAY_MS } from '../src/lib/core/sync/room-stand-in.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { Device, RoomPhone, testEnv } from './testing/client.ts';
import { inRoom, seatedRoom, SECRET, slowRoom, view } from './testing/slow-room.ts';

const stored = (code: string) => inRoom(code, (storage) => storage.get<RoomState>('room'));

/** The Storyteller closes the app, and three days go by, or `ms`. */
async function storytellerGoes(code: string, host: RoomPhone, ms = SLOW_AWAY_MS): Promise<void> {
	host.close();
	await expect.poll(async () => (await stored(code))?.storytellerLeftAt).toBeDefined();
	await inRoom(code, async (storage) => {
		const now = (await storage.get<RoomState>('room'))!;
		const storytellerLeftAt = now.storytellerLeftAt! - ms;
		await storage.put('room', { ...now, storytellerLeftAt });
	});
}

/** Dan's device asks for the room, as the one the players chose. */
async function claims(code: string, dan: RoomPhone): Promise<RoomPhone> {
	const claim = await RoomPhone.connect(code, 'claim', undefined, new Device(), {
		member: dan.key
	});
	claim.send({ type: 'take-room', offer: true });
	return claim;
}

it('gives a slow game to who the players chose, and its grimoire to nobody else', async () => {
	const { code, host, phones } = await slowRoom();
	const [ana, bo, dan] = phones;
	await storytellerGoes(code, host);
	dan.send({ type: 'stand-in', on: true });
	await ana.until(() => view(ana)?.standIn?.offer, 'the offer');
	ana.send({ type: 'stand-in-agree', to: 'Dan', on: true });
	await dan.until(() => view(dan)?.standIn?.offer?.agreed === 1, 'the first yes');

	// One of two is not most of them.
	const early = await claims(code, dan);
	await early.until(() => early.last('transfer-refused'), 'being refused');

	bo.send({ type: 'stand-in-agree', to: 'Dan', on: true });
	await dan.until(() => view(dan)?.standIn?.take, 'the second yes');
	// Only the one they chose may take it.
	const other = await claims(code, ana);
	await other.until(() => other.last('transfer-refused'), 'being refused');

	const claim = await claims(code, dan);
	await claim.until(() => claim.last('transferred'), 'the room');
	expect(claim.last('transferred')).toMatchObject({
		grimoire: { saved: { secret: SECRET } },
		slow: { days: 2, nights: 1, standIn: true }
	});
	for (const phone of [...phones, early, other])
		expect(JSON.stringify(phone.messages)).not.toContain(SECRET);

	// Dan's device runs the room now, and the old Storyteller's no longer does.
	const now = await RoomPhone.connect(code, 'host', claim.key);
	await now.until(() => now.last('host-view'), 'running the room');
	const before = await RoomPhone.connect(code, 'host', host.key);
	await before.until(() => before.closed, 'being told');
	expect(before.last('handed-over')).toBeDefined();
});

it('ends the offer when the Storyteller comes back', async () => {
	const { code, host, phones } = await slowRoom();
	const [ana, , dan] = phones;
	await storytellerGoes(code, host);
	dan.send({ type: 'stand-in', on: true });
	await ana.until(() => view(ana)?.standIn?.offer, 'the offer');
	const back = await RoomPhone.connect(code, 'host', host.key);
	await back.until(() => back.last('host-view'), 'being back');
	await ana.until(() => !view(ana)?.standIn, 'the offer to end');
	expect(await stored(code)).not.toHaveProperty('standIn');
});

/** The room's alarm rings. */
const alarm = (code: string) =>
	runDurableObjectAlarm(testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code)));

it('tells an evening’s players after three minutes, with nobody doing anything', async () => {
	const { code, host, phones } = await seatedRoom({ standIn: true });
	const [ana, , dan] = phones;
	await storytellerGoes(code, host, 0);
	const [left, rings] = await inRoom(code, async (storage) => [
		(await storage.get<RoomState>('room'))!.storytellerLeftAt!,
		await storage.getAlarm()
	]);
	expect(rings).toBe(left + LIVE_AWAY_MS);
	await inRoom(code, async (storage) => {
		const now = (await storage.get<RoomState>('room'))!;
		await storage.put('room', { ...now, storytellerLeftAt: left - LIVE_AWAY_MS });
	});
	expect(view(ana)?.standIn).toBeUndefined();
	await alarm(code);
	await dan.until(() => view(dan)?.standIn?.mayOffer, 'the card');
	await ana.until(() => view(ana)?.standIn, 'the card');
	expect(view(ana)?.standIn?.mayOffer).toBeUndefined();
	// The room goes on, and still expires.
	expect(await stored(code)).toBeDefined();
	expect(await inRoom(code, (storage) => storage.getAlarm())).toBeGreaterThan(left + LIVE_AWAY_MS);
});

it('gives an evening’s game to a player when nobody is watching, without their seat', async () => {
	const { code, host, phones } = await seatedRoom({ standIn: true });
	const [ana, bo, dan] = phones;
	await storytellerGoes(code, host, LIVE_AWAY_MS);
	ana.send({ type: 'stand-in', on: true });
	dan.close();
	await expect
		.poll(async () => {
			ana.send({ type: 'stand-in', on: true });
			return (await stored(code))?.standIn?.seated;
		})
		.toBe(true);
	await bo.until(() => view(bo)?.standIn?.offer?.seated, 'the offer');
	bo.send({ type: 'stand-in-agree', to: 'Ana', on: true });
	await ana.until(() => view(ana)?.standIn?.take, 'the yes');
	const claim = await claims(code, ana);
	await claim.until(() => claim.last('transferred'), 'the room');
	expect(claim.last('transferred')).toMatchObject({ grimoire: { saved: { secret: SECRET } } });
	expect(JSON.stringify(bo.messages)).not.toContain(SECRET);
	const room = await stored(code);
	expect(room!.members.map((m) => m.name)).toEqual(['Bo', 'Dan']);
	// The new Storyteller's device has the game now, so the room lets its copy go when it's over.
	expect(room).not.toHaveProperty('standIn');
});

it('keeps no grimoire of a game whose Storyteller turned it off', async () => {
	const { code, host, phones } = await seatedRoom({});
	const [ana] = phones;
	// Read after the grimoire the room was sent.
	host.send({ type: 'publish', gameId: 'game-1', state: { seats: [] } as never });
	await ana.until(() => !view(ana)?.public?.seats.length, 'the newer table');
	const kept = await inRoom(code, (storage) => storage.get('stand-in-grimoire'));
	expect(kept).toBeUndefined();
});

it('lets only an adult’s account offer to run a game in Public games', async () => {
	const { code, host, phones } = await seatedRoom({ standIn: true });
	const [, , dan] = phones;
	await storytellerGoes(code, host, LIVE_AWAY_MS);
	await inRoom(code, (storage) => storage.put('listing', { name: 'Open' }));
	dan.send({ type: 'stand-in', on: true });
	await dan.until(() => dan.last('stand-in-refused'), 'being refused');
	expect(await stored(code)).not.toHaveProperty('standIn');
});

it('keeps the whole grimoire a transfer or an admin gets apart from the one it holds', async () => {
	const { code, host, phones } = await seatedRoom({ standIn: true });
	host.send({ type: 'grimoire', grimoire: { saved: { notes: 'private' } } });
	host.send({ type: 'publish', gameId: 'game-1', state: { seats: [], standIn: true } as never });
	await phones[0].until(() => !view(phones[0])?.public?.seats.length, 'the newer table');
	const kept = await inRoom(code, (storage) => storage.get('stand-in-grimoire'));
	expect(kept).toMatchObject({ grimoire: { saved: { secret: SECRET } } });
	expect(JSON.stringify(kept)).not.toContain('private');
});
