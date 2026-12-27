/**
 * Starting a chat, asking people in, joining, leaving and naming it: what each does, and the line
 * in the chat that says so (Trevor, 2026-12-27). Who may do what is told in messages.ts.
 */
import { sha256Hex } from '../../src/lib/core/codes/hash.ts';
import type { ChatLine } from '../../src/lib/core/sync/chat-lines.ts';
import {
	groupChatId,
	HISTORY_FROM,
	MAX_CHAT_PEOPLE,
	MAX_CHATS,
	normaliseChatName,
	type StartedChat
} from '../../src/lib/core/protocol/messages/messages-protocol.ts';
import { userStub } from '../account/objects.ts';
import { eitherBlocks, friendBook } from '../friends/routes.ts';
import type { ChatMember } from './chat.ts';
import {
	blockedBy,
	chatRoom,
	listChats,
	NOT_FOUND,
	othersIn,
	peopleOf,
	person,
	placeOf,
	readersOf,
	type MessagesAnswer,
	type MessagesEnv,
	type Place,
	type Tell
} from './places.ts';

const FULL: MessagesAnswer = { ok: false, status: 409, error: 'This chat is full.' };
const TOO_MANY: MessagesAnswer = {
	ok: false,
	status: 409,
	error: 'You’re in too many chats. Leave one first.'
};
export const SLOW: MessagesAnswer = {
	ok: false,
	status: 429,
	error: 'Too many messages. Wait a moment.'
};

/** The one chat of two people, whoever starts it. */
async function pairChatId(a: string, b: string): Promise<string> {
	return `p-${(await sha256Hex([a, b].sort().join(' '))).slice(0, 40)}`;
}

/** The ids in a request: other accounts, each once. */
function idsIn(value: unknown, me: string): string[] {
	if (!Array.isArray(value)) return [];
	return [...new Set(value.filter((id): id is string => typeof id === 'string'))].filter(
		(id) => id !== me
	);
}

/** Whether every one of `ids` is a friend of `me` and neither blocks the other. */
async function allFriends(env: MessagesEnv, me: string, ids: string[]): Promise<boolean> {
	const book = friendBook(env, me);
	const each = await Promise.all(
		ids.map(
			async (id) =>
				(await book.relationTo(id)).friend &&
				!(await eitherBlocks(env, me, id)) &&
				// Not while their account is closed.
				(await userStub(env, id).profile()) !== undefined
		)
	);
	return each.every(Boolean);
}

/**
 * Who joined the chat `id`, for a new one with the same people: all of them but those `me` blocks,
 * friends of theirs or not. Whoever blocks `me` is asked as well, and just never sees it: leaving
 * them out would say so.
 */
async function peopleHere(
	env: MessagesEnv,
	me: string,
	id: unknown
): Promise<{ chat: string; ids: string[] } | undefined> {
	const place = typeof id === 'string' && id.length <= 80 ? await placeOf(env, me, id) : undefined;
	if (place?.kind !== 'several' || !place.joined) return undefined;
	const blocked = await blockedBy(env, me);
	const here = place.members.filter((member) => member.state === 'in' && member.id !== me);
	return {
		chat: place.id,
		ids: here.map(({ id: other }) => other).filter((id) => !blocked.has(id))
	};
}

/** A chat with one friend, or a new one with several. */
export async function start(
	env: MessagesEnv,
	me: string,
	body: Record<string, unknown>
): Promise<MessagesAnswer> {
	const ids = idsIn(body.ids, me);
	if (!ids.length || ids.length >= MAX_CHAT_PEOPLE) return NOT_FOUND;
	const from = body.from === undefined ? undefined : await peopleHere(env, me, body.from);
	if (body.from !== undefined && !from) return NOT_FOUND;
	const picked = ids.filter((id) => !from?.ids.includes(id));
	if (!picked.length || !(await allFriends(env, me, picked))) return NOT_FOUND;
	ids.push(...(from?.ids ?? []).filter((id) => !ids.includes(id)));
	if (ids.length >= MAX_CHAT_PEOPLE) return FULL;
	const now = Date.now();
	const book = friendBook(env, me);
	const pair = ids.length === 1;
	if (!pair && (await book.chats()).length >= MAX_CHATS) return TOO_MANY;
	if (from && !(await book.spendChatFromChat(now))) {
		return { ok: false, status: 429, error: 'You’ve started a lot of chats today. Try tomorrow.' };
	}
	const id = pair ? await pairChatId(me, ids[0]) : `s-${crypto.randomUUID()}`;
	const since = pair ? 0 : now;
	await chatRoom(env, id).start(
		pair ? 'pair' : 'several',
		pair ? '' : normaliseChatName(body.name),
		[
			{ id: me, state: 'in', by: null, since },
			...ids.map((other): ChatMember => ({
				id: other,
				state: pair ? 'in' : 'asked',
				by: me,
				since
			}))
		],
		from
	);
	await book.noteChat(id, true, now);
	// A chat with one friend is in their list once something is written in it (send).
	if (!pair) await noteFor(env, ids, id, now);
	return {
		ok: true,
		body: { chat: id, ...(await listChats(env, me)) } satisfies StartedChat,
		...(pair ? {} : { tell: { to: [me, ...ids], event: { type: 'list' } } })
	};
}

/** Puts the chat in these accounts' lists. */
export async function noteFor(
	env: MessagesEnv,
	ids: string[],
	chat: string,
	now: number
): Promise<void> {
	await Promise.all(ids.map((id) => friendBook(env, id).noteChat(chat, true, now)));
}

/** A line about who came or went, for the open apps of those in the chat. */
async function tellOf(
	env: MessagesEnv,
	place: Place,
	me: string,
	line: ChatLine | undefined,
	to: string[]
): Promise<{ also?: Tell[] }> {
	if (!line) return {};
	const [by, about] = await Promise.all([person(env, me), peopleOf(env, line.event?.who ?? [])]);
	const event = { type: 'line' as const, chat: place.id, line, by, about };
	return { also: [{ to, event }] };
}

/** Names a chat with several people, or takes its name away: anyone in it may. */
export async function name(
	env: MessagesEnv,
	me: string,
	place: Place,
	value: unknown
): Promise<MessagesAnswer> {
	if (place.kind !== 'several' || typeof value !== 'string') return NOT_FOUND;
	const now = Date.now();
	const line = await place.chat.rename(me, normaliseChatName(value), now);
	if (line === 'slow') return SLOW;
	return {
		ok: true,
		body: await listChats(env, me),
		tell: { to: [me, ...othersIn(place, me)], event: { type: 'list' } },
		...(await tellOf(env, place, me, line, await readersOf(place, now)))
	};
}

/**
 * Asks more of `me`'s friends into a chat with several people. They will see its lines as far back
 * as `me` does, but none from before people were told that this can happen (HISTORY_FROM).
 */
export async function add(
	env: MessagesEnv,
	me: string,
	place: Place,
	body: Record<string, unknown>,
	now: number
): Promise<MessagesAnswer> {
	const here = new Set(place.members.map((member) => member.id));
	const ids = idsIn(body.ids, me).filter((id) => !here.has(id));
	if (place.kind !== 'several' || !ids.length) return NOT_FOUND;
	if (here.size + ids.length > MAX_CHAT_PEOPLE) return FULL;
	if (!(await allFriends(env, me, ids))) return NOT_FOUND;
	const from = Math.max(place.sight.from, HISTORY_FROM);
	const line = await place.chat.invite(
		me,
		ids,
		now,
		from < now ? { ...place.sight, from } : undefined
	);
	await noteFor(env, ids, place.id, now);
	return {
		ok: true,
		body: await listChats(env, me),
		tell: { to: [...here, ...ids], event: { type: 'list' } },
		...(await tellOf(env, place, me, line, await readersOf(place, now)))
	};
}

/** Joins a chat `me` was asked into, or their group's, or leaves it: saying no is leaving. */
export async function comeOrGo(
	env: MessagesEnv,
	me: string,
	place: Place,
	join: boolean
): Promise<MessagesAnswer> {
	if (place.kind === 'pair') return NOT_FOUND;
	const book = friendBook(env, me);
	const now = Date.now();
	let line: ChatLine | undefined;
	if (place.kind === 'group') {
		if (join) {
			await place.chat.start('group', '', []);
			line = await place.chat.comeIn(me, now);
			// The question they said yes to says that it covers every channel.
			await place.chat.knowChannels(me);
			// Not listed: the list has every group. Noted, so that deleting the account reaches it.
			await book.noteChat(place.id, false, now);
		} else line = await place.chat.leave(me, now);
	} else if (join) {
		if ((await book.chats()).length > MAX_CHATS) return TOO_MANY;
		line = await place.chat.join(me, await blockersOf(env, me, place), now);
	} else {
		line = await place.chat.leave(me, now);
		// Kept, not listed, so that deleting the account still reaches what they wrote.
		await book.noteChat(place.id, false, now);
		await endIfEmpty(
			env,
			place.id,
			place.members.filter((m) => m.id !== me)
		);
	}
	return {
		ok: true,
		body: await listChats(env, me),
		tell: { to: [me, ...othersIn(place, me)], event: { type: 'list' } },
		...(await tellOf(env, place, me, line, [
			...(await readersOf(place, now)).filter((other) => other !== me),
			...(join ? [me] : [])
		]))
	};
}

/**
 * Those who block `me` among the writers of the earlier lines they were asked in with. Asked once,
 * as they join: lines that went later, when someone blocks them, would tell them so.
 */
async function blockersOf(env: MessagesEnv, me: string, place: Place): Promise<string[]> {
	const writers = await place.chat.writersFor(me);
	const blocks = await Promise.all(
		writers.map(async (writer) => (await friendBook(env, writer).relationTo(me)).blocked)
	);
	return writers.filter((_, i) => blocks[i]);
}

/** A chat nobody is in goes, with what was asked of anyone. */
export async function endIfEmpty(env: MessagesEnv, id: string, left: ChatMember[]): Promise<void> {
	if (left.some((member) => member.state === 'in')) return;
	await chatRoom(env, id).erase();
	await Promise.all(left.map((member) => friendBook(env, member.id).dropChat(id)));
}

/** Someone left a group, or was removed: they are out of its chat too, and what they wrote stays. */
export async function leaveGroupChat(env: MessagesEnv, code: string, id: string): Promise<void> {
	await chatRoom(env, groupChatId(code)).leave(id, Date.now());
}

/** A group was deleted: its chat goes too. */
export async function endGroupChat(env: MessagesEnv, code: string): Promise<void> {
	await chatRoom(env, groupChatId(code)).erase();
}
