import { evictDurableObject, runInDurableObject } from 'cloudflare:test';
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
	TABLE_IN_HAND_STATUS,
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
		expect(Object.values(toAna.hands!)).toEqual([1, 1]);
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

	describe('a hand whose owner is away', () => {
		const idOf = (phone: RoomPhone) =>
			(phone.last('player-view') as unknown as { me: { memberId: string } }).me.memberId;
		const given = (phone: RoomPhone) =>
			changes(phone).find((m) => m.line?.did === 'give-hand' || m.line?.did === 'put-hand');
		/** Ana's device runs the room, and Ben holds the Ace. */
		async function benHolds() {
			const at = await atTable('Ana', 'Ben', 'Cleo');
			const [ana, ben, cleo] = at.people;
			const [anaId, benId, cleoId] = at.people.map(idOf);
			say(at.host, { type: 'lobby', place: 'online', by: anaId });
			act(ana, card('Ace'));
			const { id } = (await ben.until(() => changes(ben)[0], 'the card')).set[0];
			act(ben, { do: 'turn-over', id });
			act(ben, { do: 'take', id, to: 'hand' });
			await ana.until(() => changes(ana)[2], 'the card taken');
			return { ...at, ana, ben, cleo, anaId, benId, cleoId };
		}
		const gone = (phone: RoomPhone, left: number) =>
			phone.until(
				() =>
					(phone.last('player-view') as { lobby?: { people: unknown[] } })?.lobby?.people.length ===
					left,
				'them gone'
			);

		it('goes to who the host picks, and only they see it', async () => {
			const { host, ana, ben, cleo, benId, cleoId } = await benHolds();
			// Nobody but the host gives it, and never while they are here.
			say(host, { type: 'table-give-hand', from: benId, to: cleoId });
			ben.close();
			await gone(ana, 2);
			say(cleo, { type: 'table-give-hand', from: benId, to: cleoId });
			// Nor to someone who isn't here.
			say(host, { type: 'table-give-hand', from: benId, to: 'nobody' });
			say(host, { type: 'table-give-hand', from: benId, to: cleoId });
			const told = await ana.until(() => given(ana), 'the hand given');
			expect(told).toMatchObject({
				seq: 4,
				hands: { [cleoId]: 1 },
				line: { by: 'Ana', did: 'give-hand', from: 'Ben', to: 'Cleo' }
			});
			expect(JSON.stringify(told)).not.toContain('Ace');
			await cleo.until(() => given(cleo), 'the hand');
			expect(given(cleo)!.hand).toMatchObject([{ face: { words: 'Ace' } }]);
		});

		it('goes face down on the table', async () => {
			const { host, ana, ben, cleo, benId } = await benHolds();
			ben.close();
			await gone(ana, 2);
			say(host, { type: 'table-give-hand', from: benId, x: 'left', y: 3 });
			say(host, { type: 'table-give-hand', from: benId, x: 30, y: 40 });
			const told = await cleo.until(() => given(cleo), 'the hand put down');
			expect(told).toMatchObject({
				seq: 4,
				hands: {},
				set: [{ x: 30, y: 40, down: true, face: {} }],
				line: { by: 'Ana', did: 'put-hand', from: 'Ben' }
			});
			expect(JSON.stringify(told)).not.toContain('Ace');
		});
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

describe('a game left half way', () => {
	it('is there as it was for whoever comes back, their own hand with them', async () => {
		const { code, people } = await atTable('Ana', 'Ben');
		const [ana, ben] = people;
		act(ana, card('Secret'));
		const { id } = (await ben.until(() => changes(ben)[0], 'the card')).set[0];
		act(ana, { do: 'take', id, to: 'hand' });
		await ben.until(() => changes(ben)[1], 'the card in a hand');
		for (const person of people) person.close();
		await evictDurableObject(testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code)));

		const back = await RoomPhone.connect(code, 'player', ana.key);
		expect((await come(back)).hand).toMatchObject([{ face: { words: 'Secret' } }]);
		const other = await RoomPhone.connect(code, 'player', ben.key);
		const seen = await come(other);
		expect(seen.hand).toEqual([]);
		expect(Object.values(seen.hands)).toEqual([1]);
		expect(seen.pieces).toEqual([]);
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

	it('has rulebooks everyone is told of, which only the host adds to', async () => {
		const { code, host, people } = await atTable('Ana');
		const [ana] = people;
		const books = () => heard(ana).filter((m) => m.type === 'table-books');
		const rules = { name: 'Rules', link: 'https://books.test/rules.pdf', page: 3 };
		const more = { name: 'More', link: 'https://books.test/more.pdf' };
		const file = JSON.stringify({
			name: 'The Inn',
			size: { width: 300, height: 200 },
			pieces: [],
			books: [rules, rules, { name: 'Open', link: 'http://books.test/open.pdf' }]
		});
		expect((await put(roomTablePath(code), host.key, bytes(file))).status).toBe(204);
		const opened = await ana.until(() => wholes(ana)[1], 'the new table');
		expect(opened.books).toEqual([{ id: expect.any(String), ...rules }]);

		say(ana, { type: 'table-book-add', book: { name: 'Not hers', link: more.link } });
		say(host, { type: 'table-book-add', book: more });
		const both = await ana.until(() => books()[0], 'the second book');
		expect(both.books).toMatchObject([rules, more]);
		say(ana, { type: 'table-book-remove', id: both.books[0].id });
		say(host, { type: 'table-book-remove', id: both.books[1].id });
		const one = await ana.until(() => books()[1], 'the book gone');
		expect(one.books).toMatchObject([rules]);
		expect((await come(ana)).books).toEqual(one.books);
	});

	it('is taken only from the device that runs the room', async () => {
		const { code, people } = await atTable('Ana');
		const [ana] = people;
		expect((await picture(code, ana.key, bytes('mine'))).status).toBe(403);
		expect((await put(roomTablePath(code), ana.key, table('a'.repeat(64)))).status).toBe(403);
	});

	it('goes back whole to the device that runs the room, once every hand is empty', async () => {
		const { code, host, people } = await atTable('Ana', 'Ben');
		const [ana, ben] = people;
		const whole = (key: string) =>
			device.fetch(roomTablePath(code), { method: 'POST', raw: bytes(key) });
		act(ana, card('Secret'));
		const { id } = (await ben.until(() => changes(ben)[0], 'the card')).set[0];
		act(ana, { do: 'turn-over', id });
		await ben.until(() => changes(ben)[1], 'the card turned over');
		expect((await whole(ana.key)).status).toBe(403);
		expect(changes(ben)).toHaveLength(2);

		const answer = await whole(host.key);
		expect(answer.headers.get('Cache-Control')).toBe('no-store');
		expect(await answer.json()).toMatchObject({
			pieces: [{ down: true, pile: [{ front: { words: 'Secret' } }] }]
		});
		// Everyone is told, and only that.
		const told = await ben.until(() => changes(ben)[2], 'the line');
		expect(told).toMatchObject({ set: [], gone: [], line: { did: 'save' } });
		expect(JSON.stringify(told)).not.toContain('Secret');

		act(ana, { do: 'take', id, to: 'hand' });
		await ben.until(() => changes(ben)[3], 'a card in a hand');
		expect((await whole(host.key)).status).toBe(TABLE_IN_HAND_STATUS);
		expect(changes(ben)).toHaveLength(4);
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

	it('send each person only what they may see of a screen, and hear only what they can press', async () => {
		const { code, host, people } = await running();
		const [ana, ben] = people;
		const idOf = (phone: RoomPhone) =>
			(phone.last('player-view') as unknown as { me: { memberId: string } }).me.memberId;
		const part = { kind: 'button' as const, width: 90, height: 30, press: true as const };
		const screen = {
			...{ id: 'view', width: 1920, height: 1080 },
			parts: [
				{ ...part, id: 1, words: 'For all' },
				{ ...part, id: 2, words: "Ana's", who: [idOf(ana)] },
				{ ...part, id: 3, words: 'Not now', off: true as const }
			]
		};
		const own = { id: 'own', width: 50, height: 50, parts: [screen.parts[1]] };
		say(host, { type: 'table-script-screens', set: [screen, own], gone: [] });
		const shown = async (phone: RoomPhone) =>
			(
				await phone.until(
					() => heard(phone).findLast((m) => m.type === 'table-screens'),
					'the screens'
				)
			).set;
		const words = (parts: readonly { words?: string }[]) => parts.map((one) => one.words);
		const anas = await shown(ana);
		expect(anas.map(({ id, parts }) => [id, words(parts)])).toEqual([
			['view', ['For all', "Ana's", 'Not now']],
			['own', ["Ana's"]]
		]);
		const bens = await shown(ben);
		expect(bens.map(({ id, parts }) => [id, words(parts)])).toEqual([
			['view', ['For all', 'Not now']]
		]);
		// Nobody is told who else sees what.
		expect(JSON.stringify([anas, bens])).not.toContain('"who"');

		for (const id of ['view:screen:2', 'own:screen:2', 'view:screen:3', 'view:screen:1'])
			say(ben, { type: 'table-press', id });
		const presses = () => feeds(host).filter((f) => f.type === 'press');
		await host.until(() => presses()[0], "Ben's press");
		say(ana, { type: 'table-press', id: 'own:screen:2' });
		await host.until(() => presses().length === 2 || undefined, 'the presses');
		expect(presses()).toEqual([
			{ type: 'press', by: idOf(ben), id: 'view:screen:1', text: '-1' },
			{ type: 'press', by: idOf(ana), id: 'own:screen:2', text: '-1' }
		]);

		// A change only Ana can see is sent to her alone.
		const count = () => heard(ben).filter((m) => m.type === 'table-screens').length;
		const before = count();
		say(host, { type: 'table-script-screens', set: [], gone: ['own'] });
		await ana.until(
			() => heard(ana).find((m) => m.type === 'table-screens' && m.gone.includes('own')),
			'one gone'
		);
		const late = await sit(code, 'Cy');
		expect((await come(late)).screens?.map(({ parts }) => words(parts))).toEqual([
			['For all', 'Not now']
		]);
		expect(count()).toBe(before);
		say(host, { type: 'table-script-stop' });
		await late.until(
			() => heard(late).find((m) => m.type === 'table-screens' && m.gone.includes('view')),
			'no screens'
		);
	});
});
