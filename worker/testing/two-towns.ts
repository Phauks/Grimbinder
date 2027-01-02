import { memberId, openRoom, RoomPhone, type FromRoom } from './client.ts';
import { view } from './slow-room.ts';

const LOG = { entries: [{ at: 1, command: 'SetDead', events: [] }], cursor: 1 } as never;
export const state = (...seats: string[]) =>
	({
		seats: seats.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false }))
	}) as never;

/** What a Storyteller's device was told of a town it hasn't open. */
export const fromTown = (device: RoomPhone, type: string) =>
	device.messages.filter(
		(m) => m.type === 'from-game-town' && (m.message as FromRoom).type === type
	);

/** A Storyteller with two towns: Ana in the first, at s1, and Bo in the second, at t1. */
export async function twoTowns() {
	const { code, host: morgan } = await openRoom();
	const phones: RoomPhone[] = [];
	for (const name of ['Ana', 'Bo']) {
		const phone = await RoomPhone.connect(code, 'player');
		phones.push(phone);
		phone.send({ type: 'request', name });
		await phone.until(() => view(phone)?.me.name, 'its name');
	}
	morgan.send({ type: 'game-towns', games: ['one', 'two'] });
	await morgan.until(() => morgan.last('game-towns'), 'the towns');
	for (const [town, gameId] of ['one', 'two'].entries()) {
		const seats = town ? ['t1', 't2'] : ['s1', 's2'];
		const say = (message: { type: string }) =>
			morgan.send({ type: 'in-game-town', town, message } as never);
		say({ type: 'publish', gameId, state: state(...seats) } as never);
		say({ type: 'share-game', id: gameId, gameId, version: 1, log: LOG, desk: {} } as never);
		say({ type: 'seat', memberId: await memberId(phones[town].key), seatId: seats[0] } as never);
	}
	for (const [i, phone] of phones.entries())
		await phone.until(() => view(phone)?.gameId === ['one', 'two'][i] && view(phone)?.me.seatId);
	await morgan.until(() => fromTown(morgan, 'shared-game').length, 'the other town’s game');
	return { code, morgan, phones };
}
