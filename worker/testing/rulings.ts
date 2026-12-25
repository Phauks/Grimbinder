/** What the tests of asking for a ruling share (plan M159): people, groups, rooms and requests. */
import { expect } from 'vitest';
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';
import {
	groupChatId,
	messageActionApi
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import {
	rulingActionApi,
	RULINGS_API,
	type RulingAction,
	type RulingAudience,
	type RulingsResponse
} from '../../src/lib/core/protocol/rulings/rulings-protocol.ts';
import { Device, memberId, newKey, RoomPhone, signedIn } from './client.ts';

/** Someone signed in, with a username. */
export type Person = Device & { id: string; name: string };

let people = 0;
export async function newPerson(): Promise<Person> {
	const name = `ruler${++people}`;
	return Object.assign(await signedIn(`${name}@example.com`, name), { name });
}

export async function befriend(a: Person, b: Person): Promise<void> {
	expect((await a.post('/api/friends/requests', { username: b.name })).status).toBe(200);
	expect((await b.post('/api/friends/accept', { id: a.id })).status).toBe(200);
}

export const act = (who: Device, action: RulingAction, body: object) =>
	who.post(rulingActionApi(action), body);
export async function done<T = RulingsResponse>(who: Device, action: RulingAction, body: object) {
	const answer = await act(who, action, body);
	expect(answer.status, action).toBe(200);
	return (await answer.json()) as T;
}
export const list = async (who: Device) =>
	(await (await who.get(RULINGS_API)).json()) as RulingsResponse;
export const know = (who: Device, ...games: string[]) => done(who, 'games', { games });
/** Says yes to questions, and to know the game `QUESTION` is about. */
export async function agree(who: Device, from = 'friends', on = true): Promise<RulingsResponse> {
	if (on) await know(who, QUESTION.gameId);
	return done(who, 'agree', { from, on });
}
export const audience = (who: Device, room?: string, gameId: string | null = QUESTION.gameId) =>
	done<RulingAudience>(who, 'people', { room, gameId });
export const names = (found: { username: string | null }[]) =>
	found.map(({ username }) => username);

export const QUESTION = {
	text: 'The Fortune Teller is poisoned. Yes or no?',
	picks: ['Yes', 'No'],
	game: 'Trouble Brewing',
	gameId: 'botc',
	players: 8,
	phase: { kind: 'night', number: 2 }
};
export const ask = (who: Device, to: Person[], more: object = {}) =>
	done(who, 'ask', { question: QUESTION, to: to.map(({ id }) => id), ...more });

/** The first one's friends, every one of whom takes questions from friends. */
export async function table(count: number): Promise<Person[]> {
	const all = await Promise.all(Array.from({ length: count }, newPerson));
	for (const other of all.slice(1)) {
		await befriend(all[0], other);
		await agree(other);
	}
	return all;
}

/** A group whose members are all in its chat. */
export async function group(
	owner: Person,
	members: Person[]
): Promise<{ code: string; chat: string }> {
	const made = await owner.post('/api/friends/groups/create', { name: 'Cafe' });
	const { code } = (await made.json()) as { code: string };
	const chat = groupChatId(code);
	for (const member of members) {
		await member.post('/api/friends/groups/join', { code });
		await owner.post('/api/friends/groups/approve', { code, id: member.id });
		await member.get('/api/friends/groups');
	}
	for (const one of [owner, ...members]) {
		const joined = await one.post(messageActionApi('answer'), { chat, join: true });
		expect(joined.status).toBe(200);
	}
	return { code, chat };
}

/** A live room `host` tells the game of, with `players` in it. */
export async function liveRoom(host: Person, players: Person[]): Promise<string> {
	const key = newKey();
	const answer = await host.post('/api/rooms', { hostKeyHash: await sha256Hex(key) });
	const { code } = (await answer.json()) as { code: string };
	const phone = await RoomPhone.connect(code, 'host', key, host);
	await phone.until(() => phone.last('host-view'));
	for (const player of players) {
		const own = newKey();
		await RoomPhone.connect(code, 'player', own, player);
		const id = await memberId(own);
		await phone.until(() => JSON.stringify(phone.last('host-view')).includes(id), 'the player');
	}
	return code;
}
