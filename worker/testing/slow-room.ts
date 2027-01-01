import { runInDurableObject } from 'cloudflare:test';
import type { SeatId } from '../../src/lib/core/model/index.ts';
import type { PublicGameState } from '../../src/lib/core/sync/public-projection.ts';
import type { PlayerView } from '../../src/lib/core/sync/room-protocol.ts';
import { memberId, openRoom, RoomPhone, testEnv, type Device } from './client.ts';

/** A slow game's room (plan M198), for the server tests of what goes on in it. */
const SEATS = ['s1', 's2'] as SeatId[];
const GAME = 'game-1';
/** What a slow game asks of someone new to it. */
export const TOLD = { slow: true, standIn: true } as const;
export const SECRET = 'the whole grimoire';

export const view = (phone: RoomPhone) =>
	phone.last('player-view') as unknown as PlayerView | undefined;

/** A slow game with Ana and Bo seated and Dan watching, on `devices` when they are signed in, as `storyteller` is. */
export async function slowRoom(
	now?: PublicGameState['now'],
	devices: (Device | undefined)[] = [],
	storyteller?: Device
) {
	const slow = { days: 2, nights: 1, standIn: true };
	return seatedRoom(
		{ slow, ...(now ? { now } : {}) } as Partial<PublicGameState>,
		devices,
		storyteller
	);
}

/** Any game's room, with the same people in it. */
export async function seatedRoom(
	about: Partial<PublicGameState>,
	devices: (Device | undefined)[] = [],
	storyteller?: Device
) {
	const { code, host } = await openRoom(storyteller);
	const state = {
		seats: SEATS.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false })),
		...about
	} as unknown as PublicGameState;
	host.send({ type: 'publish', gameId: GAME, state });
	const phones: RoomPhone[] = [];
	for (const [i, name] of ['Ana', 'Bo', 'Dan'].entries()) {
		const phone = await RoomPhone.connect(code, 'player', undefined, devices[i], TOLD);
		phones.push(phone);
		phone.send({ type: 'request', name });
		await phone.until(() => view(phone)?.me.name, 'its name');
		if (!SEATS[i]) continue;
		host.send({ type: 'seat', memberId: await memberId(phone.key), seatId: SEATS[i] });
		await phone.until(() => view(phone)?.me.seatId === SEATS[i], 'a seat');
	}
	host.send({ type: 'stand-in-grimoire', grimoire: { saved: { secret: SECRET } } });
	return { code, host, phones };
}

export const inRoom = <T>(
	code: string,
	act: (storage: DurableObjectStorage, ctx: DurableObjectState) => Promise<T>
) =>
	runInDurableObject(testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code)), (_room, ctx) =>
		act(ctx.storage, ctx)
	);
