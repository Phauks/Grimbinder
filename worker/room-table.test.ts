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
