import { expect, it, vi } from 'vitest';
import { sha256Hex } from '../src/lib/core/codes/hash.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { newVoiceState, type VoiceState } from '../src/lib/core/sync/room-voice.ts';
import { storytellerId, type StorytellersView } from '../src/lib/core/sync/room-storytellers.ts';
import type { Desk } from '../src/lib/core/sync/shared-desk.ts';
import { RoomPhone, signedIn, testEnv, type Device } from './testing/client.ts';
import { pushAddress } from './testing/push-address.ts';
import { inRoom, seatedRoom, view } from './testing/slow-room.ts';

const CODE = '12345678';
const at = (n: number) => ({ at: n, command: 'SetDead', events: [] }) as never;
const LOG = { entries: [at(1), at(2)], cursor: 2 };

const who = (host: RoomPhone) => host.last('storytellers') as unknown as StorytellersView;
const kept = (code: string) =>
	inRoom(code, async (storage) => [...(await storage.list({ prefix: 'shared-' })).keys()]);

/**
 * Riley joins the game Morgan runs, on the device of `member` when they were a player. On their own
 * `devices`, Ana's too, when they are signed in.
 */
async function two(
	member?: string,
	devices: Partial<Record<'morgan' | 'riley' | 'ana', Device>> = {}
) {
	const { code, host, phones } = await seatedRoom({}, [devices.ana], devices.morgan);
	host.send({ type: 'storyteller-name', name: 'Morgan' });
	const codeHash = await sha256Hex(CODE);
	host.send({ type: 'open-transfer', codeHash, bringGame: false, together: true });
	const claim = await RoomPhone.connect(code, 'claim', undefined, devices.riley, {
		...(member && { member: phones[0].key })
	});
	claim.send({ type: 'check-transfer', code: CODE });
	await claim.until(() => claim.last('transfer'), 'the code to be right');
	expect(claim.last('transfer')).toMatchObject({ details: { together: true } });
	claim.send({ type: 'take-room', code: CODE, name: 'Riley' });
	await host.until(
		() => (host.last('host-view') as never as { transfer?: { asking?: object } })?.transfer?.asking,
		'being asked'
	);
	host.send({ type: 'answer-transfer', allow: true });
	await claim.until(() => claim.last('transferred'), 'joining');
	const riley = await RoomPhone.connect(code, 'host', claim.key, devices.riley);
	await riley.until(() => riley.last('share-wanted'), 'being one of them');
	return { code, morgan: host, riley, phones };
}

/** The two of them with a game to run. */
async function sharing() {
	const table = await two();
	table.morgan.send({
		type: 'share-game',
		id: 'start',
		version: 1,
		gameId: 'game-1',
		log: LOG,
		desk: { layout: { gap: 1, shape: 'oval' } }
	});
	await table.riley.until(() => table.riley.last('shared-game'), 'the game');
	return table;
}

it('lets a second Storyteller join, with the first one staying', async () => {
	const { morgan, riley } = await two();
	expect(morgan.closed).toBeFalsy();
	expect(who(riley)).toMatchObject({
		list: [
			{ name: 'Morgan', here: true },
			{ name: 'Riley', here: true, you: true }
		],
		publishes: false
	});
	await morgan.until(() => who(morgan)?.list.length === 2, 'seeing Riley');
	expect(who(morgan).publishes).toBe(true);
	expect(who(morgan).list[0].you).toBe(true);
});

it('takes a player who becomes a Storyteller out of their seat', async () => {
	const { code } = await two('Ana');
	const room = await inRoom(code, (storage) => storage.get<RoomState>('room'));
	expect(room!.members.map((m) => m.name)).toEqual(['Bo', 'Dan']);
});

it('gives the game to both, and each change to both in one order', async () => {
	const { morgan, riley, phones } = await sharing();
	expect(riley.last('shared-game')).toMatchObject({
		gameId: 'game-1',
		last: 'start',
		log: LOG,
		desk: { layout: { gap: 1, shape: 'oval' } }
	});
	riley.send({ type: 'shared-change', id: 'a', after: 'start', change: { entry: at(3) } });
	// Made at the same moment, so it isn't the next one.
	morgan.send({ type: 'shared-change', id: 'b', after: 'start', change: { entry: at(4) } });
	morgan.send({ type: 'shared-change', id: 'c', after: 'a', change: { cursor: 1 } });
	riley.send({ type: 'want-shared-game' });
	for (const host of [morgan, riley]) {
		await host.until(() => host.last('shared-change')?.id === 'c', 'the undo');
		const heard = host.messages.filter((m) => m.type === 'shared-change');
		expect(heard.map((m) => m.id)).toEqual(['a', 'c']);
	}
	// After an undo, a new change takes the place of what was undone.
	riley.send({ type: 'shared-change', id: 'd', after: 'c', change: { entry: at(5) } });
	await riley.until(() => riley.last('shared-change')?.id === 'd', 'the new one');
	riley.send({ type: 'want-shared-game' });
	await riley.until(() => riley.last('shared-game')?.last === 'd', 'the whole game');
	expect(riley.last('shared-game')).toMatchObject({ log: { entries: [at(1), at(5)], cursor: 2 } });
	// No player's device hears of any of it.
	for (const phone of phones)
		expect(phone.messages.some((m) => /shared|storytellers|desk/.test(m.type))).toBe(false);
});

it('passes on what is kept beside the log, and what each has open', async () => {
	const { morgan, riley } = await sharing();
	riley.send({ type: 'desk', gameId: 'game-1', part: 'layout', change: { gap: 2 } });
	await morgan.until(() => morgan.last('desk'), 'the layout');
	expect(morgan.last('desk')).toMatchObject({ part: 'layout', change: { gap: 2 } });
	expect(morgan.last('desk')).not.toHaveProperty('mine');
	expect(riley.last('desk')).toMatchObject({ mine: true });
	riley.send({ type: 'want-shared-game' });
	await riley.until(
		() => (riley.last('shared-game')?.desk as Desk).layout.gap === 2,
		'the room’s copy'
	);
	expect(riley.last('shared-game')!.desk).toEqual({ layout: { gap: 2, shape: 'oval' } });
	riley.send({ type: 'storyteller-at', seatId: 's1' });
	await morgan.until(() => who(morgan).list[1]?.at, 'where Riley is');
	expect(who(morgan).list[1].at).toBe('s1');
});

it('forgets the game when it is over', async () => {
	const { code, morgan, phones } = await sharing();
	expect(await kept(code)).toHaveLength(4);
	morgan.send({ type: 'game-over', gameId: 'game-1' });
	await phones[0].until(() => view(phones[0])?.ended, 'the end');
	expect(await kept(code)).toEqual([]);
	// One who was away as it ended hears so as they come back, before they say anything.
	morgan.close();
	const back = await RoomPhone.connect(code, 'host', morgan.key);
	await back.until(() => back.last('desk'), 'how it ended');
	expect(back.last('desk')).toMatchObject({ part: 'ended', change: { ended: {} } });
});

it('goes on with one when the other leaves or is taken off', async () => {
	const { code, morgan, riley: before } = await sharing();
	before.send({ type: 'drop-storyteller', id: who(morgan).list[0].id });
	await morgan.until(() => morgan.closed, 'being put out');
	expect(morgan.last('handed-over')).toBeDefined();
	// The first one now, Riley's device connects again as it.
	await before.until(() => before.closed, 'connecting again');
	expect(before.closed?.code).toBe(1012);
	const riley = await RoomPhone.connect(code, 'host', before.key);
	await riley.until(() => who(riley)?.list.length === 1, 'being alone');
	expect(who(riley)).toMatchObject({ list: [{ name: 'Riley', you: true }], publishes: true });
	expect(await kept(code)).toEqual([]);
	const room = await inRoom(code, (storage) => storage.get<RoomState>('room'));
	expect(storytellerId(room!.hostKeyHash)).toBe(who(riley).list[0].id);
	// Neither can the last one go, nor the first come back.
	riley.send({ type: 'drop-storyteller', id: who(riley).list[0].id });
	const back = await RoomPhone.connect(code, 'host', morgan.key);
	await back.until(() => back.closed, 'being refused');
	expect(riley.closed).toBeFalsy();
});

it('has the other tell the players of the game while the first is away', async () => {
	const { morgan, riley, phones } = await sharing();
	morgan.close();
	await riley.until(() => who(riley).publishes, 'its turn');
	expect(who(riley).list[0]).not.toHaveProperty('here');
	// With a Storyteller here, nobody is offered the game.
	riley.send({ type: 'publish', gameId: 'game-1', state: { seats: [] } as never });
	await phones[0].until(() => !view(phones[0])?.public?.seats.length, 'the table');
});

it('shows a new Storyteller nothing players wrote before they came', async () => {
	const { code, host: first, phones } = await seatedRoom({});
	const inbox = { inbox: true };
	const key = crypto.randomUUID().replaceAll('-', '');
	const host = await RoomPhone.connect(code, 'host', first.key, undefined, inbox);
	await host.until(() => host.last('host-view'), 'the room');
	phones[0].send({ type: 'message', text: 'only for Morgan' });
	await host.until(
		() => JSON.stringify(host.last('host-view')).includes('only for'),
		'the message'
	);
	await inRoom(code, async (storage) => {
		const room = (await storage.get<RoomState>('room'))!;
		const keyHash = await sha256Hex(key);
		const since = Date.now() + 1;
		await storage.put('room', { ...room, coStorytellers: [{ keyHash, name: 'Riley', since }] });
	});
	const riley = await RoomPhone.connect(code, 'host', key, undefined, inbox);
	await riley.until(() => riley.last('host-view'), 'the room');
	await new Promise((done) => setTimeout(done, 5));
	phones[0].send({ type: 'message', text: 'for both' });
	await riley.until(() => JSON.stringify(riley.last('host-view')).includes('for both'), 'the next');
	expect(JSON.stringify(riley.messages)).not.toContain('only for Morgan');
});

it('has each speak for themselves in the call, which both run', async () => {
	const { morgan, riley } = await two();
	const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
	riley.send({ type: 'storyteller-name', name: 'Riley' });
	await morgan.until(() => who(morgan).list[1]?.name === 'Riley', 'the name');
	for (const phone of [morgan, riley]) {
		say(phone, { type: 'voice-ready' });
		await phone.until(() => phone.last('voice-view'), 'the call');
	}
	const theirs = `storyteller:${storytellerId(await sha256Hex(riley.key))}`;
	expect(morgan.last('voice-view')).toMatchObject({ you: 'storyteller' });
	expect(riley.last('voice-view')).toMatchObject({ you: theirs, names: { [theirs]: 'Riley' } });

	// Riley runs the call as Morgan does, and what Riley types is Riley's.
	for (const kind of ['audio', 'chat']) say(riley, { type: 'voice-on', on: true, kind });
	await morgan.until(() => morgan.last('voice-view')?.on === true, 'the call to be on');
	await riley.until(() => riley.last('voice-view')?.chat === true, 'chat');
	say(riley, { type: 'voice-chat', text: 'Hello' });
	await morgan.until(() => morgan.last('voice-chat'), 'the line');
	expect(morgan.last('voice-chat')).toMatchObject({ message: { from: theirs, text: 'Hello' } });
});

it('knows each one’s account apart, and whose a message in the chat they share is', async () => {
	const [morganAt, rileyAt, anaAt] = await Promise.all(
		['morgan', 'riley', 'ana'].map((name) => signedIn(`${name}-two@example.com`))
	);
	const devices = { morgan: morganAt, riley: rileyAt, ana: anaAt };
	const { code, morgan, riley, phones } = await two(undefined, devices);
	const [ana] = phones;
	const theirs = `storyteller:${storytellerId(await sha256Hex(riley.key))}`;
	const morgans = `storyteller:${storytellerId(await sha256Hex(morgan.key))}`;
	const reported = async (person: string, line?: string) =>
		(await testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code)).reported(anaAt.id, person, line))
			?.account;
	// Riley connected last, and isn't the Storyteller for it.
	expect(await reported('storyteller')).toBe(morganAt.id);
	expect(await reported(theirs)).toBe(rileyAt.id);

	const memberId = (await sha256Hex(ana.key)).slice(0, 24);
	morgan.send({ type: 'storyteller-two-way', on: true });
	const line = async (from: RoomPhone, text: string) => {
		from.send({ type: 'storyteller-message', memberId, text });
		await ana.until(() => view(ana)?.messages?.some((m) => m.text === text), text);
		const sent = view(ana)!.messages!.find((m) => m.text === text)!;
		expect(sent).not.toHaveProperty('account');
		return sent.id;
	};
	const [one, other] = [await line(morgan, 'From Morgan'), await line(riley, 'From Riley')];
	expect(await reported('storyteller', one)).toBe(morganAt.id);
	expect(await reported('storyteller', other)).toBe(rileyAt.id);
	expect(await reported('storyteller', 'no-such-line')).toBeUndefined();

	// Morgan goes: the Storyteller is Riley, and what Morgan wrote stays Morgan's.
	riley.send({ type: 'drop-storyteller', id: who(riley).list[0].id });
	await morgan.until(() => morgan.closed, 'being put out');
	await riley.until(() => riley.closed, 'connecting again');
	expect(await reported('storyteller')).toBe(rileyAt.id);
	expect(await reported('storyteller', one)).toBe(morganAt.id);
	expect(await reported(morgans)).toBe(morganAt.id);
	expect(await inRoom(code, (storage) => storage.get('storytellers'))).toEqual([rileyAt.id]);
});

it('sends one who goes no more news, and the next one theirs', async () => {
	const { code, morgan, riley } = await two();
	const theirs = `storyteller:${storytellerId(await sha256Hex(riley.key))}`;
	const kept = () => inRoom(code, (storage) => storage.get<object>('slow-push'));
	morgan.send({ type: 'push', slow: true, address: await pushAddress('morgan') });
	riley.send({ type: 'push', slow: true, address: await pushAddress('riley') });
	await vi.waitFor(async () =>
		expect(await kept()).toMatchObject({
			storyteller: { endpoint: expect.stringMatching(/morgan$/) },
			[theirs]: { endpoint: expect.stringMatching(/riley$/) }
		})
	);
	riley.send({ type: 'drop-storyteller', id: who(riley).list[0].id });
	await morgan.until(() => morgan.closed, 'being put out');
	const left = (await kept())!;
	expect(Object.keys(left)).toEqual(['storyteller']);
	expect(left).toMatchObject({ storyteller: { endpoint: expect.stringMatching(/riley$/) } });
});

it('leaves nobody who went in a place of the call', async () => {
	const { code, morgan, riley } = await two();
	const theirs = `storyteller:${storytellerId(await sha256Hex(riley.key))}`;
	const places = () =>
		inRoom(code, async (storage) => (await storage.get<VoiceState>('voice'))?.at);
	await inRoom(code, (storage) =>
		storage.put('voice', {
			...newVoiceState(),
			rooms: [{ id: 'lib', name: 'Library' }],
			at: { storyteller: 'lib', [theirs]: 'lib', ana: 'lib' }
		} satisfies VoiceState)
	);
	// Morgan goes, and Riley is the first now: neither's place is theirs.
	riley.send({ type: 'drop-storyteller', id: who(riley).list[0].id });
	await morgan.until(() => morgan.closed, 'being put out');
	await vi.waitFor(async () => expect(await places()).toEqual({ ana: 'lib' }));
});
