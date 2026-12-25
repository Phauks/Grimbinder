import { runInDurableObject } from 'cloudflare:test';
import { expect, it } from 'vitest';
import type { SeatId } from '../src/lib/core/model/index.ts';
import type { PublicGameState } from '../src/lib/core/sync/public-projection.ts';
import type { PlayerView } from '../src/lib/core/sync/room-protocol.ts';
import { STORYTELLER_AWAY_MS } from '../src/lib/core/sync/room-stand-in.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { Device, memberId, openRoom, RoomPhone, testEnv } from './testing/client.ts';

const SEATS = ['s1', 's2'] as SeatId[];
const GAME = 'game-1';
const SECRET = 'the whole grimoire';

const view = (phone: RoomPhone) => phone.last('player-view') as unknown as PlayerView | undefined;

/** A slow game with Ana and Bo seated and Dan watching. */
async function slowRoom() {
	const { code, host } = await openRoom();
	const state = {
		seats: SEATS.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false })),
		slow: { days: 2, nights: 1, standIn: true }
	} as unknown as PublicGameState;
	host.send({ type: 'publish', gameId: GAME, state });
	const phones: RoomPhone[] = [];
	for (const [i, name] of ['Ana', 'Bo', 'Dan'].entries()) {
		const phone = await RoomPhone.connect(code, 'player');
		phones.push(phone);
		phone.send({ type: 'request', name });
		await phone.until(() => view(phone)?.me.name, 'its name');
		if (!SEATS[i]) continue;
		host.send({ type: 'seat', memberId: await memberId(phone.key), seatId: SEATS[i] });
		await phone.until(() => view(phone)?.me.seatId === SEATS[i], 'a seat');
	}
	host.send({ type: 'grimoire', grimoire: { saved: { secret: SECRET } } });
	return { code, host, phones };
}

const room = <T>(code: string, act: (storage: DurableObjectStorage) => Promise<T>) =>
	runInDurableObject(testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code)), (_room, { storage }) =>
		act(storage)
	);
const stored = (code: string) => room(code, (storage) => storage.get<RoomState>('room'));

/** The Storyteller closes the app, and three days go by. */
async function storytellerGoes(code: string, host: RoomPhone): Promise<void> {
	host.close();
	await expect.poll(async () => (await stored(code))?.storytellerLeftAt).toBeDefined();
	await room(code, async (storage) => {
		const now = (await storage.get<RoomState>('room'))!;
		const storytellerLeftAt = now.storytellerLeftAt! - STORYTELLER_AWAY_MS;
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
	await before.until(() => before.closed, 'being refused');
	expect(before.last('refused')?.reason).toBe('not-host');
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
