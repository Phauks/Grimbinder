import { evictDurableObject, runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import moon from '../src/lib/core/nomination-clock/full-moon.fixture.json' with { type: 'json' };
import type { VoiceView } from '../src/lib/core/sync/room-voice.ts';
import { placeLookPath, roomBackgroundPath } from '../src/lib/core/sync/room-background.ts';
import { roomClockPath } from '../src/lib/core/sync/room-clock.ts';
import type { PublicGameState } from '../src/lib/core/sync/public-projection.ts';
import type { SeatId } from '../src/lib/core/model/index.ts';
import type { HostView, PlayerView } from '../src/lib/core/sync/room-protocol.ts';
import {
	Device,
	memberId,
	newKey,
	openRoom,
	RoomPhone,
	testEnv,
	type FromRoom
} from './testing/client.ts';

const SEATS = ['s1', 's2'] as SeatId[];
const GAME = 'game-1';

/** The table as the Storyteller's device publishes it. */
const table = (dead = false) =>
	({
		seats: SEATS.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead }))
	}) as unknown as PublicGameState;

const view = (phone: RoomPhone) => phone.last('player-view') as unknown as PlayerView | undefined;
const hostView = (phone: RoomPhone) => phone.last('host-view') as unknown as HostView;
const roomObject = (code: string) => testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code));

afterEach(() => void vi.useRealTimers());

/** A room with a game on the table and a phone in each of its seats. */
async function seatedRoom() {
	const { code, host } = await openRoom();
	const phones = await Promise.all(SEATS.map(() => RoomPhone.connect(code, 'player')));
	await Promise.all(phones.map((p) => p.until(() => view(p), 'joining')));
	host.send({ type: 'publish', gameId: GAME, state: table() });
	for (const [i, phone] of phones.entries()) {
		phone.send({ type: 'request', name: `Player ${i + 1}` });
		await phone.until(() => view(phone)?.me.name, 'its name');
		host.send({ type: 'seat', memberId: await memberId(phone.key), seatId: SEATS[i] });
		await phone.until(() => view(phone)?.me.seatId === SEATS[i], 'a seat');
	}
	return { code, host, phones };
}

/** Everything a phone was ever sent, to search for what it must not know. */
const heard = (phone: RoomPhone) => JSON.stringify(phone.messages);

describe('a script that holds its pictures', () => {
	// Trevor, 2026-12-31: "should have parity, all users should get same files".
	it('reaches players whole at 3.9 MB, those here and those who join later', async () => {
		const { code, host, phones } = await seatedRoom();
		const image = `data:image/png;base64,${'A'.repeat(3_900_000)}`;
		const script = {
			meta: { name: 'Dusk' },
			entries: [
				{ kind: 'custom', character: { id: 'lamp', name: 'Lamp', special: [], image } },
				{ kind: 'official', id: 'cardcounter' }
			]
		};
		host.send({ type: 'script', script: script as never });
		const later = await RoomPhone.connect(code, 'player');
		for (const phone of [...phones, later]) {
			await phone.until(() => phone.last('script'), 'the script');
			// Not `toEqual`: a failure would print the picture.
			expect(JSON.stringify(phone.last('script')!.script) === JSON.stringify(script)).toBe(true);
		}
	});
});

describe('opening and joining a room', () => {
	it('needs the key it was opened with to be its Storyteller', async () => {
		const { code, host } = await openRoom();
		const other = await RoomPhone.connect(code, 'host');
		await other.until(() => other.closed, 'being refused');
		expect(other.last('refused')?.reason).toBe('not-host');
		expect(other.last('host-view')).toBeUndefined();
		expect(host.closed).toBeUndefined();
	});

	it('refuses a code with no room, and an app too old to talk to it', async () => {
		const nobody = await RoomPhone.connect('000000', 'player');
		await nobody.until(() => nobody.closed, 'being refused');
		expect(nobody.last('refused')?.reason).toBe('no-room');

		const { code } = await openRoom();
		const old = await RoomPhone.connect(code, 'player');
		old.sendRaw(JSON.stringify({ type: 'hello', role: 'player', key: old.key, protocol: 0 }));
		await old.until(() => old.last('refused'), 'being refused');
		expect(old.last('refused')?.reason).toBe('too-old');
	});

	it('refuses to open one under a code in use', async () => {
		const { code } = await openRoom();
		expect(await roomObject(code).open('0'.repeat(64), code)).toBe(false);
	});

	it('says nothing about who holds which key', async () => {
		const { host, phones } = await seatedRoom();
		for (const phone of phones) {
			for (const other of [host, ...phones]) {
				if (other !== phone) expect(heard(phone)).not.toContain(other.key);
			}
			expect(heard(phone)).not.toContain('hostKeyHash');
		}
	});
});

describe('what each phone is sent', () => {
	it('is its own character, never another seat', async () => {
		const { host, phones } = await seatedRoom();
		const roles = { s1: { characterId: 'imp' }, s2: { characterId: 'chef' } };
		host.send({ type: 'roles', gameId: GAME, show: true, roles } as never);
		await Promise.all(phones.map((p) => p.until(() => view(p)?.role, 'a character')));
		expect(view(phones[0])?.role?.characterId).toBe('imp');
		expect(view(phones[1])?.role?.characterId).toBe('chef');
		expect(heard(phones[0])).not.toContain('chef');
		expect(heard(phones[1])).not.toContain('imp');
	});

	it('is the grimoire only with Grim view, and no longer once it is taken back', async () => {
		const { host, phones } = await seatedRoom();
		const [viewer, other] = phones;
		const share = (secret: string) =>
			host.send({ type: 'grim-view', grimoire: { saved: { secret } } });
		share('before anyone');
		host.send({ type: 'grim-viewers', members: [await memberId(viewer.key)] });
		await viewer.until(() => view(viewer)?.grimView, 'Grim view');
		share('for the viewer');
		await viewer.until(() => heard(viewer).includes('for the viewer'), 'the grimoire');
		host.send({ type: 'grim-viewers', members: [] });
		await viewer.until(() => !view(viewer)?.grimView, 'Grim view to end');
		share('after');
		host.send({ type: 'publish', gameId: GAME, state: table(true) });
		await viewer.until(() => view(viewer)?.public?.seats[0].dead, 'the next change');
		expect(heard(viewer)).not.toMatch(/before anyone|after/);
		expect(heard(other)).not.toContain('secret');
	});

	it('is the finished grimoire only once the game is over', async () => {
		const { host, phones } = await seatedRoom();
		const reveal = (secret: string) =>
			host.send({ type: 'reveal', gameId: GAME, grimoire: { saved: { secret } } });
		reveal('too soon');
		host.send({ type: 'game-over', gameId: GAME });
		reveal('at the end');
		const [phone] = phones;
		await phone.until(() => phone.last('reveal'), 'the finished grimoire');
		expect(heard(phone)).not.toContain('too soon');
	});

	it('leaves characters and keys out of what a Public Town and a spectator get', async () => {
		const { code, host } = await seatedRoom();
		const town = await RoomPhone.connect(code, 'town');
		const spectator = await RoomPhone.connect(code, 'player');
		const roles = { s1: { characterId: 'imp' }, s2: { characterId: 'chef' } };
		host.send({ type: 'roles', gameId: GAME, show: true, roles } as never);
		host.send({ type: 'publish', gameId: GAME, state: table(true) });
		const dead = (m?: FromRoom) => (m as unknown as PlayerView)?.public?.seats[0].dead;
		await town.until(() => dead(town.last('town-view')), 'the table');
		await spectator.until(() => dead(spectator.last('player-view')), 'the table');
		for (const phone of [town, spectator]) {
			expect(heard(phone)).not.toMatch(/imp"|chef"|host-view/);
		}
	});
});

describe('what a phone may change', () => {
	it("is nothing of the Storyteller's", async () => {
		const { code, host, phones } = await seatedRoom();
		const [phone, other] = phones;
		const otherId = await memberId(other.key);
		phone.send({ type: 'publish', gameId: 'mine', state: table(true) });
		phone.send({ type: 'grim-viewers', members: [await memberId(phone.key)] });
		phone.send({ type: 'remove', memberId: otherId });
		phone.send({ type: 'unseat', memberId: otherId });
		phone.send({ type: 'game-over', gameId: GAME });
		phone.send({ type: 'open-transfer', codeHash: '0'.repeat(64), bringGame: true });
		phone.send({ type: 'close' });
		phone.send({ type: 'request', name: 'Done' });
		await phone.until(() => view(phone)?.me.name === 'Done', 'its own change');
		const now = view(phone)!;
		expect(now.gameId).toBe(GAME);
		// In the order the phones reached the room, which is either one.
		expect([...now.takenSeats].sort()).toEqual(SEATS);
		expect(now.public?.seats[0].dead).toBe(false);
		expect(now.grimView).toBeUndefined();
		expect(now.ended).toBeUndefined();
		expect(other.closed).toBeUndefined();
		expect(hostView(host).transfer).toBeUndefined();
		expect((await new Device().get(`/api/room/${code}`)).status).toBe(200);
	});

	it('is dropped when it is too large or not a message', async () => {
		const { phones } = await seatedRoom();
		const [phone] = phones;
		phone.sendRaw(JSON.stringify({ type: 'request', name: 'Big', pad: 'x'.repeat(70_000) }));
		phone.sendRaw('not json');
		phone.sendRaw('{"type":"nonsense"}');
		phone.send({ type: 'request', name: 'Small' });
		await phone.until(() => view(phone)?.me.name === 'Small', 'its name');
		expect(heard(phone)).not.toContain('Big');
	});

	it('is nothing once removed, until let back in', async () => {
		const { code, host, phones } = await seatedRoom();
		const [phone] = phones;
		const id = await memberId(phone.key);
		host.send({ type: 'remove', memberId: id });
		await phone.until(() => phone.closed, 'being removed');
		const again = await RoomPhone.connect(code, 'player', phone.key);
		await again.until(() => again.closed, 'being turned away');
		expect(view(again)).toBeUndefined();
		host.send({ type: 'let-back-in', memberId: id });
		await host.until(() => !hostView(host).removed?.length, 'being let back in');
		const back = await RoomPhone.connect(code, 'player', phone.key);
		await back.until(() => view(back), 'joining again');
	});
});

// Every device in a room shows the Storyteller's nomination clock (Trevor, 2026-12-22).
describe("the board's nomination clock", () => {
	const path = async (code: string, text: string) =>
		`http://localhost${roomClockPath(code, await sha256Hex(new TextEncoder().encode(text)))}`;

	it('goes up with the Storyteller key alone, and only when it reads as a clock', async () => {
		const { code, host } = await openRoom();
		const text = JSON.stringify(moon);
		const put = async (key: string, file: string) =>
			(
				await roomObject(code).fetch(await path(code, file), {
					method: 'PUT',
					body: `${key}\n${file}`
				})
			).status;
		expect(await put(newKey(), text)).toBe(403);
		expect(await put(host.key, JSON.stringify({ ...moon, face: 'https://x.test/a.png' }))).toBe(
			422
		);
		expect((await roomObject(code).fetch(await path(code, text))).status).toBe(404);
		expect(await put(host.key, text)).toBe(204);
		const loaded = await roomObject(code).fetch(await path(code, text));
		expect(await loaded.json()).toEqual(moon);

		// The room keeps one: the next takes its place.
		const other = JSON.stringify({ ...moon, id: 'other' });
		expect(await put(host.key, other)).toBe(204);
		expect((await roomObject(code).fetch(await path(code, text))).status).toBe(404);
	});
});

// A background made of layers may hold pictures, so the look names it and each device loads it (M201).
describe("the board's layered background", () => {
	const path = async (code: string, text: string) =>
		`http://localhost${roomBackgroundPath(code, await sha256Hex(new TextEncoder().encode(text)))}`;

	it('goes up with the Storyteller key alone, and only when it is one the app draws', async () => {
		const { code, host } = await openRoom();
		const file = (layers: unknown) => JSON.stringify({ layers });
		const text = file([{ kind: 'colour', name: 'Dusk', params: { top: '#402040' } }]);
		const put = async (key: string, body: string) =>
			(
				await roomObject(code).fetch(await path(code, body), {
					method: 'PUT',
					body: `${key}\n${body}`
				})
			).status;
		expect(await put(newKey(), text)).toBe(403);
		expect(await put(host.key, file([]))).toBe(422);
		expect(await put(host.key, file([{ kind: 'picture', picture: 'https://x.test/a.png' }]))).toBe(
			422
		);
		expect(await put(host.key, text)).toBe(204);
		const loaded = await roomObject(code).fetch(await path(code, text));
		expect(await loaded.text()).toBe(text);
	});

	it("keeps each place's own while a place names it (M231)", async () => {
		const { code, host } = await openRoom();
		const say = (message: unknown) => host.sendRaw(JSON.stringify(message));
		const file = async (top: string) => {
			const text = JSON.stringify({ layers: [{ kind: 'colour', name: 'Sky', params: { top } }] });
			const hash = await sha256Hex(new TextEncoder().encode(text));
			return { text, hash, url: `http://localhost${placeLookPath(code, hash)}` };
		};
		const put = async ({ text, url }: Awaited<ReturnType<typeof file>>) =>
			(await roomObject(code).fetch(url, { method: 'PUT', body: `${host.key}\n${text}` })).status;
		const got = async ({ url }: { url: string }) => (await roomObject(code).fetch(url)).status;
		const [porch, cellar, attic] = await Promise.all(['#402040', '#204040', '#404020'].map(file));

		expect(await put(porch)).toBe(204);
		say({ type: 'voice-ready' });
		say({ type: 'voice-on', on: true, kind: 'audio' });
		say({ type: 'voice-open-room', name: 'Porch', look: porch.hash });
		const shown = () => host.last('voice-view') as unknown as { view?: VoiceView } | undefined;
		await host.until(() => shown()?.view?.rooms.length, 'the Porch');
		expect(await put(cellar)).toBe(204);
		// The Cellar's was never named, so the next one takes its place; the Porch's stays.
		expect(await put(attic)).toBe(204);
		expect(await Promise.all([porch, cellar, attic].map(got))).toEqual([200, 404, 200]);
	});
});

describe('keeping and ending a room', () => {
	it('leaves a phone that is gone out of the game after the Room (Trevor, 2026-12-23)', async () => {
		const { host, phones } = await seatedRoom();
		const [here, gone] = phones;
		const goneId = await memberId(gone.key);
		gone.close();
		await host.until(() => hostView(host).away?.includes(goneId), 'the phone to go');
		host.send({ type: 'lobby', place: 'online', clear: true });
		await host.until(() => hostView(host).lobby?.open, 'the Room');
		host.send({ type: 'publish', gameId: 'game-2', state: table() });
		await here.until(() => view(here)?.gameId === 'game-2', 'the next game');
		await host.until(() => !hostView(host).lobby?.open, 'the next game');
		expect(hostView(host).present).toEqual([await memberId(here.key)]);
		expect(hostView(host).away).toEqual([]);
	});

	it('keeps the game when its object is evicted, as on every deploy', async () => {
		const { code, phones } = await seatedRoom();
		await evictDurableObject(roomObject(code));
		const back = await RoomPhone.connect(code, 'player', phones[0].key);
		await back.until(() => view(back), 'joining again');
		expect(view(back)).toMatchObject({ gameId: GAME, me: { seatId: SEATS[0] } });
	});

	it('ends for everyone when the Storyteller closes it', async () => {
		const { code, host, phones } = await seatedRoom();
		host.send({ type: 'close' });
		await Promise.all(phones.map((p) => p.until(() => p.closed, 'the room to close')));
		expect(phones[0].last('closed')).toBeDefined();
		const late = await RoomPhone.connect(code, 'player', newKey());
		await late.until(() => late.closed, 'being refused');
		expect(late.last('refused')?.reason).toBe('no-room');
	});

	it('is kept for two weeks while a slow game is played, and a week once it is over', async () => {
		const { code, host, phones } = await seatedRoom();
		const left = () =>
			runInDurableObject(roomObject(code), async (_room, { storage }) =>
				Math.round(((await storage.getAlarm())! - Date.now()) / 86_400_000)
			);
		expect(await left()).toBe(1);
		host.send({
			type: 'publish',
			gameId: GAME,
			state: { ...table(), slow: { days: 2, nights: 1 } }
		});
		await phones[0].until(() => view(phones[0])?.public?.slow, 'the slow game');
		expect(await left()).toBe(14);
		host.send({ type: 'game-over', gameId: GAME, winner: 'good' });
		await phones[0].until(() => view(phones[0])?.ended, 'its end');
		expect(await left()).toBe(7);
	});

	it('ends a slow game’s day on time, with nobody there, and is kept', async () => {
		const { code, host, phones } = await seatedRoom();
		const slow = { days: 2, nights: 1 } as const;
		const now = { kind: 'day', number: 1 } as const;
		host.send({ type: 'publish', gameId: GAME, state: { ...table(), now, slow } });
		await host.until(() => hostView(host).stage, 'the day');
		const alarm = () =>
			runInDurableObject(roomObject(code), async (_room, { storage }) => storage.getAlarm());
		// First as nominations close, in the day's last quarter.
		expect(await alarm()).toBe(hostView(host).stage!.endsAt - 12 * 3_600_000);
		expect(view(phones[0])?.public?.timer).toMatchObject({ slow: true, mode: 'down' });

		// The Storyteller has the day end an hour from now, and the hour passes.
		const endsAt = Date.now() + 3_600_000;
		host.send({ type: 'stage-ends', endsAt });
		await host.until(() => hostView(host).stage?.endsAt === endsAt, 'the new end');
		expect(await alarm()).toBeLessThanOrEqual(endsAt);
		vi.useFakeTimers({ toFake: ['Date'], now: endsAt });
		expect(await runDurableObjectAlarm(roomObject(code))).toBe(true);
		await host.until(() => hostView(host).stage?.over, 'the day to end');
		expect(phones[0].closed).toBeFalsy();
		// Two weeks from when someone last used it, an hour ago.
		expect((await alarm())! - endsAt).toBeGreaterThan(13.9 * 86_400_000);
		expect((await alarm())! - endsAt).toBeLessThan(14 * 86_400_000);
	});

	it('is deleted after a day without anyone', async () => {
		const { code, phones } = await seatedRoom();
		expect(await runDurableObjectAlarm(roomObject(code))).toBe(true);
		await phones[0].until(() => phones[0].closed, 'the room to expire');
		expect(await roomObject(code).liveGame(code)).toBeUndefined();
	});
});

describe('what the Storyteller gives one player at night', () => {
	const grimoire = { saved: { secret: 'the whole grimoire' } };
	const give = (host: RoomPhone, id: string, more: object) =>
		host.send({
			type: 'night-info',
			id,
			seatId: SEATS[0],
			info: { kind: 'cards', cards: [{ title: 'Your number is', detail: '2' }] },
			...more
		} as Parameters<RoomPhone['send']>[0]);

	it('reaches that player’s phone alone, and the answer the Storyteller', async () => {
		const { code, host, phones } = await seatedRoom();
		const [ana, bo] = phones;
		const watcher = await RoomPhone.connect(code, 'player');
		give(host, 'n1', {});
		await ana.until(() => view(ana)?.nightInfo, 'the card');
		ana.send({ type: 'night-seen', id: 'n1' });
		await host.until(() => hostView(host).nightInfo?.[0]?.seen, 'hearing it was seen');
		give(host, 'n2', { info: { kind: 'ask', count: 2 } });
		await ana.until(() => view(ana)?.nightInfo?.kind === 'ask', 'the question');
		ana.send({ type: 'night-answer', id: 'n2', seats: [SEATS[1], SEATS[0]] });
		await host.until(() => hostView(host).nightInfo?.[0]?.answer, 'the answer');
		expect(hostView(host).nightInfo?.[0].answer).toEqual([SEATS[1], SEATS[0]]);
		for (const other of [bo, watcher]) {
			expect(heard(other)).not.toContain('nightInfo');
			expect(heard(other)).not.toContain('Your number is');
		}
	});

	it('sends a Grimoire to its player, again when they come back, until it is closed', async () => {
		const { code, host, phones } = await seatedRoom();
		const [ana, bo] = phones;
		give(host, 'g1', { info: { kind: 'grimoire' }, grimoire });
		await ana.until(() => ana.last('night-grimoire'), 'the Grimoire');
		const back = await RoomPhone.connect(code, 'player', ana.key);
		await back.until(() => back.last('night-grimoire'), 'the Grimoire again');
		back.send({ type: 'night-close', id: 'g1' });
		await host.until(() => hostView(host).nightInfo?.[0]?.closed, 'hearing it was closed');
		const later = await RoomPhone.connect(code, 'player', ana.key);
		await later.until(() => view(later), 'joining again');
		expect(heard(later)).not.toContain('the whole grimoire');
		expect(heard(bo)).not.toContain('the whole grimoire');
	});

	it('is gone once the Storyteller takes it back, or it is day', async () => {
		const { host, phones } = await seatedRoom();
		const [ana] = phones;
		give(host, 'n1', {});
		await ana.until(() => view(ana)?.nightInfo, 'the card');
		host.send({ type: 'take-night-info', id: 'n1' });
		await ana.until(() => !view(ana)?.nightInfo, 'it being taken back');
		give(host, 'n2', {});
		await ana.until(() => view(ana)?.nightInfo, 'the card');
		host.send({
			type: 'publish',
			gameId: GAME,
			state: { ...table(), now: { kind: 'day', number: 1 } } as PublicGameState
		});
		await ana.until(() => !view(ana)?.nightInfo, 'dawn');
	});
});
