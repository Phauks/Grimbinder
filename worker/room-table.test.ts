import { runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import type { TableAct } from '../src/lib/core/open-table/acts.ts';
import {
	PICTURE_HELD_STATUS,
	PICTURE_LINK_API,
	reportPicturePath,
	type PictureDecision
} from '../src/lib/core/protocol/pictures/picture-check.ts';
import type { ReportList } from '../src/lib/core/protocol/reports/reports-protocol.ts';
import type { ClientMessage } from '../src/lib/core/sync/room.ts';
import {
	MAX_TABLE_PICTURE_BYTES,
	roomTablePath,
	roomTablePicturePath,
	type TableScriptFeed,
	type TableServerMessage
} from '../src/lib/core/sync/room-table.ts';
import { ADMIN_EMAIL, Device, openRoom, RoomPhone, signedIn, testEnv } from './testing/client.ts';
import { HELD_MARK } from './testing/picture-checker.ts';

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
const atTable = (...names: string[]) => atTableOf(new Device(), ...names);
async function atTableOf(runs: Device, ...names: string[]) {
	const { code, host } = await openRoom(runs);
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

	it('sends a hand to its owner alone, and only how many it is to everyone', async () => {
		const { host, people } = await atTable('Ana', 'Ben');
		const [ana, ben] = people;
		act(ana, card('Ace'));
		const { id } = (await ben.until(() => changes(ben)[0], 'the card')).set[0];
		act(ana, card('King', 20));
		const king = (await ben.until(() => changes(ben)[1], 'another')).set[0].id;
		act(ana, { do: 'turn-over', id: king });
		act(ana, { do: 'move', id: king, x: 50, y: 50, onto: id });
		act(ana, { do: 'turn-over', id });
		await ben.until(() => changes(ben)[4], 'the pile face down');
		act(ana, { do: 'shuffle', id });
		act(ben, { do: 'deal', id });
		const [toAna, toBen] = await Promise.all(
			[ana, ben].map((phone) => phone.until(() => changes(phone)[6], 'the deal'))
		);
		expect(Object.values(toAna.hands!).map(({ count }) => count)).toEqual([1, 1]);
		expect(toAna).toMatchObject({ set: [], gone: [id] });
		const words = [toAna, toBen].map(({ hand }) => hand!.map(({ face }) => face.words));
		expect(words.flat().toSorted()).toEqual(['Ace', 'King']);
		// Someone coming back to it is told the same, and nobody else's.
		const now = await come(ben);
		expect(now.hand).toEqual(toBen.hand);
		expect(now.pieces).toEqual([]);
		// Played face down, nobody but who held it knows what it is.
		act(ben, { do: 'play', id: toBen.hand![0].id, x: 5, y: 5, down: true });
		const played = await ana.until(() => changes(ana)[7], 'the card played');
		expect(played).toMatchObject({ gone: [], set: [{ down: true, face: {} }] });
		expect(JSON.stringify(played)).not.toMatch(/Ace|King/);
		expect(JSON.stringify(played)).not.toContain(toBen.hand![0].id);
		// Taken back into the hand, it is still only theirs, and the log says no more.
		act(ana, { do: 'undo' });
		const undone = await ana.until(() => changes(ana)[8], 'the card taken back');
		expect(undone.hands).toEqual(toAna.hands);
		expect(JSON.stringify(undone)).not.toMatch(/Ace|King/);
		const again = await come(ana);
		expect(again.hand).toEqual(toAna.hand);
		expect(JSON.stringify(again.log.slice(-1))).not.toMatch(/Ace|King/);
		// Nor is the device that runs the room told of any of it.
		expect(JSON.stringify(host.messages)).not.toMatch(/Ace|King/);
	});

	it('gives back a hand of 135 cards that was collected', async () => {
		const { code, people } = await atTable('Ana');
		const [ana] = people;
		for (let deck = 0; deck < 3; deck++) act(ana, { do: 'add-deck', x: 20 + deck * 40, y: 50 });
		await ana.until(() => changes(ana)[2], 'three decks');
		const decks = changes(ana).map(({ set }) => set[0].id);
		for (const id of decks) for (let i = 0; i < 45; i++) act(ana, { do: 'deal', id });
		act(ana, { do: 'collect', x: 50, y: 50 });
		act(ana, { do: 'undo' });
		await ana.until(() => changes(ana)[3 + 135 + 1], 'every card back');
		expect((await come(ana)).hand).toHaveLength(135);
		const stored = await runInDurableObject(
			testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code)),
			(_, state) => state.storage.list({ prefix: 'table:piece:' })
		);
		expect(stored.size).toBe(135 + 3);
	});

	it('shows what is inside a pile only to who looked', async () => {
		const { people } = await atTable('Ana', 'Ben');
		const [ana, ben] = people;
		act(ana, card('Clue'));
		const { id } = (await ben.until(() => changes(ben)[0], 'the card')).set[0];
		act(ana, { do: 'turn-over', id });
		act(ben, { do: 'look', id });
		const seen = await ben.until(() => heard(ben).find((m) => m.type === 'table-inside'), 'a look');
		expect(seen).toMatchObject({ id, pieces: [{ face: { words: 'Clue' } }] });
		const told = await ana.until(() => changes(ana)[2], 'that they looked');
		expect(told).toMatchObject({ set: [], gone: [], line: { did: 'look' } });
		expect(heard(ana).some((m) => m.type === 'table-inside')).toBe(false);
	});
});

describe('what everyone is told of each hand', () => {
	it('is as much as the host chose, and nothing at all when it is nothing', async () => {
		const { host, people } = await atTable('Ana', 'Ben');
		const [ana, ben] = people;
		const known = (to: string) => say(host, { type: 'table-hands-known', known: to });
		act(ana, card('Ace'));
		const { id } = (await ben.until(() => changes(ben)[0], 'the card')).set[0];
		// Only the device that runs the room chooses.
		say(ana, { type: 'table-hands-known', known: 'all' });
		known('nothing');
		const quiet = await ben.until(() => wholes(ben)[1], 'the host’s choice');
		expect(quiet).toMatchObject({ handsKnown: 'nothing', hands: {} });
		expect(quiet.log.at(-1)).toMatchObject({ by: '', did: 'hands-nothing', final: true });
		act(ana, { do: 'take', id, to: 'hand' });
		const taken = await ben.until(() => changes(ben)[1], 'the card gone');
		expect(taken).toMatchObject({ gone: [id] });
		expect(taken.hands).toBeUndefined();
		known('count');
		const counted = await ben.until(() => wholes(ben)[2], 'the count');
		expect(Object.values(counted.hands)).toEqual([{ count: 1 }]);
		known('all');
		const open = await ben.until(() => wholes(ben)[3], 'the open hands');
		expect(Object.values(open.hands)).toMatchObject([{ pieces: [{ face: { words: 'Ace' } }] }]);
	});
});

describe('a hidden area on the table', () => {
	const shape = { x: 30, y: 50, width: 40, height: 40 };
	const idOf = (phone: RoomPhone) =>
		(phone.last('player-view') as unknown as { me: { memberId: string } }).me.memberId;
	/** Ana's own hidden area, with Ana and Ben told of it. */
	async function hiding() {
		const { host, people } = await atTable('Ana', 'Ben');
		const [ana, ben] = people;
		act(ana, { do: 'area-add', ...shape, people: [idOf(ana)] });
		const [toAna, toBen] = await Promise.all(
			people.map((phone) => phone.until(() => wholes(phone)[1], 'the hidden area'))
		);
		expect(toBen.hidden).toEqual(toAna.hidden);
		return { host, ana, ben, area: toBen.hidden![0].id };
	}

	it('tells them how many there are, or how many of each back, once it is said to', async () => {
		const { ana, ben, area } = await hiding();
		act(ana, card('Spy', 30));
		act(ana, { do: 'area-tell', id: area, known: 'count' });
		const counted = await ben.until(() => wholes(ben)[2], 'the count');
		expect(counted.areas).toEqual({ [area]: { count: 1 } });
		act(ana, card('Sword', 35));
		const more = await ben.until(() => changes(ben)[1], 'another');
		expect(more).toMatchObject({ set: [], areas: { [area]: { count: 2 } }, line: { did: 'add' } });
		act(ana, { do: 'area-tell', id: area, known: 'kinds' });
		const kinds = await ben.until(() => wholes(ben)[3], 'the backs');
		expect(kinds.areas![area].kinds).toMatchObject([{ shape: 'card', count: 2 }]);
		expect(JSON.stringify(ben.messages)).not.toMatch(/Spy|Sword/);
		expect(wholes(ana).at(-1)!.areas).toBeUndefined();
	});

	it('sends nothing of what is in it to who doesn’t see into it', async () => {
		const { ana, ben, area } = await hiding();
		act(ana, card('Spy', 30));
		const put = await ana.until(() => changes(ana)[0], 'the card');
		expect(put.set).toMatchObject([{ face: { words: 'Spy' } }]);
		const [{ id }] = put.set;
		// Ben is told that the table changed, so that his stays up to date, and not how or by whom.
		const told = await ben.until(() => changes(ben)[0], 'that something was done');
		expect(told).toEqual({ type: 'table-change', seq: put.seq, by: '', set: [], gone: [] });
		say(ana, { type: 'table-hold', id, x: 35, y: 50 });
		act(ana, { do: 'rotate', id });
		act(ana, { do: 'look', id });
		// He can neither ask for it by name nor take it.
		act(ben, { do: 'take', id, to: 'hand' });
		const refused = await ben.until(() => wholes(ben)[2], 'the whole table');
		expect(refused.pieces).toEqual([]);
		const sent = JSON.stringify(ben.messages);
		expect(sent).not.toContain('Spy');
		expect(sent).not.toContain(id);
		expect(heard(ben).some(({ type }) => type === 'table-hold')).toBe(false);

		// Shown to him, it is there; and hidden again, gone.
		act(ana, { do: 'area-show', id: area, people: [idOf(ana), idOf(ben)] });
		const open = await ben.until(() => wholes(ben)[3], 'the area open to him');
		expect(open.pieces).toMatchObject([{ id, face: { words: 'Spy' } }]);
		act(ana, { do: 'undo' });
		const closed = await ben.until(() => wholes(ben)[4], 'the area closed again');
		expect(closed.pieces).toEqual([]);
	});

	it('takes a piece out of sight as it goes in, and shows another as it comes out', async () => {
		const { ana, ben } = await hiding();
		act(ana, card('Map', 120));
		const [{ id }] = (await ben.until(() => changes(ben)[0], 'the card')).set;
		const holds = () => heard(ben).filter((m) => m.type === 'table-hold');
		say(ana, { type: 'table-hold', id, x: 100, y: 50 });
		say(ana, { type: 'table-hold', id, x: 30, y: 50 });
		act(ana, { do: 'move', id, x: 30, y: 50 });
		const went = await ben.until(() => changes(ben)[1], 'the card going in');
		expect(went).toMatchObject({ set: [], gone: [id] });
		expect(went.line).not.toHaveProperty('words');
		expect(holds()).toMatchObject([{ id, x: 100 }]);

		act(ana, { do: 'move', id, x: 120, y: 50 });
		const came = await ben.until(() => changes(ben)[2], 'the card coming out');
		expect(came).toMatchObject({ gone: [], set: [{ face: { words: 'Map' } }] });
		expect(came.set[0].id).not.toBe(id);
		expect(await ana.until(() => changes(ana)[2], 'the same for Ana')).toMatchObject({
			gone: [id],
			set: came.set
		});
	});

	it('keeps the buttons its scripts put on a piece in it from them too', async () => {
		const { host, ana, ben } = await hiding();
		act(ana, card('Spy', 120));
		const [{ id }] = (await ben.until(() => changes(ben)[0], 'the card')).set;
		say(host, { type: 'table-script-start' });
		await ben.until(() => changes(ben)[1], 'that the scripts run');
		const look = { kind: 'button', x: 0, y: 0, width: 10, height: 5, turn: 0, size: 2 };
		const button = (label: string) => ({ ...look, id: `${id}:own:0`, on: id, label });
		say(host, { type: 'table-script-buttons', set: [button('Secret 1')], gone: [] });
		const buttons = (phone: RoomPhone) => heard(phone).filter((m) => m.type === 'table-buttons');
		await ben.until(() => buttons(ben)[0], 'the button');
		act(ana, { do: 'move', id, x: 30, y: 50 });
		const gone = await ben.until(() => buttons(ben)[1], 'the button gone');
		expect(gone).toMatchObject({ set: [], gone: [`${id}:own:0`] });
		say(host, { type: 'table-script-buttons', set: [button('Secret 2')], gone: [] });
		await ana.until(() => buttons(ana)[1], 'the button changed for Ana');
		expect((await come(ben)).buttons).toBeUndefined();
		expect(JSON.stringify(ben.messages)).not.toContain('Secret 2');
	});
});

describe('a table opened from a file', () => {
	const device = new Device();
	const bytes = (text: string) => new TextEncoder().encode(text);
	const put = (path: string, key: string, body: Uint8Array, type = 'image/png') =>
		device.fetch(path, {
			method: 'PUT',
			headers: { 'Content-Type': type },
			raw: Uint8Array.from([...bytes(`${key}\n`), ...body])
		});
	const picture = async (code: string, key: string, image: Uint8Array, type?: string) => {
		const hash = await sha256Hex(image);
		return { hash, status: (await put(roomTablePicturePath(code, hash), key, image, type)).status };
	};
	const table = (hash: string) =>
		bytes(
			JSON.stringify({
				name: 'The Inn',
				size: { width: 300, height: 200 },
				pieces: [
					{
						id: 'known-from-the-file',
						shape: 'card',
						x: 250,
						y: 150,
						turn: 0,
						down: true,
						pile: [{ front: { words: 'Murderer', picture: { file: hash } }, back: {} }]
					}
				]
			})
		);

	it('takes the place of what was there, for everyone, with nothing hidden given away', async () => {
		const { code, host, people } = await atTable('Ana', 'Ben');
		const [ana, ben] = people;
		act(ana, card('Old'));
		await ben.until(() => changes(ben)[0], 'the card');
		const image = bytes('a drawing');
		const { hash, status } = await picture(code, host.key, image);
		expect(status).toBe(204);
		expect((await put(roomTablePath(code), host.key, table(hash))).status).toBe(204);
		const now = await ben.until(() => wholes(ben)[1], 'the new table');
		expect(now).toMatchObject({
			name: 'The Inn',
			size: { width: 300, height: 200 },
			pieces: [{ x: 250, y: 150, down: true, face: {} }],
			log: []
		});
		expect(JSON.stringify(now)).not.toMatch(/Murderer|known-from-the-file|Old/);
		expect(JSON.stringify(now)).not.toContain(hash);
		// It is played on like any other, to its own edges.
		act(ben, { do: 'move', id: now.pieces[0].id, x: 290, y: 190 });
		const moved = await ana.until(() => changes(ana)[1], 'the move');
		expect(moved.set[0]).toMatchObject({ x: 290, y: 190 });

		const shown = await device.fetch(roomTablePicturePath(code, hash));
		expect(shown.headers.get('Content-Type')).toBe('image/png');
		expect(new Uint8Array(await shown.arrayBuffer())).toEqual(image);
		// The pictures go with the table.
		say(host, { type: 'lobby-table', table: null });
		await ana.until(
			() => !(ana.last('player-view') as { lobby?: { table?: string } }).lobby?.table,
			'the table gone'
		);
		expect((await device.fetch(roomTablePicturePath(code, hash))).status).toBe(404);
	});

	it('gives everyone a place, and a newcomer that of someone who left when none is free', async () => {
		const { code, host, people } = await atTable('Ana', 'Ben');
		const [ana, ben] = people;
		const places = [
			{ x: 150, y: 190 },
			{ x: 150, y: 10 }
		];
		const seating = { middle: { x: 150, y: 100 }, places };
		const size = { width: 300, height: 200 };
		const file = bytes(JSON.stringify({ name: '', size, pieces: [], seating }));
		expect((await put(roomTablePath(code), host.key, file)).status).toBe(204);
		const opened = await ana.until(() => wholes(ana)[1], 'the new table');
		const sitting = opened.seating!.places.map(({ who }) => who);
		expect(new Set(sitting).size).toBe(2);
		expect(sitting).not.toContain(undefined);

		// With no place free, someone new has that of a person who left.
		const cat = await sit(code, 'Cat');
		await come(cat);
		expect(wholes(cat)[0].seating?.places.map(({ who }) => who)).toEqual(sitting);
		ben.close();
		await expect
			.poll(async () => {
				say(cat, { type: 'table-get' });
				return wholes(cat)
					.at(-1)
					?.seating?.places.map(({ who }) => who);
			})
			.not.toEqual(sitting);
		const heardOf = await ana.until(
			() =>
				heard(ana)
					.filter((m) => m.type === 'table-seating')
					.at(-1),
			'who sat down'
		);
		const now = heardOf.seating.places.map(({ who }) => who);
		expect(now.filter((who) => sitting.includes(who))).toHaveLength(1);
	});

	it('keeps a place whose hidden area has something in it for who left it', async () => {
		const { code, host, people } = await atTable('Ana');
		const [ana] = people;
		const places = [{ x: 80, y: 90 }];
		const file = (pieces: unknown[]) => ({
			...{ name: '', size: { width: 160, height: 100 }, pieces },
			seating: { middle: { x: 80, y: 50 }, places },
			hidden: [{ x: 80, y: 80, width: 40, height: 30, seers: { places: [0] } }]
		});
		const spy = { shape: 'card', x: 80, y: 80, turn: 0, pile: [{ front: { words: 'Spy' } }] };
		const open = (what: unknown) => put(roomTablePath(code), host.key, bytes(JSON.stringify(what)));
		expect((await open(file([spy]))).status).toBe(204);
		const opened = await ana.until(() => wholes(ana)[1], 'the new table');
		expect(opened.pieces).toMatchObject([{ face: { words: 'Spy' } }]);

		ana.close();
		const cat = await sit(code, 'Cat');
		await cat.until(
			() =>
				(cat.last('player-view') as { lobby?: { people: unknown[] } })?.lobby?.people.length === 1,
			'Ana gone'
		);
		// Nor do its scripts start before Ana has been told that they see what is in there.
		say(host, { type: 'table-script-start' });
		const feeds = () =>
			(host.messages as unknown as TableScriptFeed[]).filter((m) => m.type === 'table-script');
		await host.until(() => feeds()[0], 'who it waits for');
		expect(feeds().map(({ feed }) => feed)).toEqual([{ type: 'waiting', names: ['Ana'] }]);
		const now = await come(cat);
		expect(now.seating?.places).toEqual(opened.seating?.places);
		expect(now.pieces).toEqual([]);
		// With nothing in there, the place is Cat's.
		expect((await open(file([]))).status).toBe(204);
		const empty = await cat.until(() => wholes(cat)[1], 'the empty table');
		expect(empty.seating?.places).not.toEqual(opened.seating?.places);
	});

	it('has a list of its cards that says nothing of where they are, until the host closes it', async () => {
		const { code, host, people } = await atTable('Ana', 'Ben');
		const [ana, ben] = people;
		const lists = (phone: RoomPhone) => heard(phone).filter((m) => m.type === 'table-cards');
		expect(wholes(ana)[0].cards).toBe('none');
		const { hash } = await picture(code, host.key, bytes('a drawing'));
		expect((await put(roomTablePath(code), host.key, table(hash))).status).toBe(204);
		const opened = await ana.until(() => wholes(ana)[1], 'the new table');
		expect(opened.cards).toEqual({ list: expect.any(String) });
		const [{ id }] = opened.pieces;

		// Sent only to who asks, without the card's place on the table.
		say(ana, { type: 'table-cards' });
		const list = await ana.until(() => lists(ana)[0], 'the list');
		expect(list).toEqual({
			type: 'table-cards',
			part: 0,
			of: 1,
			cards: [{ id: 'card-0', shape: 'card', face: { words: 'Murderer', picture: { file: hash } } }]
		});
		expect(JSON.stringify(list)).not.toContain(id);
		expect(lists(ben)).toEqual([]);

		// A card that leaves the table stays on it, so nobody learns which one went.
		act(ana, { do: 'remove', id });
		await ana.until(() => changes(ana)[0], 'the card gone');
		say(ana, { type: 'table-cards' });
		expect(await ana.until(() => lists(ana)[1], 'the list again')).toEqual(list);

		// Only the host closes it, for everyone.
		say(ben, { type: 'table-cards-show', on: false });
		say(host, { type: 'table-cards-show', on: false });
		const are = (phone: RoomPhone) => heard(phone).filter((m) => m.type === 'table-cards-are');
		await ben.until(() => are(ben)[0], 'that it is closed');
		expect(are(ben)).toEqual([{ type: 'table-cards-are', cards: 'hidden' }]);
		say(ben, { type: 'table-cards' });
		expect((await come(ben)).cards).toBe('hidden');
		expect(lists(ben)).toEqual([]);
		say(host, { type: 'table-cards-show', on: true });
		await ben.until(() => are(ben)[1], 'that it is open');
		expect(are(ben)[1].cards).toEqual(opened.cards);
	});

	it('is taken only from the device that runs the room', async () => {
		const { code, people } = await atTable('Ana');
		const [ana] = people;
		expect((await picture(code, ana.key, bytes('mine'))).status).toBe(403);
		expect((await put(roomTablePath(code), ana.key, table('a'.repeat(64)))).status).toBe(403);
	});

	it('refuses a picture the check holds, one too large, and what is no picture', async () => {
		const { code, host } = await atTable('Ana');
		expect((await picture(code, host.key, bytes(HELD_MARK))).status).toBe(PICTURE_HELD_STATUS);
		expect((await picture(code, host.key, bytes('<svg/>'), 'image/svg+xml')).status).toBe(415);
		const large = new Uint8Array(MAX_TABLE_PICTURE_BYTES + 200);
		expect((await picture(code, host.key, large)).status).toBe(413);
		const wrong = roomTablePicturePath(code, 'a'.repeat(64));
		expect((await put(wrong, host.key, bytes('other'))).status).toBe(400);
	});

	it('has a picture hidden by an admin with its link, who decides about it as any other', async () => {
		const admin = await signedIn(ADMIN_EMAIL);
		const owner = await signedIn('table-host@example.com', 'TableHost');
		const { code, host } = await atTableOf(owner, 'Ana');
		const shown = async (words: string) => {
			const { hash, status } = await picture(code, host.key, bytes(words));
			expect(status).toBe(204);
			const path = roomTablePicturePath(code, hash);
			return { path, load: async () => (await device.fetch(path)).status };
		};
		const hide = (from: Device, link: string) => from.post(PICTURE_LINK_API, { link });
		const hidden = async (path: string) =>
			((await (await hide(admin, `https://example.com${path}`)).json()) as { report?: number })
				.report!;
		const decide = async (report: number, decision: PictureDecision) =>
			expect((await admin.post(reportPicturePath(report), decision)).status).toBe(204);
		const notices = async () => (await owner.session()).user?.notices;

		const fine = await shown('fine after all');
		expect(await fine.load()).toBe(200);
		expect((await hide(owner, fine.path)).status).toBe(404);
		const first = await hidden(fine.path);
		expect(await fine.load()).toBe(404);
		const { reports } = (await (await admin.get('/api/reports')).json()) as ReportList;
		expect(reports.find(({ id }) => id === first)?.about?.account).toMatchObject({ id: owner.id });
		const seen = await admin.get(reportPicturePath(first));
		expect(await seen.text()).toBe('fine after all');
		await decide(first, { decision: 'allow' });
		expect(await fine.load()).toBe(200);

		const locked = await shown('locked');
		await decide(await hidden(locked.path), { decision: 'child-abuse' });
		expect(await locked.load()).toBe(404);
		// Whoever put it there must not learn from us that it was reported.
		expect(await notices()).toBeUndefined();

		const removed = await shown('somebody’s work');
		await decide(await hidden(removed.path), { decision: 'remove', rule: 'ownership' });
		expect(await removed.load()).toBe(404);
		expect(await notices()).toMatchObject([{ picture: 'removed', table: true, rule: 'ownership' }]);
		// Nor does the room take it again, and no link finds one that isn't there.
		expect((await picture(code, host.key, bytes('somebody’s work'))).status).toBe(
			PICTURE_HELD_STATUS
		);
		expect(await hidden(removed.path)).toBeUndefined();
		expect(await hidden(roomTablePicturePath(code, 'a'.repeat(64)))).toBeUndefined();
	});

	it('refuses a file that is no table, and a room with none out', async () => {
		const { code, host } = await atTable('Ana');
		expect((await put(roomTablePath(code), host.key, bytes('{"pieces":3}'))).status).toBe(422);
		const bare = await openRoom();
		const answer = await put(roomTablePath(bare.code), bare.host.key, table('a'.repeat(64)));
		expect(answer.status).toBe(404);
	});
});

describe("an imported table's scripts, on the device that runs the room", () => {
	const feeds = (phone: RoomPhone) =>
		(phone.messages as unknown as TableScriptFeed[]).flatMap((m) =>
			m.type === 'table-script' ? [m.feed] : []
		);
	async function running() {
		const at = await atTable('Ana', 'Ben');
		const { host, people } = at;
		act(people[0], card('Secret'));
		const { id } = (await people[1].until(() => changes(people[1])[0], 'the card')).set[0];
		say(host, { type: 'table-script-start' });
		const all = await host.until(() => feeds(host).find((f) => f.type === 'all'), 'every piece');
		return { ...at, id, turn: all.turn, piece: all.pieces[0] };
	}

	it('are told of every piece and change, and nobody else is', async () => {
		const { host, people, id, piece } = await running();
		expect(piece).toMatchObject({ id, pile: [{ front: { words: 'Secret' } }] });
		act(people[1], { do: 'turn-over', id });
		const heard = await host.until(
			() => feeds(host).find((f) => f.type === 'change'),
			'the change'
		);
		expect(heard).toMatchObject({ set: [{ id, down: true }] });
		expect(people.flatMap(feeds)).toEqual([]);
		// Everyone is told that it is, once.
		say(host, { type: 'table-script-start' });
		expect((await come(people[0])).scripts).toBe(true);
		say(host, { type: 'table-script-stop' });
		await people[0].until(
			() => changes(people[0]).find((m) => m.line?.did === 'scripts-off'),
			'that they stopped'
		);
		const { log, scripts } = await come(people[0]);
		expect(scripts).toBeUndefined();
		// Nothing more is sent once they have stopped.
		const sent = feeds(host).length;
		act(people[1], card('Later'));
		await people[0].until(
			() => changes(people[0]).find((m) => JSON.stringify(m.set).includes('Later')),
			'a card after they stopped'
		);
		expect(feeds(host)).toHaveLength(sent);
		expect(log.map(({ did, by }) => [did, by])).toEqual([
			['add', 'Ana'],
			['scripts-on', ''],
			['turn-over', 'Ben'],
			['scripts-off', '']
		]);
		say(host, { type: 'table-script-start' });
		// Only that device starts them.
		say(people[0], { type: 'table-script-start' });
		act(people[1], { do: 'turn-over', id });
		await host.until(() => feeds(host).filter((f) => f.type === 'change')[1], 'the next one');
		expect(people.flatMap(feeds)).toEqual([]);
	});

	it("don't start while someone who holds cards is away, so everyone is told first", async () => {
		const { host, people } = await atTable('Ana', 'Ben');
		const [ana, ben] = people;
		act(ana, card('Ace'));
		const { id } = (await ben.until(() => changes(ben)[0], 'the card')).set[0];
		act(ben, { do: 'take', id, to: 'hand' });
		await ana.until(() => changes(ana)[1], 'the card taken');
		ben.close();
		await ana.until(
			() =>
				(ana.last('player-view') as { lobby?: { people: unknown[] } })?.lobby?.people.length === 1,
			'Ben gone'
		);
		say(host, { type: 'table-script-start' });
		await host.until(() => feeds(host)[0], 'who it waits for');
		expect(feeds(host)).toEqual([{ type: 'waiting', names: ['Ben'] }]);
		expect(JSON.stringify(host.messages)).not.toContain('Ace');
		expect((await come(ana)).scripts).toBeUndefined();
	});

	it('are heard only by the device running them, and end when another takes the room over', async () => {
		const { code, host, people, id } = await running();
		const [ana, ben] = people;
		const ended = (phone: RoomPhone) => changes(phone).find((m) => m.line?.did === 'scripts-off');
		// The same host's device, back without its scripts.
		const other = await RoomPhone.connect(code, 'host', host.key);
		await other.until(() => other.last('host-view'), 'the room');
		act(ben, { do: 'turn-over', id });
		await host.until(() => feeds(host).find((f) => f.type === 'change'), 'the change');
		await other.until(() => other.last('host-view'));
		expect(feeds(other)).toEqual([]);
		expect(ended(ana)).toBeUndefined();

		const { me } = ana.last('player-view') as unknown as { me: { memberId: string } };
		const codeHash = await sha256Hex('123456');
		host.send({ type: 'open-transfer', codeHash, bringGame: false, to: me.memberId });
		await ana.until(() => ana.last('transfer-offer'), 'the offer');
		const claim = await RoomPhone.connect(code, 'claim', undefined, new Device(), {
			member: ana.key
		});
		claim.send({ type: 'take-room', offer: true });
		await ben.until(() => ended(ben), 'the end of the scripts');
		expect((await come(ben)).scripts).toBeUndefined();
		const next = await RoomPhone.connect(code, 'host', claim.key);
		await next.until(() => next.last('host-view'), 'the room');
		act(ben, card('Later'));
		await ana.until(
			() => changes(ana).find((m) => JSON.stringify(m.set).includes('Later')),
			'a card after it'
		);
		expect(feeds(next)).toEqual([]);
	});

	it('change pieces for everyone, which nobody can undo', async () => {
		const { host, people, piece, turn } = await running();
		const [ana] = people;
		const moved = { ...piece, x: 20, y: 30, down: true };
		const change = { set: [{ piece: moved, was: 0 }], gone: [] };
		say(host, { type: 'table-script-change', turn, n: 1, change });
		const seen = await ana.until(() => changes(ana)[2], 'the move');
		expect(seen).toMatchObject({ set: [{ x: 20, y: 30, face: {} }], final: [expect.any(String)] });
		expect(JSON.stringify(seen)).not.toContain('Secret');
		await host.until(() => feeds(host).find((f) => f.type === 'done' && f.n === 1), 'its answer');
		const now = await come(ana);
		expect(now.log).toMatchObject([{ did: 'add', final: true }, { did: 'scripts-on' }]);
	});

	it('are sent the table again when a pile changed first, and what they made before is void', async () => {
		const { host, people, piece, turn } = await running();
		const [ana] = people;
		act(ana, { do: 'turn-over', id: piece.id });
		await host.until(() => feeds(host).find((f) => f.type === 'change'), 'the change');
		const change = { set: [{ piece: { ...piece, x: 1 }, was: 0 }], gone: [] };
		say(host, { type: 'table-script-change', turn, n: 1, change });
		say(host, { type: 'table-script-change', turn, n: 2, change: { set: [], gone: [] } });
		const again = await host.until(
			() => feeds(host).filter((f) => f.type === 'all')[1],
			'the table again'
		);
		expect(again).toMatchObject({ turn: turn + 1, pieces: [{ x: 50, down: true }] });
		expect(feeds(host).some((f) => f.type === 'done')).toBe(false);
	});

	it('put out buttons, hear who presses them, and talk to one person or all', async () => {
		const { code, host, people, id } = await running();
		const [ana, ben] = people;
		const button = {
			...{ id: 'abc123:button:0', kind: 'button' as const, on: id, x: 0, y: 0 },
			...{ width: 9, height: 4, turn: 0, label: 'Deal', size: 2 }
		};
		say(host, { type: 'table-script-buttons', set: [button, { id: 'nonsense' }], gone: [] });
		const shown = await ben.until(
			() => heard(ben).find((m) => m.type === 'table-buttons'),
			'the button'
		);
		expect(shown).toMatchObject({ set: [button], gone: [] });
		say(ben, { type: 'table-press', id: button.id });
		say(ben, { type: 'table-press', id: 'abc123:button:7' });
		const pressed = await host.until(
			() => feeds(host).find((f) => f.type === 'press'),
			'the press'
		);
		const view = ben.last('player-view') as unknown as { me: { memberId: string } };
		expect(pressed).toEqual({ type: 'press', by: view.me.memberId, id: button.id });

		say(host, { type: 'table-script-say', words: 'Only Ben', to: view.me.memberId });
		say(host, { type: 'table-script-say', words: 'Everyone', loud: true });
		for (const phone of [ana, ben])
			await phone.until(
				() => heard(phone).find((m) => m.type === 'table-said' && m.loud),
				'the words'
			);
		const said = (phone: RoomPhone) =>
			heard(phone).flatMap((m) => (m.type === 'table-said' ? [m.words] : []));
		expect(said(ana)).toEqual(['Everyone']);
		expect(said(ben)).toEqual(['Only Ben', 'Everyone']);

		// Someone who comes later sees the buttons too, until the scripts stop.
		const late = await sit(code, 'Cy');
		expect((await come(late)).buttons).toEqual([button]);
		say(host, { type: 'table-script-stop' });
		await late.until(
			() => heard(late).find((m) => m.type === 'table-buttons' && m.all && !m.set.length),
			'no buttons'
		);
	});
});
