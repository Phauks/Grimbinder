import { runDurableObjectAlarm, runInDurableObject } from 'cloudflare:test';
import { afterEach, describe, expect, it, vi } from 'vitest';
import {
	groupChatId,
	itemCallId,
	messageActionApi,
	MESSAGES_API,
	MESSAGES_LIVE_API,
	VOICE_JOIN_API,
	VOICE_NOW_API,
	VOICE_PLAY_API,
	voiceSocketApi,
	type LiveEvent,
	type MessagesResponse,
	type VoiceJoined
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import {
	MAX_CHANNEL_CAMERAS,
	MAX_IN_CHANNEL,
	QUIET_CAMERAS_MS,
	QUIET_END_MS,
	type ChannelFace,
	type ChannelGame,
	type ChannelsNow
} from '../../src/lib/core/sync/voice-channel.ts';
import { GROUP_GAME_TTL_MS } from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import type { ModerationView } from '../../src/lib/core/sync/room-voice-moderation.ts';
import type { SfuState } from '../room-voice-sync.ts';
import { ADMIN_ACT_API } from '../../src/lib/core/protocol/admin/act-protocol.ts';
import lastOrders from '../../src/lib/core/data/games/last-orders.game.json' with { type: 'json' };
import { draftPath } from '../../src/lib/core/drafts/draft-protocol.ts';
import { itemPath } from '../../src/lib/core/workshop/workshop.ts';
import { WORKSHOP_ANSWER_API } from '../../src/lib/core/workshop/workshop-people.ts';
import { Device, openRoom, RoomPhone, signedIn, SITE, testEnv } from '../testing/client.ts';
import { published } from '../testing/publish.ts';

/**
 * A group's voice channels, through the real routes and objects. There is no call service here:
 * one that says yes to everything stands in where a camera is switched on (`callService`), and
 * the call's own record of who sends what is written by hand.
 */
type Person = Device & { id: string; name: string };
/** What a browser sends with a socket that one of our own pages opens. */
const FROM_APP = { Upgrade: 'websocket', Origin: SITE };
let count = 0;
async function newPerson(): Promise<Person> {
	const name = `talker${++count}`;
	return Object.assign(await signedIn(`${name}@example.com`, name), { name });
}
const people = (n: number) => Promise.all(Array.from({ length: n }, newPerson));

async function post<T>(who: Device, path: string, body: object): Promise<T> {
	const answer = await who.post(path, body);
	expect(answer.status, path).toBe(200);
	return (await answer.json()) as T;
}
const act = (who: Device, action: Parameters<typeof messageActionApi>[0], body: object) =>
	post(who, messageActionApi(action), body);

/** `owner`'s group, whose other members said yes to its chat, with one voice channel. */
async function lounge(owner: Person, members: Person[]) {
	const { code } = await post<{ code: string }>(owner, '/api/friends/groups/create', {
		name: 'Cafe'
	});
	const chat = groupChatId(code);
	for (const one of members) {
		await post(one, '/api/friends/groups/join', { code });
		await post(owner, '/api/friends/groups/approve', { code, id: one.id });
		await one.get('/api/friends/groups');
	}
	for (const one of [owner, ...members]) await act(one, 'answer', { chat, join: true });
	await act(owner, 'add-channel', { chat, name: 'Lounge', voice: true });
	const { chats } = (await (await owner.get(MESSAGES_API)).json()) as MessagesResponse;
	const channel = chats[0].channels!.find((each) => each.voice)!.id;
	return { code, chat, channel };
}

const say = (phone: RoomPhone, message: object) => phone.sendRaw(JSON.stringify(message));
type State = {
	people: Record<string, ChannelFace>;
	owner?: true;
	adult?: true;
	full?: true;
	game?: ChannelGame;
};
const stateOf = (phone: RoomPhone) => phone.last('channel-state') as unknown as State | undefined;
const named = (phone: RoomPhone) =>
	Object.values(stateOf(phone)?.people ?? {})
		.map(({ username }) => username)
		.sort();
const why = (phone: RoomPhone) => phone.last('channel-closed')?.reason;
/** The id `who` talks under, as `phone` was told. */
const speaker = (phone: RoomPhone, who: Person) =>
	Object.entries(stateOf(phone)!.people).find(([, face]) => face.username === who.name)![0];
const names = (all: Person[]) => all.map((each) => each.name).sort();

async function join(who: Person, channel: string): Promise<RoomPhone> {
	const { at } = await post<VoiceJoined>(who, VOICE_JOIN_API, { chat: channel });
	const phone = RoomPhone.on(await who.get(voiceSocketApi(at), FROM_APP));
	await phone.until(() => stateOf(phone) ?? why(phone), 'the channel');
	say(phone, { type: 'voice-ready' });
	return phone;
}
const now = async (who: Person, chat: string, channel: string) =>
	(await post<ChannelsNow>(who, VOICE_NOW_API, { chat }))[channel]?.people
		.map((face) => face.username)
		.sort();
const objectOf = (channel: string) =>
	testEnv.VOICE_CHANNELS.get(testEnv.VOICE_CHANNELS.idFromName(channel));

/** Gives the channel a call service, whose every answer is the same. */
async function callService(channel: string): Promise<void> {
	vi.stubGlobal('fetch', async () =>
		Response.json({
			sessionId: 'any',
			tracks: [],
			sessionDescription: { type: 'answer', sdp: 'v=0' }
		})
	);
	await runInDurableObject(objectOf(channel), (one) => {
		const { host } = one as unknown as { host: { env: Record<string, string> } };
		Object.assign(host.env, { REALTIME_APP_ID: 'app', REALTIME_APP_SECRET: 'secret' });
	});
}
afterEach(() => void vi.unstubAllGlobals());

/** The call service has these speakers' microphones and cameras, connected. */
const sending = (channel: string, speakers: string[], cameras: string[] = []) =>
	runInDurableObject(objectOf(channel), (_channel, { storage }) =>
		storage.put<SfuState>('voice-sfu', {
			pubs: Object.fromEntries(
				speakers.map((id) => [
					id,
					{
						sessionId: id,
						connected: true,
						tracks: [
							{ name: 'mic', kind: 'audio' },
							{ name: 'cam', kind: 'video' }
						],
						...(!cameras.includes(id) && { cameraOff: true as const })
					}
				])
			),
			pulls: {},
			pending: {},
			dirty: {}
		})
	);

describe('who gets in', () => {
	it('is anyone who said yes to the group’s chat, by username', async () => {
		const [ann, ben, cat] = await people(3);
		const { chat, channel } = await lounge(ann, [ben]);
		const first = await join(ann, channel);
		const second = await join(ben, channel);
		await first.until(() => named(first).length === 2, 'the second person');
		expect(named(second)).toEqual(names([ann, ben]));
		expect(stateOf(first)).toMatchObject({ owner: true });
		expect(stateOf(second)!.owner).toBeUndefined();
		const view = await second.until(() => second.last('voice-view'), 'the call');
		expect(Object.values(view.names as object).sort()).toContain(ann.name);
		// Nothing a device is sent says whose account anyone's is.
		for (const each of [ann, ben])
			expect(JSON.stringify([...first.messages, ...second.messages])).not.toContain(each.id);
		// Someone who isn't in the group's chat learns nothing of it.
		expect((await cat.post(VOICE_JOIN_API, { chat: channel })).status).toBe(404);
		expect(await now(cat, chat, channel)).toBeUndefined();
		expect(await now(ben, chat, channel)).toEqual(names([ann, ben]));
	});

	it('never a text channel, one that is gone, or a chat turned off', async () => {
		const [ann] = await people(1);
		const { chat, channel } = await lounge(ann, []);
		expect((await ann.post(VOICE_JOIN_API, { chat })).status).toBe(404);
		expect((await ann.post(VOICE_JOIN_API, { chat: `${chat}.99` })).status).toBe(404);
		const phone = await join(ann, channel);
		await act(ann, 'switch', { chat, off: true });
		await phone.until(() => phone.closed, 'the end of the call');
		expect(why(phone)).toBe('gone');
		expect((await ann.post(VOICE_JOIN_API, { chat: channel })).status).toBe(404);
	});

	it('checks again at the socket, which names neither the group nor the channel', async () => {
		const [ann, ben] = await people(2);
		const { channel } = await lounge(ann, []);
		const { at } = await post<VoiceJoined>(ann, VOICE_JOIN_API, { chat: channel });
		expect(at).not.toContain(channel);
		const phone = RoomPhone.on(await ben.get(voiceSocketApi(at), FROM_APP));
		await phone.until(() => phone.closed, 'being turned away');
		expect(why(phone)).toBe('gone');
		expect((await new Device().get(voiceSocketApi(at), FROM_APP)).status).toBe(401);
		// Another site's page can't open one with someone's cookie.
		const elsewhere = { ...FROM_APP, Origin: 'https://elsewhere.example' };
		expect((await ann.get(voiceSocketApi(at), elsewhere)).status).toBe(403);
	});

	it('takes so many people, and each on one device', async () => {
		const [ann, ben] = await people(2);
		const { channel } = await lounge(ann, [ben]);
		const old = await join(ann, channel);
		const mine = speaker(old, ann);
		const phone = await join(ann, channel);
		await old.until(() => old.closed, 'letting go');
		expect(why(old)).toBe('moved');
		expect(speaker(phone, ann)).toBe(mine);
		await runInDurableObject(objectOf(channel), async (_channel, { storage }) => {
			const kept = (await storage.get<{ people: object[] }>('channel'))!;
			const others = Array.from({ length: MAX_IN_CHANNEL - 1 }, (_, i) => ({
				...kept.people[0],
				id: `s${i}`,
				account: `a${i}`
			}));
			await storage.put('channel', { ...kept, people: [...kept.people, ...others] });
		});
		const late = await join(ben, channel);
		expect(why(late)).toBe('full');
	});
});

describe('two people of whom one blocked the other', () => {
	it('never learn that the other is there', async () => {
		const [ann, ben, cat] = await people(3);
		const { chat, channel } = await lounge(ann, [ben, cat]);
		await post(cat, '/api/friends/requests', { username: ben.name });
		await post(ben, '/api/friends/block', { username: cat.name });
		const [a, b, c] = [
			await join(ann, channel),
			await join(ben, channel),
			await join(cat, channel)
		];
		await a.until(() => named(a).length === 3, 'everyone');
		await b.until(() => b.last('voice-view'), 'the call');
		await c.until(() => c.last('voice-view'), 'the call');
		expect(named(b)).toEqual(names([ann, ben]));
		expect(named(c)).toEqual(names([ann, cat]));
		// Not by an id either, in anything sent to either of them.
		const [idB, idC] = [speaker(a, ben), speaker(a, cat)];
		await sending(channel, [idB, idC]);
		for (const phone of [b, c]) {
			say(phone, { type: 'voice-mirror', mirrored: true });
			say(phone, { type: 'voice-slow', on: true });
			say(phone, { type: 'voice-transcribe-me', on: true });
			say(phone, { type: 'voice-react', emoji: '👍' });
		}
		await a.until(
			() => a.messages.filter((m) => m.type === 'voice-react').length === 2,
			'both reactions'
		);
		expect(JSON.stringify(b.messages)).not.toContain(idC);
		expect(JSON.stringify(c.messages)).not.toContain(idB);
		expect(await now(ben, chat, channel)).toEqual(names([ann, ben]));
		expect(await now(cat, chat, channel)).toEqual(names([ann, cat]));
	});

	it('part at once when it happens during a call', async () => {
		const [ann, ben] = await people(2);
		const { channel } = await lounge(ann, [ben]);
		const [a, b] = [await join(ann, channel), await join(ben, channel)];
		await a.until(() => named(a).length === 2, 'both');
		await post(ann, '/api/friends/requests', { username: ben.name });
		await post(ben, '/api/friends/block', { username: ann.name });
		await a.until(() => named(a).length === 1, 'being kept apart');
		expect(named(b)).toEqual([ben.name]);
		expect(a.closed ?? b.closed).toBeUndefined();
	});
});

describe('the group’s owner', () => {
	it('alone mutes people and takes them out', async () => {
		const [ann, ben, cat] = await people(3);
		const { chat, channel } = await lounge(ann, [ben, cat]);
		const [a, b, c] = [
			await join(ann, channel),
			await join(ben, channel),
			await join(cat, channel)
		];
		await a.until(() => named(a).length === 3, 'everyone');
		const of = (phone: RoomPhone) => (phone.last('voice-moderation')?.view ?? {}) as ModerationView;
		const moderate = (phone: RoomPhone, member: string, action: string) =>
			say(phone, { type: 'voice-moderate', member, action, on: true });
		moderate(b, speaker(a, cat), 'mute');
		moderate(b, speaker(a, ann), 'remove');
		moderate(a, speaker(a, ben), 'mute');
		await b.until(() => of(b).muted, 'being muted');
		expect(of(c)).toEqual({});
		await a.until(() => of(a).all?.muted.length, 'who is muted');
		expect(of(a).all).toEqual({ muted: [speaker(a, ben)], cameraOff: [], removed: [] });
		moderate(a, speaker(a, ben), 'remove');
		await b.until(() => of(b).removed, 'being taken out');
		expect(await now(cat, chat, channel)).toEqual(names([ann, cat]));
		await c.until(() => named(c).length === 2, 'their going');
		expect(named(a)).toEqual(names([ann, ben, cat]));
		// Coming back changes nothing.
		b.close();
		await a.until(() => named(a).length === 2, 'their leaving');
		const again = await join(ben, channel);
		await again.until(() => of(again).removed, 'still being out');
	});

	it('ends the call of someone who leaves the group, and of everyone with the channel', async () => {
		const [ann, ben, cat] = await people(3);
		const { code, channel } = await lounge(ann, [ben, cat]);
		const [a, b, c] = [
			await join(ann, channel),
			await join(ben, channel),
			await join(cat, channel)
		];
		await post(ann, '/api/friends/groups/remove', { code, id: ben.id });
		await b.until(() => b.closed, 'the removed person’s end');
		await post(cat, '/api/friends/groups/leave', { code });
		await c.until(() => c.closed, 'the end for who left');
		expect([why(b), why(c), a.closed]).toEqual(['gone', 'gone', undefined]);
		await act(ann, 'delete-channel', { chat: channel });
		await a.until(() => a.closed, 'the channel’s end');
	});
});

describe('a camera', () => {
	it('needs its person to be 18, as their account says', async () => {
		const [ann, ben] = await people(2);
		const { channel } = await lounge(ann, [ben]);
		const phone = await join(ann, channel);
		await join(ben, channel);
		await callService(channel);
		const mine = speaker(phone, ann);
		const cant = () => phone.last('voice-view')?.cantSend;
		await phone.until(cant, 'the call');
		expect(cant()).toEqual(['video']);
		await sending(channel, [mine]);
		const cameraOff = () =>
			runInDurableObject(
				objectOf(channel),
				async (_channel, { storage }) =>
					(await storage.get<SfuState>('voice-sfu'))!.pubs[mine].cameraOff
			);
		// What the device says of its own age counts for nothing.
		say(phone, { type: 'voice-camera', on: true });
		say(phone, { type: 'channel-adult' });
		say(phone, { type: 'voice-mirror', mirrored: true });
		await phone.until(() => (phone.last('voice-mirrors')?.speakers as string[]).length, 'a turn');
		expect(await cameraOff()).toBe(true);
		await ann.put('/api/account/adult', { adult: true });
		say(phone, { type: 'channel-adult' });
		await phone.until(() => stateOf(phone)?.adult && !cant(), 'being let');
		say(phone, { type: 'voice-camera', on: true });
		await expect.poll(cameraOff).toBeUndefined();

		// Taken back during the call, it ends at once.
		await ann.put('/api/account/adult', { adult: false });
		await phone.until(() => !stateOf(phone)?.adult && cant(), 'being stopped');
	});

	it('waits while as many are on as may be, and goes off after a quiet time', async () => {
		const all = await people(3);
		const [ann, ben, cat] = all;
		for (const each of all) await each.put('/api/account/adult', { adult: true });
		const { channel } = await lounge(ann, [ben, cat]);
		const [a, b] = [await join(ann, channel), await join(ben, channel)];
		await callService(channel);
		await a.until(() => named(a).length === 2, 'both');
		const [idA, idB] = [speaker(a, ann), speaker(a, ben)];
		await runInDurableObject(objectOf(channel), async (_channel, { storage }) => {
			const kept = (await storage.get<{ people: object[] }>('channel'))!;
			const others = Array.from({ length: MAX_CHANNEL_CAMERAS - 1 }, (_, i) => ({
				...kept.people[0],
				id: `s${i}`,
				account: `a${i}`
			}));
			await storage.put('channel', { ...kept, people: [...kept.people, ...others] });
		});
		const others = Array.from({ length: MAX_CHANNEL_CAMERAS - 1 }, (_, i) => `s${i}`);
		await sending(channel, [idA, idB, ...others], others);
		say(a, { type: 'voice-camera', on: true });
		await b.until(() => stateOf(b)?.full, 'the last camera');
		expect(stateOf(a)!.full).toBeUndefined();

		const spoke = (ago: number) =>
			runInDurableObject(objectOf(channel), async (_channel, { storage }) => {
				const kept = (await storage.get<object>('channel'))!;
				await storage.put('channel', { ...kept, spokeAt: Date.now() - ago });
			});
		await spoke(QUIET_CAMERAS_MS);
		await runDurableObjectAlarm(objectOf(channel));
		await b.until(() => b.last('channel-quiet'), 'cameras going off');
		await b.until(() => !stateOf(b)?.full, 'room for a camera');
		await spoke(QUIET_END_MS);
		await runDurableObjectAlarm(objectOf(channel));
		await b.until(() => b.closed, 'the end');
		expect(why(b)).toBe('quiet');
	});
});

describe('what a channel keeps and refuses', () => {
	it('is told to the group’s open apps, and gone a minute after the last person', async () => {
		const [ann, ben] = await people(2);
		const { chat, channel } = await lounge(ann, [ben]);
		await act(ben, 'open', { chat });
		const line = RoomPhone.on(await ben.get(MESSAGES_LIVE_API, FROM_APP));
		const phone = await join(ann, channel);
		await line.until(() => line.last('voice'), 'word of it');
		expect(line.last('voice') as unknown as LiveEvent).toEqual({ type: 'voice', chat });
		phone.close();
		await expect.poll(() => now(ben, chat, channel)).toEqual([]);
		await runDurableObjectAlarm(objectOf(channel));
		await runInDurableObject(objectOf(channel), async (_channel, { storage }) => {
			expect([...(await storage.list()).keys()]).toEqual([]);
		});
	});

	it('takes only the call’s own messages, from anyone', async () => {
		const [ann] = await people(1);
		const { channel } = await lounge(ann, []);
		const phone = await join(ann, channel);
		await phone.until(() => phone.last('voice-recording'), 'the call');
		expect(phone.last('voice-recording')!.available).toBe(false);
		const stored = () =>
			runInDurableObject(objectOf(channel), async (_channel, { storage }) => [
				...(await storage.list()).keys()
			]);
		const before = await stored();
		for (const message of [
			{ type: 'hello', role: 'host', key: 'nobody', protocol: 1 },
			{ type: 'voice-on', on: false },
			{ type: 'voice-record', on: true },
			{ type: 'voice-record-me', voice: true, camera: true, adult: true },
			{ type: 'voice-chat', text: 'Hello' },
			{ type: 'voice-open-room', name: 'Porch' },
			{ type: 'voice-computer', key: 'x' },
			{ type: 'voice-camera-report', member: speaker(phone, ann) },
			{ type: 'stream-start' }
		])
			say(phone, message);
		phone.sendRaw('not json');
		say(phone, { type: 'voice-react', emoji: '👍' });
		await phone.until(() => phone.last('voice-react'), 'a turn');
		expect(await stored()).toEqual(before);
		expect(phone.last('voice-view')!.on).toBe(true);
		expect(phone.messages.some((m) => m.type === 'voice-chat')).toBe(false);
	});

	it('lets go of an account an admin closes, and of everyone when it is their group', async () => {
		const [ann, bob, cat] = await people(3);
		const { code, channel } = await lounge(ann, [bob, cat]);
		const [a, b, c] = [
			await join(ann, channel),
			await join(bob, channel),
			await join(cat, channel)
		];
		const admin = await signedIn('admin-1@example.com');
		const spam = { rule: 'spam', reason: 'Adverts.' };
		await post(admin, ADMIN_ACT_API, { action: 'delete-account', account: bob.id, ...spam });
		await b.until(() => why(b), 'the end');
		expect(why(b)).toBe('gone');
		await a.until(() => named(a).length === 2, 'the two left');
		expect(why(a)).toBeUndefined();

		await post(admin, ADMIN_ACT_API, { action: 'delete-group', group: code, ...spam });
		for (const phone of [a, c]) {
			await phone.until(() => why(phone), 'the end');
			expect(why(phone)).toBe('gone');
		}
	});
});

describe('the call of a Workshop item’s people', () => {
	/** `author`'s item, which `added` were asked to work on. */
	async function item(author: Person, added: Person[]) {
		const file = { ...lastOrders, characters: lastOrders.characters.slice(0, 3), scripts: [] };
		const { id } = await published(author, { kind: 'game', name: 'Mine', game: undefined, file });
		for (const { name } of added) await share(author, id, { action: 'invite', name });
		return { id, call: itemCallId(id) };
	}
	const share = (author: Person, id: string, change: object) =>
		post(author, itemPath(id, 'people'), change);
	const accept = (who: Person, id: string) =>
		post(who, WORKSHOP_ANSWER_API, { accept: true, item: id });

	it('takes only those who accepted to work on it, and its author runs it', async () => {
		const [ann, ben, cat, dot] = await people(4);
		const { id, call } = await item(ann, [ben, cat]);
		// Alone on it, and only invited.
		expect((await ann.post(VOICE_JOIN_API, { chat: call })).status).toBe(404);
		expect((await ben.post(VOICE_JOIN_API, { chat: call })).status).toBe(404);
		await accept(ben, id);
		await share(ann, id, { action: 'invite', name: dot.name, role: 'tester' });

		const [a, b] = [await join(ann, call), await join(ben, call)];
		await a.until(() => named(a).length === 2, 'the second person');
		expect(named(b)).toEqual(names([ann, ben]));
		expect(stateOf(a)!.owner).toBe(true);
		expect(stateOf(b)!.owner).toBeUndefined();
		expect(await now(ben, call, call)).toEqual(names([ann, ben]));
		for (const other of [cat, dot]) {
			expect((await other.post(VOICE_JOIN_API, { chat: call })).status).toBe(404);
			expect(await now(other, call, call)).toBeUndefined();
			// Nor with the call's own address.
			const at = testEnv.VOICE_CHANNELS.idFromName(call).toString();
			const phone = RoomPhone.on(await other.get(voiceSocketApi(at), FROM_APP));
			await phone.until(() => phone.closed, 'being turned away');
			expect(why(phone)).toBe('gone');
		}
	});

	it('is run by the author, whoever came first', async () => {
		const [ann, ben] = await people(2);
		const { id, call } = await item(ann, [ben]);
		await accept(ben, id);
		const b = await join(ben, call);
		const a = await join(ann, call);
		await a.until(() => named(a).length === 2, 'the second person');
		const mute = (member: string) => ({ type: 'voice-moderate', member, action: 'mute', on: true });
		say(b, mute(speaker(b, ann)));
		say(a, mute(speaker(a, ben)));
		const of = (phone: RoomPhone) => (phone.last('voice-moderation')?.view ?? {}) as ModerationView;
		await b.until(() => of(b).muted, 'being muted');
		expect(of(a).muted).toBeUndefined();
	});

	it('lets go at once of whoever is taken off the item, and of all when it is taken down', async () => {
		const [ann, ben, cat] = await people(3);
		const { id, call } = await item(ann, [ben, cat]);
		await accept(ben, id);
		await accept(cat, id);
		const [a, b, c] = [await join(ann, call), await join(ben, call), await join(cat, call)];
		await share(ann, id, { action: 'remove', name: ben.name });
		await b.until(() => why(b), 'the end');
		expect(why(b)).toBe('gone');
		await a.until(() => named(a).length === 2, 'the two left');
		await post(ann, itemPath(id, 'remove'), {});
		for (const phone of [a, c]) {
			await phone.until(() => why(phone), 'the end');
			expect(why(phone)).toBe('gone');
		}
	});

	it('starts no game, which only a group’s channels do', async () => {
		const [ann, ben] = await people(2);
		const { id, call } = await item(ann, [ben]);
		await accept(ben, id);
		await join(ann, call);
		const { code } = await openRoom(ann);
		expect((await ann.post(VOICE_PLAY_API, { chat: call, room: code })).status).toBe(404);
	});

	it('is told to those who have the item’s draft open', async () => {
		const [ann, ben] = await people(2);
		const { id, call } = await item(ann, [ben]);
		await accept(ben, id);
		const draft = RoomPhone.on(await ben.get(draftPath(id, crypto.randomUUID()), FROM_APP));
		await draft.until(() => draft.last('draft'), 'the draft');
		expect(draft.last('call')).toBeUndefined();
		await join(ann, call);
		await draft.until(() => draft.last('call'), 'word of the call');
		expect(JSON.stringify(draft.last('call'))).toBe('{"type":"call"}');
	});
});

describe('a game started from a channel', () => {
	const gameNow = async (who: Person, chat: string, channel: string) =>
		(await post<ChannelsNow>(who, VOICE_NOW_API, { chat }))[channel]?.game;
	const play = (who: Person, chat: string, room: string) =>
		who.post(VOICE_PLAY_API, { chat, room });
	const tick = (channel: string) => runDurableObjectAlarm(objectOf(channel));

	it('asks everyone there, and says how many play until its room is empty', async () => {
		const [ann, ben] = await people(2);
		const { chat, channel } = await lounge(ann, [ben]);
		const b = await join(ben, channel);
		const { code, host } = await openRoom(ann);
		// As whoever runs the Room before a game is: in it with a place of their own.
		const own = await RoomPhone.connect(code, 'player', undefined, ann);
		await own.until(() => own.last('player-view'), 'their own place');
		expect((await play(ann, channel, code)).status).toBe(200);
		const game = { by: ann.name, code, here: 1 };
		await b.until(() => stateOf(b)?.game, 'the question');
		expect(stateOf(b)!.game).toEqual(game);
		// Nobody was moved.
		expect(named(b)).toEqual([ben.name]);
		expect(b.closed).toBeFalsy();

		const player = await RoomPhone.connect(code, 'player', undefined, ben);
		await player.until(() => player.last('player-view'), 'joining');
		b.close();
		await tick(channel);
		expect(await gameNow(ben, chat, channel)).toEqual({ ...game, here: 2 });

		player.close();
		own.close();
		host.close();
		await expect.poll(() => testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code)).peopleHere()).toBe(0);
		await tick(channel);
		expect(await gameNow(ben, chat, channel)).toBeUndefined();
		await tick(channel);
		await runInDurableObject(objectOf(channel), async (_channel, { storage }) => {
			expect([...(await storage.list()).keys()]).toEqual([]);
		});
	});

	it('takes only a room its starter runs, from someone who may be in the channel', async () => {
		const [ann, ben, cat] = await people(3);
		const { chat, channel } = await lounge(ann, [ben]);
		await join(ann, channel);
		const { code } = await openRoom(ann);
		const { code: other } = await openRoom(cat);
		expect((await play(ben, channel, code)).status).toBe(409);
		expect((await play(cat, channel, other)).status).toBe(404);
		expect((await play(ann, channel, 'nonsense!')).status).toBe(404);
		expect(await gameNow(ben, chat, channel)).toBeUndefined();
	});

	it('is shown for 12 hours at most, though people are still in its room', async () => {
		const [ann, ben] = await people(2);
		const { chat, channel } = await lounge(ann, [ben]);
		const { code } = await openRoom(ann);
		expect((await play(ann, channel, code)).status).toBe(200);
		const started = (ago: number) =>
			runInDurableObject(objectOf(channel), async (_channel, { storage }) => {
				const kept = (await storage.get<{ game: object }>('channel'))!;
				const game = { ...kept.game, startedAt: Date.now() - ago };
				await storage.put('channel', { ...kept, game });
			});
		await started(GROUP_GAME_TTL_MS - 60_000);
		await tick(channel);
		expect(await gameNow(ben, chat, channel)).toMatchObject({ code });
		await started(GROUP_GAME_TTL_MS);
		expect(await gameNow(ben, chat, channel)).toBeUndefined();
		await tick(channel);
		await runInDurableObject(objectOf(channel), async (_channel, { storage }) => {
			expect(await storage.get('channel')).not.toHaveProperty('game.code');
		});
	});

	it('is not started by someone the owner took out', async () => {
		const [ann, ben] = await people(2);
		const { chat, channel } = await lounge(ann, [ben]);
		const a = await join(ann, channel);
		await join(ben, channel);
		await a.until(() => named(a).length === 2, 'the second person');
		say(a, { type: 'voice-moderate', member: speaker(a, ben), action: 'remove', on: true });
		await expect.poll(() => now(ann, chat, channel)).toEqual([ann.name]);
		const { code } = await openRoom(ben);
		expect((await play(ben, channel, code)).status).toBe(409);
		expect(stateOf(a)!.game).toBeUndefined();
	});

	it('is kept from whoever blocked its starter', async () => {
		const [ann, ben, cat] = await people(3);
		const { chat, channel } = await lounge(ann, [ben, cat]);
		await post(ben, '/api/friends/block', { username: ann.name });
		const b = await join(ben, channel);
		const c = await join(cat, channel);
		const { code } = await openRoom(ann);
		expect((await play(ann, channel, code)).status).toBe(200);
		await c.until(() => stateOf(c)?.game, 'the question');
		expect(stateOf(b)!.game).toBeUndefined();
		expect(await gameNow(ben, chat, channel)).toBeUndefined();
	});
});
