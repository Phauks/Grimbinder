/**
 * Town's messages are kept until the game ends, for people who weren't connected (Trevor,
 * 2026-12-24: "Yes, kept until the game ends"), and nothing else is.
 */
import { runInDurableObject } from 'cloudflare:test';
import { beforeEach, describe, expect, it } from 'vitest';
import type { SeatId } from '../src/lib/core/model/index.ts';
import type { ChatLine } from '../src/lib/core/sync/chat-lines.ts';
import type { PublicGameState } from '../src/lib/core/sync/public-projection.ts';
import type { PlayerView } from '../src/lib/core/sync/room-protocol.ts';
import { memberId, openRoom, RoomPhone, testEnv, type FromRoom } from './testing/client.ts';

const SEATS = ['s1', 's2', 's3'] as SeatId[];
const table = () =>
	({
		seats: SEATS.map((seatId, i) => ({ seatId, seatNumber: i + 1, dead: false }))
	}) as unknown as PublicGameState;
const say = (phone: RoomPhone, message: unknown) => phone.sendRaw(JSON.stringify(message));
const view = (phone: RoomPhone) => phone.last('player-view') as unknown as PlayerView | undefined;
type Said = FromRoom & { message: ChatLine };
const lineOf = (phone: RoomPhone, text: string) =>
	(phone.messages as Said[]).find((m) => m.type === 'voice-chat' && m.message.text === text)
		?.message;

let code: string;
let host: RoomPhone;
let ann: RoomPhone;
let bob: RoomPhone;

/** `phone` types `text`, and has it back from the room. */
async function types(phone: RoomPhone, text: string, more: object = {}): Promise<ChatLine> {
	say(phone, { type: 'voice-chat', text, ...more });
	return phone.until(() => lineOf(phone, text), `"${text}"`);
}

/** A device with this key (Bob's again, or a new one), and what it is given on connecting. */
async function connects(key?: string): Promise<{ phone: RoomPhone; missed: ChatLine[] }> {
	const phone = await RoomPhone.connect(code, 'player', key);
	say(phone, { type: 'voice-ready' });
	// Sent after the kept lines.
	await phone.until(() => phone.last('voice-moderation') ?? phone.last('voice-transcribing'), 'in');
	const kept = phone.last('voice-chat-kept') as unknown as { lines: ChatLine[] } | undefined;
	return { phone, missed: kept?.lines ?? [] };
}
const texts = (lines: ChatLine[]) => lines.map((line) => line.text);

/** What the room has in storage of Town's chat. */
const stored = () =>
	runInDurableObject(testEnv.ROOMS.get(testEnv.ROOMS.idFromName(code)), (_room, state) => {
		const tables = state.storage.sql
			.exec("SELECT name FROM sqlite_master WHERE name = 'kept_chat'")
			.toArray();
		const rows = tables.length ? state.storage.sql.exec('SELECT * FROM kept_chat').toArray() : [];
		return JSON.stringify(rows);
	});

beforeEach(async () => {
	({ code, host } = await openRoom());
	say(host, { type: 'voice-ready' });
	say(host, { type: 'voice-on', on: true, kind: 'chat' });
	host.send({ type: 'publish', gameId: 'one', state: table() });
	[ann, bob] = await Promise.all([1, 2].map(() => RoomPhone.connect(code, 'player')));
	for (const [i, phone] of [ann, bob].entries()) {
		await phone.until(() => view(phone), 'joining');
		phone.send({ type: 'request', name: `Player ${i + 1}` });
		await phone.until(() => view(phone)?.me.name, 'its name');
		host.send({ type: 'seat', memberId: await memberId(phone.key), seatId: SEATS[i] });
		await phone.until(() => view(phone)?.me.seatId === SEATS[i], 'a seat');
		say(phone, { type: 'voice-ready' });
		await phone.until(() => phone.last('voice-view')?.chat, 'chat');
	}
});

describe('Town’s messages while someone is away', () => {
	it('reach them when they come back, as they read now, and nobody who joins later', async () => {
		await types(ann, 'Before');
		bob.close();
		const changed = await types(ann, 'Frist');
		await types(host, 'Second');
		say(ann, { type: 'voice-chat-edit', id: changed.id, text: 'First' });
		say(host, { type: 'voice-chat-react', id: changed.id, emoji: '👍', on: true });
		await ann.until(() => ann.last('voice-chat-react'), 'the reaction');

		const { phone, missed } = await connects(bob.key);
		expect(texts(missed)).toEqual(['Before', 'First', 'Second']);
		expect(missed[1].reactions).toEqual({ '👍': ['storyteller'] });
		expect(await stored()).not.toContain('Frist');
		// They may answer what they missed.
		say(phone, { type: 'voice-chat-react', id: changed.id, emoji: '👀', on: true });
		await ann.until(() => ann.last('voice-chat-react')?.emoji === '👀', 'the answer');

		expect((await connects()).missed).toEqual([]);
	});

	it('are the only ones kept', async () => {
		await types(ann, 'For Bob', { to: await memberId(bob.key) });
		say(host, { type: 'voice-call', members: [await memberId(ann.key)] });
		await ann.until(() => ann.last('voice-view')?.view, 'the call');
		await types(host, 'In the call');
		expect(await stored()).toBe('[]');
	});

	it('go with the game, with Chat, and from whoever is removed', async () => {
		await types(ann, 'Hello');
		host.send({ type: 'remove', memberId: await memberId(bob.key) } as never);
		await expect.poll(async () => (await stored()).includes(await memberId(bob.key))).toBe(false);
		expect(await stored()).toContain('Hello');

		say(host, { type: 'voice-on', on: false, kind: 'chat' });
		await expect.poll(stored).toBe('[]');
		say(host, { type: 'voice-on', on: true, kind: 'chat' });
		await types(ann, 'Again');
		host.send({ type: 'game-over', gameId: 'one' });
		await expect.poll(stored).toBe('[]');
		await types(ann, 'Good game');
		expect(await stored()).toBe('[]');

		host.send({ type: 'publish', gameId: 'two', state: table() });
		await expect.poll(() => view(ann)?.me.seatId).toBeUndefined();
		await types(host, 'New game');
		expect(await stored()).toContain('New game');
		host.send({ type: 'publish', gameId: 'three', state: table() });
		await expect.poll(stored).toBe('[]');
	});
});
