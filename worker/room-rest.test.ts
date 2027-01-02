import { evictDurableObject, runDurableObjectAlarm } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { TableAct } from '../src/lib/core/open-table/acts.ts';
import type { Piece } from '../src/lib/core/open-table/pieces.ts';
import type { SeatId } from '../src/lib/core/model/index.ts';
import { roomTablePath, type TableServerMessage } from '../src/lib/core/sync/room-table.ts';
import { REMOVED_PROBE_HEADER, removedProbe } from '../src/lib/core/sync/room-removed.ts';
import type { HostView, RoomState } from '../src/lib/core/sync/room.ts';
import type { PublicGameState } from '../src/lib/core/sync/public-projection.ts';
import { UNFINISHED_MS } from '../src/lib/core/sync/unfinished-game.ts';
import { Device, memberId, openRoom, RoomPhone, signedIn, testEnv } from './testing/client.ts';
import { inRoom, seatedRoom, SECRET, slowRoom, view } from './testing/slow-room.ts';

// Trevor, 2027-01-01: a game left half way is kept by itself for 30 days, and nothing else is.

const NIGHT = { kind: 'night', number: 2 } as PublicGameState['now'];
const DAY_MS = 24 * 60 * 60 * 1000;

const roomObject = (code: string) => testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code));
/** A day goes by with nobody in the room. */
async function dayAlone(code: string) {
	// Again if the room was still answering its devices, which gives it another day.
	await expect
		.poll(async () => {
			// What a game with moments of its own keeps of when the room expires.
			await inRoom(code, async (storage) => {
				if (await storage.get('expiresAt')) await storage.put('expiresAt', Date.now());
			});
			expect(await runDurableObjectAlarm(roomObject(code))).toBe(true);
			return inRoom(code, (storage) => storage.get('room'));
		})
		.toBeUndefined();
}
const keysIn = (code: string) =>
	inRoom(code, async (storage) => [...(await storage.list()).keys()]);
const gone = (phone: RoomPhone) =>
	phone.until(() => phone.messages.find((m) => m.reason === 'no-room'), 'hearing it is gone');
const act = (phone: RoomPhone, what: TableAct) => phone.send({ type: 'table-act', act: what });
const tables = (phone: RoomPhone) =>
	(phone.messages as unknown as TableServerMessage[]).filter((m) => m.type === 'table-all');

async function seesTable(phone: RoomPhone) {
	phone.send({ type: 'table-get' });
	return phone.until(() => tables(phone)[0], 'the whole table');
}

/** An open table with Ana's card in her hand and one on the table. */
async function tableLeft() {
	const { code, host } = await openRoom();
	const ana = await RoomPhone.connect(code, 'player');
	await ana.until(() => view(ana), 'joining');
	ana.send({ type: 'request', name: 'Ana' });
	host.send({ type: 'lobby', place: 'online' });
	host.send({ type: 'lobby-table', table: 'table-one' });
	await ana.until(() => view(ana)?.lobby?.table, 'the table');
	const card = { do: 'add', shape: 'card', colour: '#c0392b', count: 1, y: 50 } as const;
	act(ana, { ...card, words: 'Mine', x: 20 });
	act(ana, { ...card, words: 'Everyone’s', x: 70 });
	const set = () =>
		(ana.messages as unknown as TableServerMessage[]).flatMap((m) =>
			m.type === 'table-change' ? m.set : []
		);
	await ana.until(() => set().length === 2, 'the cards');
	act(ana, { do: 'take', id: set()[0].id, to: 'hand' });
	const hand = (phone: RoomPhone) =>
		(phone.messages as unknown as TableServerMessage[]).find(
			(m) => m.type === 'table-change' && m.hand?.length
		);
	await ana.until(() => hand(ana), 'the hand');
	return { code, host, ana };
}

describe('a game left half way', () => {
	it('gives everyone the table and their own hand back after the day alone', async () => {
		const { code, host, ana } = await tableLeft();
		await dayAlone(code);
		await ana.until(() => ana.closed, 'the connection to close');
		// Nothing tells its devices to forget the room.
		expect([...ana.messages, ...host.messages].map((m) => m.type)).not.toContain('closed');

		const back = await RoomPhone.connect(code, 'player', ana.key);
		expect(await seesTable(back)).toMatchObject({
			table: 'table-one',
			pieces: [{ face: { words: 'Everyone’s' } }],
			hand: [{ face: { words: 'Mine' } }]
		});
		expect(view(back)?.me.name).toBe('Ana');
		// Its host runs it again, and it has its day from now on.
		const runs = await RoomPhone.connect(code, 'host', host.key);
		await runs.until(() => runs.last('host-view'), 'the host’s view');
		const alarm = await inRoom(code, (storage) => storage.getAlarm());
		expect(alarm! - Date.now()).toBeLessThanOrEqual(DAY_MS);
	});

	it('is opened only by a device that was in it, until one of them is back', async () => {
		const { code, ana } = await tableLeft();
		await dayAlone(code);
		await gone(await RoomPhone.connect(code, 'player'));
		const asked = async (probe?: string) =>
			(
				await new Device().get(`/api/room/${code}`, probe ? { [REMOVED_PROBE_HEADER]: probe } : {})
			).json();
		expect(await asked()).toEqual({ open: false });
		expect(await asked(await removedProbe(code, await memberId('0'.repeat(64))))).toEqual({
			open: false
		});
		expect(await asked(await removedProbe(code, await memberId(ana.key)))).toMatchObject({
			open: true
		});
		const file = await new Device().get(roomTablePath(code));
		expect(file.status).toBe(404);
		expect(await keysIn(code)).toContain('resting');

		await seesTable(await RoomPhone.connect(code, 'player', ana.key));
		const friend = await RoomPhone.connect(code, 'player');
		await friend.until(() => view(friend), 'joining');
	});

	it('keeps its code from anyone else’s room', async () => {
		const { code } = await tableLeft();
		await dayAlone(code);
		expect(await roomObject(code).open('f'.repeat(64), code)).toBe(false);
	});

	it('goes for good 30 days after anyone was there', async () => {
		const { code, ana } = await tableLeft();
		await dayAlone(code);
		const ends = await inRoom(code, (storage) => storage.getAlarm());
		expect(ends! - Date.now()).toBeGreaterThan(UNFINISHED_MS - DAY_MS - 60_000);
		expect(ends! - Date.now()).toBeLessThanOrEqual(UNFINISHED_MS - DAY_MS + 1000);
		// An alarm that rings again before then only puts right what was cut off.
		await dayAlone(code);
		expect(await keysIn(code)).toContain('resting');
		await inRoom(code, async (storage) => {
			const kept = (await storage.get<{ room: RoomState; usedAt: number }>('resting'))!;
			await storage.put('resting', { ...kept, usedAt: Date.now() - UNFINISHED_MS });
		});
		await dayAlone(code);
		expect(await keysIn(code)).toEqual([]);
		await gone(await RoomPhone.connect(code, 'player', ana.key));
	});

	it('keeps the seats of a Storyteller’s game that began, and no copy of the grimoire', async () => {
		const { code, host, phones } = await seatedRoom({ now: NIGHT, standIn: true });
		const copy = () => inRoom(code, (storage) => storage.get('stand-in-grimoire'));
		await expect.poll(copy).toBeDefined();
		await dayAlone(code);
		const kept = await inRoom(code, async (storage) => JSON.stringify([...(await storage.list())]));
		expect(kept).not.toContain(SECRET);
		const ana = await RoomPhone.connect(code, 'player', phones[0].key);
		await ana.until(() => view(ana)?.me.seatId, 'her seat');
		expect(view(ana)).toMatchObject({ me: { name: 'Ana', seatId: 's1' as SeatId } });
		const runs = await RoomPhone.connect(code, 'host', host.key);
		await runs.until(() => runs.last('host-view'), 'the host’s view');
		// The Storyteller may close it for good, as any room.
		runs.send({ type: 'close' });
		await runs.until(() => runs.closed, 'closing');
		await expect.poll(() => keysIn(code)).toEqual([]);
	});

	it('has its clocks stopped from when the last of them left', async () => {
		const { code, host, ana } = await tableLeft();
		const add = { do: 'add', shape: 'clock', count: 1, x: 50, y: 20, words: '' } as const;
		act(ana, { ...add, colour: '#c0392b' });
		const seen = (phone: RoomPhone) =>
			(phone.messages as unknown as TableServerMessage[])
				.flatMap((m) => (m.type === 'table-change' ? m.set : []))
				.findLast((piece) => piece.clock);
		const { id } = await ana.until(() => seen(ana), 'the clock');
		act(ana, { do: 'clock', id, step: { to: 'down', seconds: 600 } });
		act(ana, { do: 'clock', id, step: { to: 'go' } });
		await ana.until(() => seen(ana)?.clock?.startedAt, 'the clock running');
		// One after the other: the room writes down when each who is the last to go does.
		ana.close();
		await host.until(
			() => !(host.last('host-view') as unknown as HostView).present?.length,
			'Ana away'
		);
		host.close();
		const left = () => inRoom(code, (storage) => storage.get<number>('left-at'));
		await expect.poll(left).toBeDefined();

		// Two minutes on the clock, then an hour away.
		const now = Date.now();
		const HOUR = 60 * 60 * 1000;
		const ran = async (gone: number) =>
			inRoom(code, async (storage) => {
				const key = `table:piece:${id}`;
				const piece = (await storage.get<Piece>(key))!;
				const startedAt = now - gone - 120_000;
				await storage.put(key, { ...piece, clock: { ...piece.clock!, startedAt } });
				await storage.put('left-at', now - gone);
			});
		await ran(HOUR);
		// As the room wakes from its sleep, with nothing in memory.
		await evictDurableObject(roomObject(code));
		const back = await RoomPhone.connect(code, 'player', ana.key);
		const { pieces } = await seesTable(back);
		expect(pieces.find((piece) => piece.id === id)?.clock).toEqual({
			mode: 'down',
			durationMs: 600_000,
			elapsedMs: 120_000
		});
	});

	it('has nobody’s name left in it once they leave, from afar too', async () => {
		const left = async (code: string, phone: RoomPhone) => {
			await dayAlone(code);
			const again = await RoomPhone.connect(code, 'player', phone.key);
			again.send({ type: 'leave' });
			await again.until(() => again.closed, 'leaving');
			await dayAlone(code);
			expect(await keysIn(code)).toContain('resting');
			return inRoom(code, async (storage) => JSON.stringify([...(await storage.list())]));
		};
		const seats = ['Ana', 'Bo'].map((playerName, i) => ({
			seatId: `s${i + 1}`,
			seatNumber: i + 1,
			dead: false,
			playerName
		}));
		const town = await seatedRoom({ now: NIGHT, seats } as unknown as Partial<PublicGameState>);
		const kept = await left(town.code, town.phones[0]);
		expect(kept).not.toContain('Ana');
		expect(kept).toContain('Bo');
		const table = await tableLeft();
		expect(await left(table.code, table.ana)).not.toContain('Ana');

		// Nor in the log, where her hand was given to someone while she was away.
		const { code, host, ana } = await tableLeft();
		const bo = await RoomPhone.connect(code, 'player');
		await bo.until(() => view(bo), 'joining');
		bo.send({ type: 'request', name: 'Bo' });
		const people = () => view(bo)?.lobby?.people ?? [];
		await bo.until(() => people().length === 2, 'both there');
		const [anaId, boId] = ['Ana', 'Bo'].map((name) => people().find((p) => p.name === name)!.id);
		host.send({ type: 'lobby', place: 'online', by: boId });
		ana.close();
		await bo.until(() => people().length === 1, 'Ana away');
		host.send({ type: 'table-give-hand', from: anaId, to: boId });
		await bo.until(() => JSON.stringify(bo.messages).includes('give-hand'), 'her hand');
		const again = await RoomPhone.connect(code, 'player', ana.key);
		const log = await left(code, again);
		expect(log).toContain('give-hand');
		expect(log).not.toContain('Ana');
	});

	it('of two weeks with nobody in a slow game rests the same', async () => {
		const { code, phones } = await slowRoom(NIGHT);
		await dayAlone(code);
		expect(await keysIn(code)).toContain('resting');
		const ana = await RoomPhone.connect(code, 'player', phones[0].key);
		await ana.until(() => view(ana)?.me.seatId, 'her seat');
	});

	it('isn’t kept when nothing began, or its people were told that it goes after a day', async () => {
		const { code } = await seatedRoom({ now: { kind: 'setup' } });
		await dayAlone(code);
		expect(await keysIn(code)).toEqual([]);
		const old = await tableLeft();
		await inRoom(old.code, (storage) => storage.delete('keeps-game'));
		await dayAlone(old.code);
		expect(await keysIn(old.code)).toEqual([]);
	});

	it('asks strangers for an account of an adult still, once it was in Public games', async () => {
		const { code, host, ana } = await tableLeft();
		await inRoom(code, (storage) => storage.put('listing', { name: 'Open to all' }));
		await dayAlone(code);
		await RoomPhone.connect(code, 'player', ana.key).then(seesTable);
		const runs = await RoomPhone.connect(code, 'host', host.key);
		const told = await runs.until(() => runs.last('listing'), 'hearing it came off');
		expect(told.listing).toBeNull();
		expect(await roomObject(code).publicGame(code)).toBeUndefined();
		const stranger = await RoomPhone.connect(code, 'player');
		await stranger.until(() => stranger.messages.find((m) => m.reason === 'sign-in'), 'sign in');
		const young = await RoomPhone.connect(
			code,
			'player',
			undefined,
			await signedIn('young@example.com')
		);
		await young.until(() => young.messages.find((m) => m.reason === 'age'), 'the age question');
	});
});

/** Every key a room stores under, each with something in it; a room's own modules name them. */
const EVERYTHING = [
	'accounts',
	'art',
	'art:0',
	'avatars',
	'background',
	'background:0',
	'chat-blocks',
	'clock',
	'clock:0',
	'country',
	'expiresAt',
	'games-run',
	'grimoire',
	'image:board',
	'image:face',
	'images',
	'ledger-game',
	'listing',
	'listing-host',
	'listing-host-account',
	'night-grimoire:s1',
	'origin',
	'place:0',
	'pro',
	'reveal',
	'script',
	'shared-desk:notes',
	'shared-entry:000000000001',
	'shared-log',
	'slow-push',
	'sounds:one',
	'stand-in-grimoire',
	'storytellers',
	'towns',
	'town-1:grimoire',
	'town-1:ledger-game',
	'town-1:script',
	'town-1:shared-entry:1',
	'town-1:shared-log',
	'town-5:script',
	'transfer-grimoire',
	'voice',
	'voice-level',
	'voice-moderation',
	'voice-moves',
	'voice-record',
	'voice-record-keys',
	'voice-sfu',
	'voice-stream',
	'voice-stream-accounts',
	'voice-stream-chat',
	'voice-stream-file',
	'voice-stream-pages',
	'voice-transcribe',
	'voice-transcribe-closing',
	'voice-transcribe-streams',
	'waiting:voice',
	'what a later build stores'
];

describe('what stays of a room whose game isn’t finished', () => {
	it('is the game and nothing else of all that a room stores', async () => {
		const { code, ana } = await tableLeft();
		const member = await memberId(ana.key);
		const before = (await inRoom(code, async (storage, ctx) => {
			for (const key of EVERYTHING) await storage.put(key, {});
			await storage.put({
				images: [{ hash: 'board', at: 1 }],
				avatars: { [member]: 'face', someone: 'board' }
			});
			for (let i = 0; i < 70; i++) await storage.put(`waiting:${i}`, 'many');
			ctx.storage.sql.exec('CREATE TABLE IF NOT EXISTS kept_chat (id TEXT)');
			return storage.get<RoomState>('room');
		}))!;
		const words = { pronouns: 'she/her', tagline: 'Hi', nameColour: '#ff0000' };
		await inRoom(code, (storage) =>
			storage.put('room', {
				...before,
				members: before.members.map((m) => ({
					...m,
					...words,
					avatar: 'imp',
					picture: 'face',
					flags: ['one'],
					details: [{ label: 'Town', text: 'Here' }]
				})),
				storytellerFlags: ['one'],
				messages: [{ id: 'm', memberId: member, text: 'Psst', at: 1 }],
				guesses: { [member]: {} },
				grimViewers: [member],
				pictures: { reports: [] },
				removed: [{ memberId: 'out', name: 'Eve', picture: 'face' }],
				coStorytellers: [{ keyHash: 'b'.repeat(64), name: 'Riley', since: 1 }]
			})
		);
		await dayAlone(code);
		expect((await keysIn(code)).filter((key) => !key.startsWith('table:'))).toEqual([
			'art',
			'art:0',
			'background',
			'background:0',
			'clock',
			'clock:0',
			'code',
			'games-run',
			'image:board',
			'images',
			'keeps-game',
			'ledger-game',
			'left-at',
			'resting',
			'script',
			'sounds:one',
			'town-1:ledger-game',
			'town-1:script',
			'town-5:script',
			'was-listed'
		]);
		const { room } = (await inRoom(code, (storage) =>
			storage.get<{ room: RoomState }>('resting')
		))!;
		expect(room).toEqual({
			schemaVersion: before.schemaVersion,
			hostKeyHash: before.hostKeyHash,
			lobby: before.lobby,
			members: [{ memberId: member, name: 'Ana' }],
			removed: [{ memberId: 'out', name: 'Eve' }]
		});
	});
});
