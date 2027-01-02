import { runInDurableObject } from 'cloudflare:test';
import { describe, expect, it, vi } from 'vitest';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import { newRecordState } from '../src/lib/core/record/record-rules.ts';
import { newKey, openRoom, RoomPhone, signedIn, testEnv, Device } from './testing/client.ts';

/** A link's secret and its hash, as the streamer's device makes them. */
async function link() {
	const secret = newKey() + newKey();
	return { secret, hash: await sha256Hex(secret) };
}

type Status = {
	on: boolean;
	game: boolean;
	live?: { by: string; name: string };
	me: { voice: boolean };
};
const status = (phone: RoomPhone) => phone.last('stream-status') as unknown as Status | undefined;
const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
const start = (hash: string, more = {}) => ({
	type: 'stream-start',
	hash,
	agreed: true,
	adult: true,
	layout: 'table',
	...more
});

/** A room with a game, its host, and Ann and Bob seated in it. */
async function game() {
	const { code, host } = await openRoom();
	const seats = ['s1', 's2'].map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false }));
	say(host, { type: 'publish', gameId: 'g1', state: { seats } });
	const people = [];
	for (const [i, name] of ['Ann', 'Bob'].entries()) {
		const phone = await RoomPhone.connect(code, 'player');
		await phone.until(() => phone.last('player-view'), 'joining');
		say(phone, { type: 'voice-ready' });
		await phone.until(() => status(phone), 'the status on joining');
		say(phone, { type: 'request', name });
		const member = await host.until(() => {
			const members = host.last('host-view')?.members as { memberId: string; name?: string }[];
			return members?.find((m) => m.name === name);
		}, 'their name');
		say(host, { type: 'seat', memberId: member.memberId, seatId: `s${i + 1}` });
		people.push(phone);
	}
	return { code, host, ann: people[0], bob: people[1] };
}

type View = { seats: { number: number; person?: { name: string } }[] };
const view = (page: RoomPhone) => page.last('stream-view') as unknown as View | undefined;

describe('a game streamed through its page', () => {
	it('is the runner’s to allow, and everyone is told who streams, late joiners too', async () => {
		const { code, host, ann, bob } = await game();
		const { hash } = await link();
		say(bob, { type: 'stream-allow', on: true });
		say(ann, start(hash));
		say(host, { type: 'stream-allow', on: true });
		await ann.until(() => status(ann)?.on, 'streaming allowed');
		expect(status(ann)?.live).toBeUndefined();
		say(ann, start(hash, { agreed: false }));
		say(ann, start(hash));
		await bob.until(() => status(bob)?.live?.name === 'Ann', 'who streams');
		expect(JSON.stringify(bob.messages)).not.toContain(hash);
		const late = await RoomPhone.connect(code, 'player');
		await late.until(() => late.last('player-view'), 'joining');
		say(late, { type: 'voice-ready' });
		await late.until(() => status(late)?.live?.name === 'Ann', 'a late joiner being told');
	});

	it('shows seat numbers until each person says yes, and stops with a new link', async () => {
		const { code, host, ann, bob } = await game();
		const first = await link();
		say(host, { type: 'stream-allow', on: true });
		await ann.until(() => status(ann)?.on, 'streaming allowed');
		say(ann, start(first.hash));
		await ann.until(() => status(ann)?.live, 'the stream');

		const page = await RoomPhone.connect(code, 'stream', first.secret);
		await page.until(() => view(page)?.seats.length === 2, 'the page');
		expect(view(page)?.seats.map((s) => s.person)).toEqual([undefined, undefined]);
		say(bob, { type: 'stream-me', voice: true, camera: false, adult: true });
		await page.until(() => view(page)?.seats[1].person?.name === 'Bob', 'Bob’s yes');
		// Only the page's own messages: never a player's view, the script or the members.
		expect(new Set(page.messages.map((m) => m.type))).toEqual(new Set(['stream-view']));
		expect(JSON.stringify(page.messages)).not.toContain('Ann');
		say(bob, { type: 'stream-me', voice: false, camera: false, adult: true });
		await page.until(() => !view(page)?.seats[1].person, 'Bob taking it back');

		const second = await link();
		say(ann, start(second.hash));
		await page.until(() => page.closed, 'the old page closing');
		const old = await RoomPhone.connect(code, 'stream', first.secret);
		await old.until(() => old.last('stream-over') && old.closed, 'the old link refused');
		const next = await RoomPhone.connect(code, 'stream', second.secret);
		await next.until(() => view(next), 'the new link');
	});

	it('opens on two screens at most, and ends with the game', async () => {
		const { code, host, ann, bob } = await game();
		const { secret, hash } = await link();
		say(host, { type: 'stream-allow', on: true });
		await ann.until(() => status(ann)?.on, 'streaming allowed');
		say(ann, start(hash));
		await ann.until(() => status(ann)?.live, 'the stream');
		say(bob, { type: 'stream-me', voice: true, camera: true, adult: true });
		await bob.until(() => status(bob)?.me.voice, 'Bob’s yes');
		const pages = [];
		for (let i = 0; i < 2; i++) {
			const page = await RoomPhone.connect(code, 'stream', secret);
			await page.until(() => view(page), 'the page');
			pages.push(page);
		}
		const third = await RoomPhone.connect(code, 'stream', secret);
		await third.until(() => third.closed, 'a third being refused');

		say(host, { type: 'publish', gameId: 'g2', state: { seats: [] } });
		for (const page of pages) await page.until(() => page.closed, 'the page closing');
		await bob.until(() => !status(bob)?.on && !status(bob)?.me.voice, 'the next game afresh');
	});

	it('says there is no game to stream in a room before one', async () => {
		const { code, host } = await openRoom();
		say(host, { type: 'lobby', place: 'online' });
		say(host, { type: 'stream-allow', on: true });
		const ann = await RoomPhone.connect(code, 'player');
		await ann.until(() => ann.last('player-view'), 'joining');
		say(ann, { type: 'voice-ready' });
		await ann.until(() => status(ann)?.on, 'streaming allowed');
		expect(status(ann)?.game).toBe(false);
		say(host, { type: 'publish', gameId: 'g1', state: { seats: [] } });
		say(host, { type: 'stream-allow', on: true });
		await ann.until(() => status(ann)?.on && status(ann)?.game, 'a game to stream');
	});

	it('shows an open table as nobody at it sees it: no hand, no card that is down, no log', async () => {
		const { code, host } = await openRoom();
		say(host, { type: 'lobby', place: 'online' });
		say(host, { type: 'lobby-table', table: 'table-one' });
		const people = [];
		for (const name of ['Ann', 'Bob']) {
			const phone = await RoomPhone.connect(code, 'player');
			await phone.until(() => phone.last('player-view'), 'joining');
			say(phone, { type: 'voice-ready' });
			say(phone, { type: 'request', name });
			people.push(phone);
		}
		const [ann, bob] = people;
		say(host, { type: 'stream-allow', on: true });
		await ann.until(() => status(ann)?.on && status(ann)?.game, 'a table to stream');
		const { secret, hash } = await link();
		say(ann, start(hash));
		await ann.until(() => status(ann)?.live, 'the stream');
		type Change = { set: { id: string }[]; gone: string[]; hands?: Record<string, number> };
		const done = (phone: RoomPhone) =>
			phone.messages.filter((m) => m.type === 'table-change') as unknown as Change[];
		const add = (words: string, x: number) =>
			say(ann, {
				type: 'table-act',
				act: { do: 'add', shape: 'card', words, colour: '#c0392b', count: 1, x, y: 50 }
			});
		add('Queen', 30);
		const queen = (await ann.until(() => done(ann)[0], 'the first card')).set[0].id;
		say(ann, { type: 'table-act', act: { do: 'turn-over', id: queen } });
		await ann.until(() => done(ann)[1], 'it turned over');

		const page = await RoomPhone.connect(code, 'stream', secret);
		const whole = await page.until(() => page.last('stream-table'), 'the table');
		expect(whole).toMatchObject({ pieces: [{ id: queen, down: true, face: {} }], hands: {} });
		await page.until(() => view(page)?.seats.length === 2, 'the people');

		const moves = () =>
			page.messages.filter((m) => m.type === 'stream-table-change') as unknown as Change[];
		say(bob, { type: 'table-act', act: { do: 'take', id: queen, to: 'hand' } });
		const taken = await page.until(() => moves()[0], 'Bob taking it');
		expect(taken.gone).toEqual([queen]);
		const seats = (view(page) as unknown as { seats: { seatId: string }[] }).seats;
		expect(taken.hands).toEqual({ [seats[1].seatId]: 1 });
		add('Seven', 60);
		await page.until(() => moves()[1], 'a card that is up');
		expect(JSON.stringify(page.messages)).toContain('Seven');
		expect(JSON.stringify(page.messages)).not.toMatch(/Queen|Ann|Bob|"log"|"by"/);

		say(host, { type: 'lobby-table', table: null });
		await page.until(() => page.closed, 'the table being put away');
	});

	it('shows chat’s guesses on the page alone, and the game to the streamer alone', async () => {
		const { code, host, ann, bob } = await game();
		const { secret, hash } = await link();
		say(host, { type: 'stream-allow', on: true });
		await ann.until(() => status(ann)?.on, 'streaming allowed');
		say(ann, start(hash));
		await ann.until(() => status(ann)?.live, 'the stream');
		say(bob, { type: 'stream-me', voice: true, camera: false, adult: true });
		const page = await RoomPhone.connect(code, 'stream', secret);
		await page.until(() => view(page)?.seats[1].person?.name === 'Bob', 'Bob’s yes');

		const guesses = (when: string, seats: Record<string, number>) => ({
			type: 'stream-chat',
			chat: { when, title: 'Who is evil?', voters: 4, seats }
		});
		type Chat = { voters: number; shares: Record<string, number> };
		const chat = () => (page.last('stream-view') as unknown as { chat?: Chat }).chat;
		say(bob, guesses('live', { s1: 4 }));
		say(ann, guesses('live', { s1: 1, s2: 3, gone: 1 }));
		await page.until(() => chat(), 'the guesses');
		expect(chat()).toMatchObject({ voters: 4, shares: { s1: 25, s2: 75 } });
		expect((ann.last('stream-game') as unknown as { seats: unknown }).seats).toEqual([
			{ seatId: 's1', number: 1, dead: false },
			{ seatId: 's2', number: 2, dead: false, name: 'Bob' }
		]);
		say(ann, guesses('end', { s2: 4 }));
		await page.until(() => chat() && !Object.keys(chat()!.shares).length, 'the shares hidden');
		say(ann, { type: 'stream-chat', chat: null });
		await page.until(() => !chat(), 'the guesses off');
		for (const phone of [host, bob]) {
			expect(phone.last('stream-game')).toBeUndefined();
			expect(JSON.stringify(phone.messages)).not.toContain('Who is evil?');
		}
	});

	it('takes back a yes, and a stream, when the device signs in as someone', async () => {
		const { code, host, ann, bob } = await game();
		const { secret, hash } = await link();
		say(host, { type: 'stream-allow', on: true });
		await ann.until(() => status(ann)?.on, 'streaming allowed');
		say(ann, start(hash));
		await ann.until(() => status(ann)?.live, 'the stream');
		say(bob, { type: 'stream-me', voice: true, camera: false, adult: true });
		const page = await RoomPhone.connect(code, 'stream', secret);
		await page.until(() => view(page)?.seats[1].person?.name === 'Bob', 'Bob’s yes');

		/** The same device joins again, signed in or not. */
		const again = async (phone: RoomPhone, email?: string) => {
			phone.close();
			const next = await RoomPhone.connect(
				code,
				'player',
				phone.key,
				email ? await signedIn(email) : undefined
			);
			await next.until(() => next.last('player-view'), 'joining again');
			say(next, { type: 'voice-ready' });
			await next.until(() => status(next), 'the status');
			return next;
		};
		// A connection lost and made again as the same person keeps their yes.
		const same = await again(bob);
		expect(status(same)?.me.voice).toBe(true);
		const other = await again(same, 'stream-bob@example.com');
		expect(status(other)?.me.voice).toBe(false);
		await page.until(() => !view(page)?.seats[1].person, 'the page dropping them');

		await again(ann, 'stream-ann@example.com');
		await page.until(() => page.closed, 'the stream ending');
		expect(status(other)?.live).toBeUndefined();
	});

	it.each(['deleted', 'suspended'])('ends the stream of an account that is %s', async (how) => {
		const { code, host, bob } = await game();
		const { secret, hash } = await link();
		say(host, { type: 'stream-allow', on: true });
		const account = await signedIn(`stream-${how}@example.com`);
		await account.put('/api/account/adult', { adult: true });
		const gone = await RoomPhone.connect(code, 'player', newKey(), account);
		await gone.until(() => gone.last('player-view'), 'joining');
		say(gone, { type: 'voice-ready' });
		await gone.until(() => status(gone)?.on, 'streaming allowed');
		say(gone, start(hash));
		await gone.until(() => status(gone)?.live, 'the stream');
		const page = await RoomPhone.connect(code, 'stream', secret);
		await page.until(() => view(page), 'the page');

		// As account/delete.ts and admin-act.ts ask each room the account is in.
		const object = testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code));
		if (how === 'deleted') await object.recordTakenDown({ account: account.id });
		else await object.byAdmin({ suspended: account.id });
		await page.until(() => page.closed, 'the stream ending');
		await bob.until(() => status(bob) && !status(bob)?.live, 'everyone hearing it');
	});

	it('stops the recording of a deleted account though the stream fails', async () => {
		const { code } = await game();
		const object = testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code));
		await runInDurableObject(object, async (room, { storage }) => {
			// Only a test build records, so this room is made one.
			const { parts } = room as unknown as { parts: { env: object } };
			const RECORDINGS = { put: () => Promise.resolve() };
			parts.env = { ...parts.env, ENVIRONMENT: 'preview', ROOM_TRANSCRIBERS: {}, RECORDINGS };
			const recording = { id: 'f'.repeat(64), startedAt: 1, owner: 'gone' };
			await storage.put('voice-record', { ...newRecordState(), on: true, recording });
			const get = storage.get.bind(storage) as (key: string) => Promise<unknown>;
			const failing = vi
				.spyOn(storage, 'get')
				.mockImplementation(((key: string) =>
					key === 'voice-stream-accounts'
						? Promise.reject(new Error('the stream failed'))
						: get(key)) as never);
			await expect(room.recordTakenDown({ account: 'gone' })).rejects.toThrow('the stream failed');
			failing.mockRestore();
			const after = await storage.get<{ recording?: unknown }>('voice-record');
			expect(after?.recording).toBeUndefined();
		});
	});

	it('names the streamer on the join screen, before anyone joins', async () => {
		const { code, host, ann } = await game();
		const preview = async () =>
			(await (await new Device().get(`/api/room/${code}`)).json()) as { streamedBy?: string };
		expect('streamedBy' in (await preview())).toBe(false);
		say(host, { type: 'stream-allow', on: true });
		await ann.until(() => status(ann)?.on, 'streaming allowed');
		say(ann, start((await link()).hash));
		await ann.until(() => status(ann)?.live, 'the stream');
		expect((await preview()).streamedBy).toBe('Ann');
	});
});
