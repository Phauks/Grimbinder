import { runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { TableAct } from '../src/lib/core/open-table/acts.ts';
import type { ClientMessage } from '../src/lib/core/sync/room.ts';
import type { TableServerMessage } from '../src/lib/core/sync/room-table.ts';
import { openRoom, RoomPhone, testEnv } from './testing/client.ts';

const heard = (phone: RoomPhone) => phone.messages as unknown as TableServerMessage[];
const changes = (phone: RoomPhone) => heard(phone).filter((m) => m.type === 'table-change');
const wholes = (phone: RoomPhone) => heard(phone).filter((m) => m.type === 'table-all');
const say = (phone: RoomPhone, message: ClientMessage) => phone.send(message);
const act = (phone: RoomPhone, what: TableAct) => say(phone, { type: 'table-act', act: what });
const card = (words: string, x = 50): TableAct => ({
	do: 'add',
	shape: 'card',
	words,
	colour: '#c0392b',
	count: 1,
	x,
	y: 50
});

/** A room with an open table in it, and these people at it, each sent the whole of it. */
async function atTable(...names: string[]) {
	const { code, host } = await openRoom();
	const people = await Promise.all(names.map((name) => sit(code, name)));
	say(host, { type: 'lobby', place: 'online' });
	say(host, { type: 'lobby-table', table: 'table-one' });
	for (const person of people) await come(person);
	return { code, host, people };
}
async function sit(code: string, name: string): Promise<RoomPhone> {
	const phone = await RoomPhone.connect(code, 'player');
	await phone.until(() => phone.last('player-view'), 'joining');
	if (name) say(phone, { type: 'request', name });
	return phone;
}
async function come(phone: RoomPhone) {
	await phone.until(
		() => (phone.last('player-view') as { lobby?: { table?: string } })?.lobby?.table,
		'the table'
	);
	const before = wholes(phone).length;
	say(phone, { type: 'table-get' });
	return phone.until(() => wholes(phone)[before], 'the whole table');
}

describe('the open table in a room', () => {
	it('sends everyone each change, and never the side that is down', async () => {
		const { people } = await atTable('Ana', 'Ben');
		const [ana, ben] = people;
		act(ana, card('Secret'));
		const added = await ben.until(() => changes(ben)[0], 'the card');
		expect(added).toMatchObject({
			seq: 1,
			set: [{ count: 1, face: { words: 'Secret' } }],
			line: { by: 'Ana', did: 'add', words: 'Secret' }
		});
		const { id } = added.set[0];
		act(ben, { do: 'turn-over', id });
		const over = await ana.until(() => changes(ana)[1], 'the card turned over');
		expect(over.set).toEqual([expect.objectContaining({ id, down: true, face: {} })]);
		expect(JSON.stringify(over)).not.toContain('Secret');

		// Someone who comes to it later is sent it as it stands, without the word either.
		const views = ana.messages.filter((m) => m.type === 'player-view').length;
		const now = await come(ana);
		expect(now).toMatchObject({ table: 'table-one', seq: 2, pieces: [{ id, down: true }] });
		expect(JSON.stringify(now.pieces)).not.toContain('Secret');
		// A move sends the piece alone, not the room again.
		act(ben, { do: 'move', id, x: 10, y: 10 });
		await ana.until(() => changes(ana)[2], 'the move');
		expect(ana.messages.filter((m) => m.type === 'player-view')).toHaveLength(views);
	});

	it('passes on where a held piece is, and keeps only where it was put down', async () => {
		const { people } = await atTable('Ana', 'Ben');
		const [ana, ben] = people;
		act(ana, card('Clue'));
		const { id } = (await ben.until(() => changes(ben)[0], 'the card')).set[0];
		say(ana, { type: 'table-hold', id, x: 70, y: 20 });
		const held = await ben.until(() => heard(ben).find((m) => m.type === 'table-hold'), 'the hold');
		expect(held).toMatchObject({ id, x: 70, y: 20 });
		const now = await come(ben);
		expect(now.pieces[0]).toMatchObject({ x: 50, y: 50 });
		expect(heard(ana).some((m) => m.type === 'table-hold')).toBe(false);
	});

	it('tells a device whose act changed nothing how the table stands', async () => {
		const { people } = await atTable('Ana');
		const [ana] = people;
		act(ana, card('Map'));
		const { id } = (await ana.until(() => changes(ana)[0], 'the card')).set[0];
		act(ana, { do: 'lock', id, on: true });
		act(ana, { do: 'move', id, x: 1, y: 1 });
		const now = await ana.until(() => wholes(ana)[1], 'the whole table again');
		expect(now).toMatchObject({ seq: 2, pieces: [{ id, x: 50, y: 50, locked: true }] });
	});

	it('lets nobody without a name move anything', async () => {
		const { people } = await atTable('Ana', '');
		const [ana, nobody] = people;
		act(nobody, card('Mine'));
		say(nobody, { type: 'table-get' });
		await nobody.until(() => wholes(nobody)[1], 'the table');
		expect(wholes(nobody)[1].pieces).toEqual([]);
		expect(changes(ana)).toEqual([]);
	});

	it('forgets its pieces once it is put away, for the next table too', async () => {
		const { code, host, people } = await atTable('Ana');
		const [ana] = people;
		act(ana, card('Old'));
		await ana.until(() => changes(ana)[0], 'the card');
		const stored = () =>
			runInDurableObject(testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code)), async (_room, state) =>
				JSON.stringify([...(await state.storage.list({ prefix: 'table:' }))])
			);
		expect(await stored()).toContain('Old');
		say(host, { type: 'lobby-table', table: null });
		await ana.until(
			() => !(ana.last('player-view') as { lobby?: { table?: string } }).lobby?.table,
			'the table gone'
		);
		expect(await stored()).not.toContain('Old');
		say(host, { type: 'lobby-table', table: 'table-two' });
		expect(await come(ana)).toMatchObject({ table: 'table-two', seq: 0, pieces: [], log: [] });
	});
});
