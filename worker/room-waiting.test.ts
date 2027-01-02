import { runInDurableObject } from 'cloudflare:test';
import { describe, expect, it } from 'vitest';
import type { PublicGameState } from '../src/lib/core/sync/public-projection.ts';
import type { SeatId } from '../src/lib/core/model/index.ts';
import type { WaitingHostView, WaitingView } from '../src/lib/core/sync/room-waiting.ts';
import type { PlayerView } from '../src/lib/core/sync/room-protocol.ts';
import type { PublicGame } from '../src/lib/core/sync/public-games.ts';
import type { RoomPreview } from '../src/lib/core/sync/room.ts';
import {
	Device,
	memberId,
	openRoom,
	RoomPhone,
	signedIn,
	testEnv,
	type FromRoom
} from './testing/client.ts';

const waiting = (host: RoomPhone) => host.last('waiting') as unknown as WaitingHostView;
const view = (phone: RoomPhone) => phone.last('waiting-view') as unknown as WaitingView | undefined;
const inRoom = (phone: RoomPhone) => phone.last('player-view') as unknown as PlayerView | undefined;
const heard = (phone: RoomPhone) => JSON.stringify(phone.messages);
const table = {
	seats: [{ seatId: 's1' as SeatId, seatNumber: 1, dead: false }],
	storytellerName: 'Sam'
} as unknown as PublicGameState;

/** A room whose waiting room is on, with a phone in it already and a game on its table. */
async function guarded() {
	const { code, host } = await openRoom();
	const ann = await RoomPhone.connect(code, 'player');
	ann.send({ type: 'request', name: 'Ann' });
	await ann.until(() => inRoom(ann)?.me.name, 'its name');
	host.send({ type: 'publish', gameId: 'secret-game', state: table });
	host.send({ type: 'waiting-room', on: true });
	await host.until(() => waiting(host).on, 'the waiting room');
	return { code, host, ann };
}

/** A phone that asks to come in as `name`. */
async function asks(code: string, name: string, host: RoomPhone, key?: string) {
	const phone = await RoomPhone.connect(code, 'player', key);
	phone.send({ type: 'request', name });
	await host.until(() => waiting(host).people.some((p) => p.name === name), `${name} waiting`);
	return phone;
}

/** The chat lines a device got, in the waiting room's call or, for the host, its wrapped one. */
const lines = (phone: RoomPhone) =>
	phone.messages.flatMap((m) => {
		const said = m.type === 'waiting-voice' ? (m.message as FromRoom) : m;
		return said.type === 'voice-chat' ? [(said.message as { text: string }).text] : [];
	});

describe('someone new while the waiting room is on', () => {
	it('waits, sees nothing of the room, and comes in when let in', async () => {
		const { code, host, ann } = await guarded();
		const bob = await asks(code, 'Bob', host);
		await bob.until(() => view(bob)?.people.length, 'the waiting room');
		expect(view(bob)).toMatchObject({ here: 1, storyteller: { name: 'Sam' } });
		// A change on the board reaches the room, never the door.
		host.send({ type: 'publish', gameId: 'secret-game', state: { ...table, now: undefined } });
		host.send({ type: 'waiting-let-in', memberId: await memberId('0'.repeat(32)) });
		expect(heard(bob)).not.toMatch(/player-view|secret-game|Ann|"seats"|hostKeyHash/);
		expect(heard(ann)).not.toContain('Bob');

		host.send({ type: 'waiting-let-in', memberId: await memberId(bob.key) });
		await bob.until(() => inRoom(bob), 'being let in');
		expect(inRoom(bob)).toMatchObject({ gameId: 'secret-game', me: { name: 'Bob' } });
		await host.until(() => waiting(host).people.length === 0, 'nobody waiting');
		// Known now: coming back doesn't wait.
		const back = await RoomPhone.connect(code, 'player', bob.key);
		await back.until(() => inRoom(back), 'joining again');
	});

	it('never waits when already in the room, or on the device that runs it', async () => {
		const { code, host, ann } = await guarded();
		const again = await RoomPhone.connect(code, 'player', ann.key);
		await again.until(() => inRoom(again), 'joining again');
		const own = await RoomPhone.connect(code, 'player', undefined, new Device(), {
			host: host.key
		});
		await own.until(() => inRoom(own), 'the Storyteller’s own place');
		const liar = await RoomPhone.connect(code, 'player', undefined, new Device(), {
			host: ann.key
		});
		await liar.until(() => view(liar), 'the waiting room');
		expect(inRoom(liar)).toBeUndefined();
	});

	// The Room puts away a game nobody else is in, so it must know who is before anything else
	// says the room is there (features/lobby/room-before.svelte.ts).
	it('is told to the Storyteller’s device after who is in the room', async () => {
		const { code, host } = await guarded();
		const again = await RoomPhone.connect(code, 'host', host.key);
		await again.until(() => waiting(again), 'the waiting room');
		expect(again.messages[0].type).toBe('host-view');
	});

	it('is turned away and may ask again, or blocked and may not', async () => {
		const { code, host } = await guarded();
		const bob = await asks(code, 'Bob', host);
		const id = await memberId(bob.key);
		host.send({ type: 'waiting-turn-away', memberId: id });
		await bob.until(() => bob.closed, 'being turned away');
		expect(bob.last('refused')?.reason).toBe('turned-away');
		const again = await asks(code, 'Bob', host, bob.key);
		host.send({ type: 'waiting-block', memberId: id });
		await again.until(() => again.closed, 'being blocked');
		const blocked = await RoomPhone.connect(code, 'player', bob.key);
		await blocked.until(() => blocked.closed, 'being refused');
		expect(blocked.last('refused')?.reason).toBe('removed');
	});

	it('is turned away at once where they could only watch and spectators are kept out', async () => {
		const { code, host, ann } = await guarded();
		const bob = await asks(code, 'Bob', host);
		host.send({ type: 'spectators', allow: false });
		// Ann takes the one seat, so anyone new could only watch.
		host.send({ type: 'seat', memberId: await memberId(ann.key), seatId: 's1' as SeatId });
		await ann.until(() => inRoom(ann)?.me.seatId, 'a seat');
		const cat = await RoomPhone.connect(code, 'player');
		await cat.until(() => cat.closed, 'being refused');
		expect(cat.last('refused')?.reason).toBe('spectators');
		// Bob asked before that: the Storyteller still decides.
		const back = await RoomPhone.connect(code, 'player', bob.key);
		await back.until(() => view(back), 'waiting on');
		host.send({ type: 'waiting-let-in', memberId: await memberId(bob.key) });
		await back.until(() => inRoom(back), 'being let in');
	});

	it('can do nothing in the room', async () => {
		const { code, host, ann } = await guarded();
		const bob = await asks(code, 'Bob', host);
		bob.send({ type: 'waiting-let-in' });
		bob.send({ type: 'waiting-room', on: false });
		bob.send({ type: 'message', text: 'let me in' });
		bob.send({ type: 'claim-seat', seatId: 's1' as SeatId });
		bob.send({ type: 'request', name: 'Rob' });
		await host.until(() => waiting(host).people[0]?.name === 'Rob', 'the new name');
		expect(inRoom(bob)).toBeUndefined();
		expect(waiting(host).on).toBe(true);
		expect(heard(host)).not.toMatch(/let me in|claim-seat/);
		expect(heard(ann)).not.toContain('Rob');
	});

	it('comes in with everyone when it is turned off', async () => {
		const { code, host } = await guarded();
		const bob = await asks(code, 'Bob', host);
		const cat = await asks(code, 'Cat', host);
		host.send({ type: 'waiting-room', on: false });
		await Promise.all([bob, cat].map((p) => p.until(() => inRoom(p), 'coming in')));
	});

	it('is an app old enough to have no waiting room: it updates first', async () => {
		const { code } = await guarded();
		const old = await RoomPhone.connect(code, 'player', undefined, new Device(), { protocol: 2 });
		await old.until(() => old.closed, 'being refused');
		expect(old.last('refused')?.reason).toBe('too-old');
	});

	it('is a Public Town display, unless the Storyteller’s own device opens it', async () => {
		const { code, host } = await guarded();
		const stranger = await RoomPhone.connect(code, 'town');
		await stranger.until(() => stranger.closed, 'being refused');
		expect(stranger.last('refused')?.reason).toBe('waiting-room');
		expect(stranger.last('town-view')).toBeUndefined();
		const own = await RoomPhone.connect(code, 'town', undefined, new Device(), {
			host: host.key
		});
		await own.until(() => own.last('town-view'), 'the table');
	});
});

describe('a game in Public games', () => {
	it('has a waiting room until the Storyteller turns it off', async () => {
		const storyteller = await signedIn('waiting-host@example.com');
		expect((await storyteller.put('/api/account/adult', { adult: true })).status).toBe(200);
		const { host } = await openRoom(storyteller);
		await host.until(() => waiting(host), 'the waiting room');
		expect(waiting(host).on).toBe(false);
		const listing = {
			name: 'Open table',
			description: '',
			tags: [],
			language: 'en',
			talk: 'voice'
		};
		host.send({ type: 'listing', listing: listing as never });
		await host.until(() => waiting(host).on, 'the waiting room');
		host.send({ type: 'waiting-room', on: false });
		await host.until(() => !waiting(host).on, 'it to be off');
		host.send({ type: 'listing', listing: { ...listing, name: 'Still open' } as never });
		await host.until(() => heard(host).includes('Still open'), 'the new name');
		expect(waiting(host).on).toBe(false);
	});

	it('asks those already in the room for an account of an adult, and keeps their seats', async () => {
		const storyteller = await signedIn('turned-public-host@example.com');
		expect((await storyteller.put('/api/account/adult', { adult: true })).status).toBe(200);
		const { code, host } = await openRoom(storyteller);
		const ann = await RoomPhone.connect(code, 'player');
		ann.send({ type: 'request', name: 'Ann' });
		const ben = await signedIn('turned-public-ben@example.com');
		expect((await ben.put('/api/account/adult', { adult: true })).status).toBe(200);
		const bens = await RoomPhone.connect(code, 'player', undefined, ben);
		bens.send({ type: 'request', name: 'Ben' });
		const away = await RoomPhone.connect(code, 'player');
		away.send({ type: 'request', name: 'Cat' });
		await host.until(() => ['Ann', 'Ben', 'Cat'].every((n) => heard(host).includes(n)), 'them');
		away.close();
		host.send({ type: 'publish', gameId: 'g', state: table });
		await ann.until(() => inRoom(ann)?.public, 'the table');
		host.send({ type: 'seat', memberId: await memberId(ann.key), seatId: 's1' as SeatId });
		await ann.until(() => inRoom(ann)?.me.seatId, 'a seat');

		const listing = { name: 'Open now', description: '', tags: [], language: 'en', talk: 'voice' };
		host.send({ type: 'listing', listing: listing as never });
		await ann.until(() => ann.closed, 'being asked');
		expect(ann.last('refused')?.reason).toBe('now-public');
		await bens.until(() => bens.last('now-public'), 'the news');
		expect(bens.closed).toBeFalsy();
		// Her seat is taken, without her name, until she says yes.
		const shown = async () =>
			((await (await new Device().get(`/api/public-games/${code}`)).json()) as PublicGame).seats;
		expect(await shown()).toEqual(['']);

		// Coming back the same way, or for the first time since, is asked too.
		for (const key of [ann.key, away.key]) {
			const again = await RoomPhone.connect(code, 'player', key);
			await again.until(() => again.closed, 'being asked again');
			expect(again.last('refused')?.reason).toBe('now-public');
		}
		const anns = await signedIn('turned-public-ann@example.com');
		const young = await RoomPhone.connect(code, 'player', ann.key, anns);
		await young.until(() => young.closed, 'being asked for her age');
		expect(young.last('refused')?.reason).toBe('now-public');
		expect((await anns.put('/api/account/adult', { adult: true })).status).toBe(200);
		const back = await RoomPhone.connect(code, 'player', ann.key, anns);
		// Straight in, past the waiting room, to her own seat.
		await back.until(() => inRoom(back)?.me.seatId === 's1', 'her seat');
		expect(await shown()).toEqual(['Ann']);
	});

	// Trevor, 2026-12-24: "consent before joining" a game tagged Recorded or streamed.
	it('lets in someone new to a recorded game only once they agreed to it', async () => {
		const storyteller = await signedIn('recorded-host@example.com');
		expect((await storyteller.put('/api/account/adult', { adult: true })).status).toBe(200);
		const { code, host } = await openRoom(storyteller);
		const listing = { name: 'On air', description: '', tags: ['recorded'], language: 'en' };
		host.send({ type: 'listing', listing: { ...listing, talk: 'voice' } as never });
		await host.until(() => waiting(host)?.on, 'the listing');
		const guest = await signedIn('recorded-guest@example.com');
		expect((await guest.put('/api/account/adult', { adult: true })).status).toBe(200);
		// The join screen learns what to agree to before it says hello.
		const preview = (await (await guest.get(`/api/room/${code}`)).json()) as RoomPreview;
		expect(preview.joinRules).toEqual({ name: 'On air', recorded: true });

		const asked = await RoomPhone.connect(code, 'player', undefined, guest);
		await asked.until(() => asked.closed, 'being refused');
		expect(asked.last('refused')?.reason).toBe('recorded');
		const agreed = await RoomPhone.connect(code, 'player', undefined, guest, { recorded: true });
		await agreed.until(() => view(agreed), 'the waiting room');
	});
});

describe('the waiting room’s chat', () => {
	const ready = async (phone: RoomPhone) => {
		phone.send({ type: 'voice-ready' } as never);
		await phone.until(
			() => (phone.last('voice-view') as { chat?: true } | undefined)?.chat,
			'the chat'
		);
	};
	const hostSays = (host: RoomPhone, message: object) =>
		host.send({ type: 'waiting-voice', message });

	it('is between those waiting and the Storyteller, and never the room', async () => {
		const { code, host, ann } = await guarded();
		host.send({ type: 'voice-on', on: true } as never);
		ann.send({ type: 'voice-ready' } as never);
		await ann.until(() => ann.last('voice-view')?.on, 'the room’s call');
		const bob = await asks(code, 'Bob', host);
		const cat = await asks(code, 'Cat', host);
		await Promise.all([ready(bob), ready(cat)]);
		hostSays(host, { type: 'voice-ready' });
		await host.until(() => host.last('waiting-voice'), 'the waiting room’s call');

		bob.send({ type: 'voice-chat-typing' } as never);
		await cat.until(() => cat.last('voice-chat-typing'), 'that Bob types');
		bob.send({ type: 'voice-chat', text: 'Is this the game?' } as never);
		await host.until(() => lines(host).includes('Is this the game?'), 'Bob’s line');
		await cat.until(() => lines(cat).includes('Is this the game?'), 'Bob’s line');
		hostSays(host, { type: 'voice-chat', text: 'It is, one minute' });
		await bob.until(() => lines(bob).includes('It is, one minute'), 'the answer');
		// To one of them alone.
		hostSays(host, { type: 'voice-chat', text: 'Have we met?', to: await memberId(bob.key) });
		await bob.until(() => lines(bob).includes('Have we met?'), 'the private line');
		ann.send({ type: 'voice-chat', text: 'Who is waiting?' } as never);
		await ann.until(() => lines(ann).length || ann.last('voice-error'), 'the room’s chat');
		expect(lines(cat)).not.toContain('Have we met?');
		expect(heard(host)).toContain('"voice-chat-typing"');
		expect(heard(ann)).not.toMatch(/Is this the game|It is, one minute|Bob|Cat|voice-chat-typing/);
		for (const phone of [bob, cat]) expect(heard(phone)).not.toContain('Who is waiting');
		// Nothing said here is kept, as Town's messages are (room-town-chat.ts).
		const room = testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code));
		const stored = await runInDurableObject(room, async (_room, { storage }) =>
			JSON.stringify([...(await storage.list())])
		);
		expect(stored).not.toMatch(/Is this the game|It is, one minute/);
	});

	it('gets voice and cameras only while the Storyteller is there', async () => {
		const { code, host } = await guarded();
		const bob = await asks(code, 'Bob', host);
		await ready(bob);
		const quiet = () => (bob.last('voice-view') as { noVoice?: true }).noVoice;
		expect(quiet()).toBe(true);
		// Not theirs to turn on, nor the Storyteller's from outside.
		hostSays(host, { type: 'voice-on', on: true, kind: 'audio' });
		host.send({ type: 'waiting-enter', on: true });
		await bob.until(() => view(bob)?.inside && !quiet(), 'the Storyteller to step in');
		host.send({ type: 'waiting-enter', on: false });
		await bob.until(() => !view(bob)?.inside && quiet(), 'the Storyteller to step out');
		host.send({ type: 'waiting-enter', on: true });
		await bob.until(() => view(bob)?.inside, 'the Storyteller to step in');
		host.close();
		await bob.until(() => !view(bob)?.inside && quiet(), 'the Storyteller to be gone');
	});
});
