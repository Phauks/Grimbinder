/**
 * A slow game's room keeps private messages for the two people in them (plan M198; Trevor,
 * 2026-12-25: "Yes, keep private chat"), as the approved paper says: nobody else has them, whoever
 * wrote one can delete it, and they go with the account, the block, the chat and the game.
 */
import { runDurableObjectAlarm } from 'cloudflare:test';
import { afterEach, expect, it, vi } from 'vitest';
import type { ChatLine } from '../src/lib/core/sync/chat-lines.ts';
import { CHAT_AFTER_MS } from '../src/lib/core/sync/slow-chat.ts';
import { setInbox, type RoomPreview, type RoomState } from '../src/lib/core/sync/room.ts';
import { newStoryteller } from './room-chat.ts';
import { Room } from './room.ts';
import { memberId, RoomPhone, signedIn, testEnv, Device, type FromRoom } from './testing/client.ts';
import { inRoom, slowRoom, TOLD, view } from './testing/slow-room.ts';

afterEach(() => vi.restoreAllMocks());

const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
type Said = FromRoom & { message: ChatLine };

/** `phone` writes `text`, to one person or to Town, and has it back from the room. */
async function writes(phone: RoomPhone, text: string, to?: string): Promise<ChatLine> {
	say(phone, { type: 'voice-chat', text, ...(to && { to }) });
	const said = () =>
		(phone.messages as Said[]).find((m) => m.type === 'voice-chat' && m.message.text === text);
	return (await phone.until(said, `"${text}"`)).message;
}

/** What someone who opens the game again is given of its chat. */
async function opens(code: string, key: string, role: 'player' | 'host' = 'player') {
	const phone = await RoomPhone.connect(code, role, key);
	say(phone, { type: 'voice-ready' });
	const kept = await phone.until(() => phone.last('voice-chat-kept'), 'the kept chat');
	return { phone, texts: (kept.lines as ChatLine[]).map((line) => line.text) };
}

/** A slow game with chat on: Ana and Bo seated, Dan watching, and their member ids. */
async function table(devices: (Device | undefined)[] = [], storyteller?: Device) {
	const { code, host, phones } = await slowRoom(undefined, devices, storyteller);
	// The Storyteller's app shows players' messages.
	await inRoom(code, async (storage) => {
		const room = (await storage.get<RoomState>('room'))!;
		await storage.put('room', setInbox(room, true));
	});
	say(host, { type: 'voice-ready' });
	say(host, { type: 'voice-on', on: true, kind: 'chat' });
	host.send({ type: 'storyteller-two-way', on: true });
	for (const phone of phones) {
		say(phone, { type: 'voice-ready' });
		await phone.until(() => phone.last('voice-view')?.on, 'chat');
	}
	const ids = await Promise.all(phones.map((phone) => memberId(phone.key)));
	return { code, host, phones, ids };
}

it('waits for the one it is to, and is on no other device', async () => {
	const { code, host, phones, ids } = await table();
	const [ana, bo, dan] = phones;
	bo.close();
	await writes(ana, 'Only for Bo', ids[1]);
	await writes(ana, 'For everyone');
	expect((await opens(code, bo.key)).texts).toEqual(['Only for Bo', 'For everyone']);
	for (const other of [
		await opens(code, dan.key),
		await opens(code, host.key, 'host'),
		{ phone: host },
		{ phone: dan }
	])
		expect(JSON.stringify(other.phone.messages)).not.toContain('Only for Bo');
	// The app's own room view has none of it either.
	const room = await inRoom(code, (storage) => storage.get<RoomState>('room'));
	expect(JSON.stringify(room)).not.toContain('Only for Bo');
});

it('lets nobody new in who wasn’t told that it is kept', async () => {
	const { code } = await slowRoom();
	const joins = (told: object) => RoomPhone.connect(code, 'player', undefined, undefined, told);
	for (const told of [{}, { slow: true }]) {
		const phone = await joins(told);
		await phone.until(() => phone.last('refused')?.reason === 'slow', 'being refused');
	}
	const phone = await joins(TOLD);
	await phone.until(() => view(phone), 'joining');
	const { joinRules } = (await (await new Device().get(`/api/room/${code}`)).json()) as RoomPreview;
	expect(joinRules).toEqual({ name: '', ...TOLD });
});

it('is deleted for both by whoever wrote it, and an edit leaves no old words', async () => {
	const { code, phones, ids } = await table();
	const [ana, bo] = phones;
	const gone = await writes(ana, 'A mistake', ids[1]);
	const kept = await writes(ana, 'Frist', ids[1]);
	say(ana, { type: 'voice-chat-edit', id: kept.id, text: 'First' });
	say(bo, { type: 'voice-chat-delete', id: gone.id });
	await bo.until(() => bo.last('voice-error'), 'being refused');
	say(ana, { type: 'voice-chat-delete', id: gone.id });
	await bo.until(() => bo.last('voice-chat-delete')?.id === gone.id, 'it to go');
	const { phone, texts } = await opens(code, bo.key);
	expect(texts).toEqual(['First']);
	expect(phone.last('voice-chat-kept')).toMatchObject({ all: true, lines: [{ edited: true }] });
	expect(JSON.stringify(phone.last('voice-chat-kept'))).not.toContain('Frist');
});

it('goes no further than its writer when the other one blocked them, who isn’t told', async () => {
	const { code, phones, ids } = await table();
	const [ana, bo] = phones;
	say(bo, { type: 'voice-chat-blocks', people: [ids[0]] });
	await vi.waitFor(async () =>
		expect(await inRoom(code, (storage) => storage.get('chat-blocks'))).toBeDefined()
	);
	await writes(ana, 'Listen', ids[1]);
	expect(ana.last('voice-error')).toBeUndefined();
	expect((await opens(code, bo.key)).texts).toEqual([]);
	expect(JSON.stringify(bo.messages)).not.toContain('Listen');
	expect((await opens(code, ana.key)).texts).toEqual(['Listen']);
});

it('goes to nobody who takes the game over, or joins, or was removed and comes back', async () => {
	const { code, host, phones, ids } = await table();
	const [ana, bo] = phones;
	await writes(ana, 'For Bo', ids[1]);
	const { id } = await writes(host, 'Welcome');
	await inRoom(code, async (_storage, ctx) => newStoryteller(ctx));
	const { phone: next, texts } = await opens(code, host.key, 'host');
	// What everyone could read, but not to change it.
	expect(texts).toEqual(['Welcome']);
	say(next, { type: 'voice-chat-delete', id });
	await next.until(() => next.last('voice-error'), 'being refused');
	host.send({ type: 'remove', memberId: ids[1] } as never);
	await bo.until(() => bo.closed, 'being removed');
	const left = () =>
		inRoom(code, async (storage) =>
			JSON.stringify(storage.sql.exec('SELECT readers FROM kept_chat').toArray())
		);
	await expect.poll(left).not.toContain(ids[1]);
	expect((await opens(code, ana.key)).texts).toEqual(['For Bo', 'Welcome']);
});

it('goes when Chat is turned off, and a week after the game', async () => {
	const { code, host, phones, ids } = await table();
	const [ana, bo] = phones;
	const count = () =>
		inRoom(code, async (storage) => storage.sql.exec('SELECT id FROM kept_chat').toArray().length);
	const room = () => inRoom(code, (storage) => storage.get<RoomState>('room'));
	await writes(ana, 'One', ids[1]);
	ana.send({ type: 'message', text: 'To the Storyteller' });
	await expect.poll(async () => (await room())?.messages?.length).toBe(1);
	say(host, { type: 'voice-on', on: false, kind: 'chat' });
	await expect.poll(count).toBe(0);
	await expect.poll(async () => (await room())?.messages).toBeUndefined();

	say(host, { type: 'voice-on', on: true, kind: 'chat' });
	await writes(bo, 'Two', ids[0]);
	host.send({ type: 'game-over', gameId: 'game-1' });
	await expect.poll(async () => (await room())?.over).toBeDefined();
	expect(await count()).toBe(1);
	await inRoom(code, async (storage) => {
		const now = (await storage.get<RoomState>('room'))!;
		await storage.put('room', { ...now, over: { at: now.over!.at - CHAT_AFTER_MS } });
	});
	await runDurableObjectAlarm(testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code)));
	expect(await count()).toBe(0);
	expect((await room())?.over?.chatGone).toBe(true);
});

/** The words of `device`'s slow games in its account's download. */
async function downloaded(device: Device): Promise<string[]> {
	const file = await (await device.get('/api/account/export')).json();
	return (file as { slowGames: { text: string }[][] }).slowGames.flat().map((m) => m.text);
}

it('comes with an account’s download, and goes with the account', async () => {
	const ana = await signedIn('slow-ana@example.com', 'slowana');
	const { code, phones, ids } = await table([ana]);
	await writes(phones[0], 'Mine, to Bo', ids[1]);
	await writes(phones[1], 'Bo’s own', ids[0]);
	phones[0].send({ type: 'message', text: 'Mine, to the Storyteller' });
	await expect.poll(() => downloaded(ana)).toEqual(['Mine, to Bo', 'Mine, to the Storyteller']);

	expect((await ana.delete('/api/account')).status).toBe(200);
	await phones[1].until(() => phones[1].last('voice-chat-delete'), 'it to go');
	expect((await opens(code, phones[1].key)).texts).toEqual(['Bo’s own']);
	const room = await inRoom(code, (storage) => storage.get<RoomState>('room'));
	expect(room?.messages ?? []).toEqual([]);
	expect(view(phones[1])).toBeDefined();
});

it('tells two accounts that told the same game apart', async () => {
	const [first, second] = [
		await signedIn('slow-first@example.com', 'slowfirst'),
		await signedIn('slow-second@example.com', 'slowsecond')
	];
	const { code, host, ids } = await table([], first);
	const tells = (phone: RoomPhone, text: string) =>
		phone.send({ type: 'storyteller-message', memberId: ids[0], text });
	const texts = async () =>
		(await inRoom(code, (storage) => storage.get<RoomState>('room')))?.messages?.map((m) => m.text);
	tells(host, 'From the first');
	await expect.poll(texts).toEqual(['From the first']);
	const next = await RoomPhone.connect(code, 'host', host.key, second);
	await next.until(() => next.last('host-view'), 'the game');
	expect(JSON.stringify(next.messages)).toContain('From the first');
	tells(next, 'From the second');
	await expect.poll(texts).toHaveLength(2);
	await expect.poll(() => downloaded(second)).toEqual(['From the second']);
	expect(await downloaded(first)).toEqual(['From the first']);

	const noted = () =>
		inRoom(code, async (storage) => {
			const keys = ['accounts', 'chat-accounts', 'storytellers'];
			return JSON.stringify([...(await storage.get(keys)).values()]);
		});
	const before = await noted();
	expect((await second.delete('/api/account')).status).toBe(200);
	expect(await texts()).toEqual(['From the first']);
	// Nor does the room know the deleted account any more, though it still knows the other one.
	const ofFirst = await inRoom(code, async (storage) =>
		(await storage.get<RoomState>('room'))!.messages!.map((m) => m.account)
	);
	const after = JSON.parse(await noted()) as object[];
	expect(before).not.toBe(JSON.stringify(after));
	expect(after).toEqual([{}, { [ofFirst[0]!]: expect.any(Number) }, ofFirst]);
});

it('keeps the account while a room can’t forget what it wrote, and asks it again', async () => {
	vi.spyOn(console, 'error').mockImplementation(() => {});
	const ana = await signedIn('slow-stuck@example.com', 'slowstuck');
	const { ids, phones } = await table([ana]);
	await writes(phones[0], 'Mine', ids[1]);
	await expect.poll(() => downloaded(ana)).toEqual(['Mine']);
	const forget = vi.spyOn(Room.prototype, 'forgetWritten').mockRejectedValue(new Error('away'));
	const refused = await ana.delete('/api/account');
	expect(refused.status).toBe(502);
	expect(forget).toHaveBeenCalledTimes(3);
	// Everything is as it was, so another try finds the room, which answers the second time.
	expect(await downloaded(ana)).toEqual(['Mine']);
	forget.mockRestore();
	vi.spyOn(Room.prototype, 'forgetWritten').mockRejectedValueOnce(new Error('away'));
	expect((await ana.delete('/api/account')).status).toBe(200);
	await phones[1].until(() => phones[1].last('voice-chat-delete'), 'it to go');
});
