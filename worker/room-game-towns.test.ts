import { expect, it } from 'vitest';
import type { HostView } from '../src/lib/core/sync/room-protocol.ts';
import type { StorytellersView } from '../src/lib/core/sync/room-storytellers.ts';
import { RoomPhone } from './testing/client.ts';
import { inRoom, view } from './testing/slow-room.ts';
import { fromTown, state, twoTowns } from './testing/two-towns.ts';

const host = (device: RoomPhone) => device.last('host-view') as unknown as HostView;

it('gives each player their own town, and nothing of the other', async () => {
	const { phones } = await twoTowns();
	expect(view(phones[0])).toMatchObject({ gameId: 'one', place: { town: 0, of: 2 } });
	expect(view(phones[1])).toMatchObject({ gameId: 'two', place: { town: 1, of: 2 } });
	const heard = phones[0].messages.length;
	phones[1].send({ type: 'look', tagline: 'Hello' });
	await phones[1].until(() => JSON.stringify(view(phones[1])?.profiles)?.includes('Hello'));
	expect(JSON.stringify(phones[0].messages.slice(heard))).not.toContain('Hello');
	for (const phone of phones)
		expect(phone.messages.some((m) => /game-town|shared|storytellers/.test(m.type))).toBe(false);
});

it('keeps a choice in secret to its own town', async () => {
	const { morgan, phones } = await twoTowns();
	const options = ['rock', 'paper'].map((id) => ({ id, name: id, icon: 'rock' }));
	const rule = { id: 'hands', name: 'Hands', from: 'list', options, who: 'two' };
	const start = {
		type: 'secret-choice',
		id: 'c1',
		rule: { ...rule, wins: 'most', draw: 'nobody', seen: 'everyone' },
		choosers: ['t1', 't2']
	};
	morgan.send({ type: 'in-game-town', town: 1, message: start } as never);
	await phones[1].until(() => view(phones[1])?.secretChoice, 'the choice in town 2');
	expect(view(phones[0])?.secretChoice).toBeUndefined();
	expect(view(phones[0])).toMatchObject({ gameId: 'one', place: { town: 0, of: 2 } });
});

it('opens another town for a Storyteller, who then runs that one', async () => {
	const { morgan, phones } = await twoTowns();
	await morgan.until(() => host(morgan).members.every((m) => m.name === 'Ana'), 'only Ana');
	morgan.send({ type: 'open-game-town', town: 1 });
	await morgan.until(() => morgan.last('shared-game')?.gameId === 'two', 'town 2');
	expect(morgan.last('game-towns')).toMatchObject({ open: 1 });
	expect(host(morgan).members.map((m) => m.name)).toEqual(['Bo']);
	// The first town's table, from a device that is late to hear it has moved on.
	morgan.send({ type: 'publish', gameId: 'one', state: state('s9') });
	morgan.send({ type: 'publish', gameId: 'two', state: state('s1', 's2', 's3') });
	await phones[1].until(() => view(phones[1])?.public?.seats.length === 3, 'the new table');
	expect(view(phones[0])?.public?.seats).toHaveLength(2);
});

it('tells every Storyteller’s device of a change in any town', async () => {
	const { code, morgan } = await twoTowns();
	const again = await RoomPhone.connect(code, 'host', morgan.key, undefined, { game: 'two' });
	await again.until(() => fromTown(again, 'shared-game').length, 'both games');
	expect(again.last('shared-game')).toMatchObject({ gameId: 'two' });
	again.send({ type: 'shared-change', id: 'a', after: 'two', change: { cursor: 1 } });
	await again.until(() => again.last('shared-change'), 'its own');
	await morgan.until(() => fromTown(morgan, 'shared-change').length, 'the other town’s');
	expect(fromTown(morgan, 'shared-change')[0]).toMatchObject({ town: 1, message: { id: 'a' } });
	const storytellers = again.last('storytellers') as unknown as StorytellersView;
	expect(storytellers.publishes).toBe(true);
});

it('moves a player to a seat in the other town', async () => {
	const { code, morgan, phones } = await twoTowns();
	morgan.send({
		type: 'move-between-towns',
		moves: [{ from: 0, seatId: 's1', to: 1, at: 1 }]
	} as never);
	const [ana] = phones;
	await ana.until(() => view(ana)?.gameId === 'two', 'town 2');
	expect(view(ana)).toMatchObject({ me: { seatId: 's1' }, place: { town: 1, of: 2 } });
	// Nobody has the other town open, so the room seats her there itself.
	expect(view(ana)?.public?.seats.map((s) => s.seatId)).toEqual(['t1', 's1', 't2']);
	await morgan.until(() => !host(morgan).members.length, 'an empty first town');
	// Their device comes back to where they are.
	const back = await RoomPhone.connect(code, 'player', ana.key);
	await back.until(() => view(back)?.gameId === 'two', 'town 2 again');
});

it('seats a player at their name in a town nobody has open', async () => {
	const { code, morgan } = await twoTowns();
	const seats = ['t1', 't2'].map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false }));
	const named = { seats: [seats[0], { ...seats[1], playerName: 'Cy' }] } as never;
	morgan.send({
		type: 'in-game-town',
		town: 1,
		message: { type: 'publish', gameId: 'two', state: named }
	} as never);
	const cy = await RoomPhone.connect(code, 'player');
	cy.send({ type: 'request', name: 'cy' });
	await cy.until(() => view(cy)?.me.seatId, 'a seat');
	expect(view(cy)).toMatchObject({ me: { seatId: 't2' }, place: { town: 1 }, gameId: 'two' });
});

it('forgets the other towns when one game goes on', async () => {
	const { code, morgan, phones } = await twoTowns();
	const kept = () =>
		inRoom(code, async (storage) => (await storage.list({ prefix: 'town-' })).size);
	expect(await kept()).toBeGreaterThan(0);
	morgan.send({ type: 'game-towns', games: [] });
	await phones[1].until(() => view(phones[1])?.gameId === 'one', 'the one town');
	expect(view(phones[1])?.me.seatId).toBeUndefined();
	expect(view(phones[1])?.place).toBeUndefined();
	expect(await kept()).toBe(0);
});
