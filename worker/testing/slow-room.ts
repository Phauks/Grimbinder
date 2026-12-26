import { runInDurableObject } from 'cloudflare:test';
import type { SeatId } from '../../src/lib/core/model/index.ts';
import type { PublicGameState } from '../../src/lib/core/sync/public-projection.ts';
import type { PlayerView } from '../../src/lib/core/sync/room-protocol.ts';
import { memberId, openRoom, RoomPhone, testEnv } from './client.ts';

/** A slow game's room (plan M198), for the server tests of what goes on in it. */
const SEATS = ['s1', 's2'] as SeatId[];
const GAME = 'game-1';
export const SECRET = 'the whole grimoire';

export const view = (phone: RoomPhone) =>
	phone.last('player-view') as unknown as PlayerView | undefined;

/** A slow game with Ana and Bo seated and Dan watching. */
export async function slowRoom(now?: PublicGameState['now']) {
	const { code, host } = await openRoom();
	const state = {
		seats: SEATS.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false })),
		slow: { days: 2, nights: 1, standIn: true },
		...(now ? { now } : {})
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

export const inRoom = <T>(
	code: string,
	act: (storage: DurableObjectStorage, ctx: DurableObjectState) => Promise<T>
) =>
	runInDurableObject(testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code)), (_room, ctx) =>
		act(ctx.storage, ctx)
	);
