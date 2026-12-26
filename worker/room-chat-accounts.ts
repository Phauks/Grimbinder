/**
 * What an account wrote in slow games, whose rooms keep their chat (room-kept-chat.ts), for
 * "Download my data" and for deleting the account. Each writer's friend book notes the room, as a
 * room is only found by its code. No device is ever told whose account is whose.
 */
import type { VoiceServerMessage } from '../src/lib/core/sync/room-voice-protocol.ts';
import type { PlayerMessage } from '../src/lib/core/sync/room-messages.ts';
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { keepsPrivateChat } from '../src/lib/core/sync/slow-chat.ts';
import { friendBook, type FriendsEnv } from './friends/routes.ts';
import { forgetAccount } from './room-accounts.ts';
import { deleteKeptLine, linesBy } from './room-kept-chat.ts';
import type { LiveRoom } from './room-live.ts';
import { voiceSockets } from './room-voice-sockets.ts';
import { sendText } from './room-sockets.ts';
import type { Room } from './room.ts';

const NOTED = 'chat-accounts';
/** Noted again after this long, so the note outlasts the last message (book.ts WROTE_IN_MS). */
const NOTE_AGAIN_MS = 30 * 24 * 60 * 60 * 1000;

type BooksEnv = Pick<FriendsEnv, 'FRIEND_BOOKS' | 'DATA'>;

/** `account` wrote something this room keeps: its friend book knows where. */
export async function noteWriter(
	{ storage }: DurableObjectState,
	env: BooksEnv,
	account: string
): Promise<void> {
	const now = Date.now();
	const noted = (await storage.get<Record<string, number>>(NOTED)) ?? {};
	if (now - (noted[account] ?? 0) < NOTE_AGAIN_MS) return;
	const code = await storage.get<string>('code');
	if (!code) return;
	await friendBook(env, account).wroteIn(code, now);
	await storage.put(NOTED, { ...noted, [account]: now });
}

/** One message as "Download my data" has it: who else is in the game is theirs. */
export interface WrittenMessage {
	at: string;
	to: 'town' | 'player' | 'storyteller';
	text: string;
}

/** Which of the Storyteller chat's messages `account` wrote, whoever has its seat or the game now. */
const deskMessagesBy = (room: RoomState, account: string): PlayerMessage[] =>
	(room.messages ?? []).filter((m) => m.account === account);

export function writtenHere(
	ctx: DurableObjectState,
	room: RoomState,
	account: string
): WrittenMessage[] {
	if (!keepsPrivateChat(room)) return [];
	const lines = linesBy({ ctx }, account).map((line) => ({
		at: line.at,
		to: line.to ? ('player' as const) : ('town' as const),
		text: line.text
	}));
	const desk = deskMessagesBy(room, account).map((m) => ({
		at: m.at,
		to: m.fromStoryteller ? ('player' as const) : ('storyteller' as const),
		text: m.text
	}));
	return [...lines, ...desk]
		.sort((a, b) => a.at - b.at)
		.map(({ at, ...message }) => ({ at: new Date(at).toISOString(), ...message }));
}

/**
 * An account is deleted: what it wrote goes, from every device in the room now too, and then the
 * room's own notes of whose it was.
 */
export async function forgetWrittenHere(
	{ ctx, save }: Pick<LiveRoom, 'ctx' | 'save'>,
	room: RoomState,
	account: string
): Promise<void> {
	const sockets = voiceSockets(ctx);
	for (const { id, readers } of linesBy({ ctx }, account)) {
		deleteKeptLine({ ctx }, id);
		const gone = JSON.stringify({ type: 'voice-chat-delete', id } satisfies VoiceServerMessage);
		for (const { ws, speaker } of sockets) if (readers.includes(speaker)) sendText(ws, gone);
	}
	const theirs = new Set(deskMessagesBy(room, account));
	if (theirs.size) await save({ ...room, messages: room.messages!.filter((m) => !theirs.has(m)) });
	const noted = await ctx.storage.get<Record<string, number>>(NOTED);
	if (noted?.[account]) {
		const { [account]: _at, ...others } = noted;
		void _at;
		await ctx.storage.put(NOTED, others);
	}
	await forgetAccount(ctx, account);
}

interface RoomsEnv extends BooksEnv {
	ROOMS: DurableObjectNamespace<Room>;
}
const roomAt = (env: RoomsEnv, code: string) => env.ROOMS.get(env.ROOMS.idFromName(code));

/** Everything `account` wrote in slow games that a room still keeps. */
export async function writtenInRooms(env: RoomsEnv, account: string): Promise<WrittenMessage[][]> {
	const codes = await friendBook(env, account).roomsWrittenIn(Date.now());
	const written = await Promise.all(codes.map((code) => roomAt(env, code).writtenBy(account)));
	return written.filter((messages) => messages.length);
}

/** A room is asked this many times to forget, each a little later than the last. */
const FORGET_TRIES = 3;

async function forgetIn(env: RoomsEnv, code: string, account: string): Promise<boolean> {
	for (let tries = 1; tries <= FORGET_TRIES; tries++) {
		try {
			// A new stub each time: one whose call failed can keep failing.
			await roomAt(env, code).forgetWritten(account);
			return true;
		} catch (error) {
			console.error('slow game chat', String(error));
			if (tries < FORGET_TRIES) await new Promise((done) => setTimeout(done, 200 * tries));
		}
	}
	return false;
}

/**
 * The account is being deleted: every slow game's room forgets what it wrote. False when one
 * couldn't, so the account and its friend book, which knows the rooms, stay for another try.
 */
export async function forgetWritten(env: RoomsEnv, account: string): Promise<boolean> {
	const codes = await friendBook(env, account).roomsWrittenIn(Date.now());
	const forgotten = await Promise.all(codes.map((code) => forgetIn(env, code, account)));
	return forgotten.every(Boolean);
}
