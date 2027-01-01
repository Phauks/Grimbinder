/**
 * Which signed-in account is on each phone in a room (plan F2, Trevor 2026-10-29: always on,
 * no switch), so a player can be added as a friend from the game.
 *
 * The app Worker reads the session cookie when a socket opens and hands the account to the
 * room as a socket tag. The room keeps it in its own storage only: no message carries it, so
 * other phones never learn it, and older apps see no change.
 */
import type { RoomState } from '../src/lib/core/sync/room.ts';
import { feedbackView } from '../src/lib/core/sync/room-feedback.ts';
import type { GameLedgerEnv } from './game-ledger.ts';
import { rateScript } from './script-ratings.ts';
import { storytellerId, storytellersOf } from '../src/lib/core/sync/room-storytellers.ts';
import { coStoryteller, isStoryteller, STORYTELLER } from '../src/lib/core/sync/room-voice.ts';
import { rateStorytellers } from './storyteller-ratings.ts';
import { gamePlayers, type GamePlayer } from '../src/lib/core/protocol/friends/friend-rules.ts';
import { userStub, type AccountEnv } from './account/objects.ts';
import { getUser } from './account/routes.ts';
import { friendBook, type FriendsEnv } from './friends/routes.ts';
import { writerOf } from './room-chat.ts';

const TAG_PREFIX = 'account:';
/**
 * Where a room keeps its accounts: the Storyteller's under `host`, players' by member id, and any
 * other Storyteller's (room-storytellers.ts) by the id they speak under.
 */
const STORAGE_KEY = 'accounts';
const HOST = 'host';

type Accounts = Record<string, string>;

const keyOf = (speaker: string): string => (speaker === STORYTELLER ? HOST : speaker);

/** The socket's tags for its account, if the person opening it is signed in. */
export function accountTags(accountId: string | undefined): string[] {
	return accountId ? [`${TAG_PREFIX}${accountId}`] : [];
}

/** The account on a socket, if its person was signed in when it opened. */
export function socketAccount(ctx: DurableObjectState, ws: WebSocket): string | undefined {
	const tag = ctx.getTags(ws).find((t) => t.startsWith(TAG_PREFIX));
	return tag?.slice(TAG_PREFIX.length);
}

/**
 * Friends see this account in a game (plan F5): the room's code goes in its friend book when
 * a socket joins as Storyteller or player, and leaves when its last such socket closes.
 */
export async function notePresence(
	ctx: DurableObjectState,
	env: Pick<FriendsEnv, 'FRIEND_BOOKS' | 'DATA'>,
	ws: WebSocket,
	joined: boolean
): Promise<void> {
	const accountId = socketAccount(ctx, ws);
	const code = accountId && (await ctx.storage.get<string>('code'));
	if (!accountId || !code) return;
	const book = friendBook(env, accountId);
	if (joined) return book.joinedRoom(code, Date.now());
	const still = accountSockets(ctx, accountId).some((socket) => {
		const role = (socket.deserializeAttachment() as { role?: string } | null)?.role;
		return (
			socket !== ws &&
			socket.readyState === WebSocket.OPEN &&
			(role === 'host' || role === 'player')
		);
	});
	if (!still) await book.leftRoom(code);
}

/** Every socket in the room signed in to `accountId`. */
export const accountSockets = (ctx: DurableObjectState, accountId: string): WebSocket[] =>
	ctx.getWebSockets(`${TAG_PREFIX}${accountId}`);

/** A player's phone still connected, as `role` says on its socket. */
function openPlayer(socket: WebSocket): boolean {
	const role = (socket.deserializeAttachment() as { role?: string } | null)?.role;
	return socket.readyState === WebSocket.OPEN && role === 'player';
}

/** The phones in the room now, as players, signed in to `accountId` (plan F14). */
export function accountPhones(ctx: DurableObjectState, accountId: string): WebSocket[] {
	return accountSockets(ctx, accountId).filter(openPlayer);
}

/** The accounts with a player's phone in the room now, not just once (plan F14). */
export function presentAccounts(ctx: DurableObjectState): string[] {
	const accounts = ctx
		.getWebSockets()
		.filter(openPlayer)
		.map((socket) => socketAccount(ctx, socket));
	return [...new Set(accounts.filter((id) => id !== undefined))];
}

/**
 * How many people have the room open now, as its Storyteller or a player. Whoever runs the Room
 * before a game has a place among the people in it too (room-before.svelte.ts), and is one person.
 */
export function peopleHere(ctx: DurableObjectState): number {
	const people = ctx.getWebSockets().flatMap((socket) => {
		const who = socket.deserializeAttachment() as { role?: string; memberId?: string } | null;
		if (socket.readyState !== WebSocket.OPEN) return [];
		if (who?.role !== 'host' && who?.role !== 'player') return [];
		return [socketAccount(ctx, socket) ?? who.memberId ?? HOST];
	});
	return new Set(people).size;
}

/** Remembers the socket's account (if any) as `speaker`'s: a Storyteller's, or a player's. */
export async function linkAccount(
	ctx: DurableObjectState,
	ws: WebSocket,
	speaker: string
): Promise<void> {
	const tag = ctx.getTags(ws).find((t) => t.startsWith(TAG_PREFIX));
	if (!tag) return;
	const key = keyOf(speaker);
	const accounts = (await ctx.storage.get<Accounts>(STORAGE_KEY)) ?? {};
	const accountId = tag.slice(TAG_PREFIX.length);
	if (isStoryteller(speaker)) await noteStoryteller(ctx, accountId);
	if (accounts[key] === accountId) return;
	await ctx.storage.put(STORAGE_KEY, { ...accounts, [key]: accountId });
}

/**
 * Every account that has told this room's game, co-Storytellers too (Trevor, 2026-11-16:
 * feedback is kept on "an account or accounts"). `host` above holds only the first one's.
 */
const STORYTELLERS_KEY = 'storytellers';

async function noteStoryteller(ctx: DurableObjectState, accountId: string): Promise<void> {
	const known = (await ctx.storage.get<string[]>(STORYTELLERS_KEY)) ?? [];
	if (!known.includes(accountId)) await ctx.storage.put(STORYTELLERS_KEY, [...known, accountId]);
}

/**
 * The Storyteller `id` left `before`, or was taken off, and the others run `after`: players'
 * feedback goes to that account no more. When it was the first one, the next is now. What each
 * wrote under an id of their own stays theirs, for a report of it.
 */
export async function storytellerGone(
	{ storage }: DurableObjectState,
	id: string,
	before: RoomState,
	after: RoomState
): Promise<void> {
	const accounts = { ...((await storage.get<Accounts>(STORAGE_KEY)) ?? {}) };
	const first = storytellerId(after.hostKeyHash);
	const wasFirst = id === storytellerId(before.hostKeyHash);
	const gone = accounts[wasFirst ? HOST : coStoryteller(id)];
	if (wasFirst) {
		const next = accounts[coStoryteller(first)];
		delete accounts[HOST];
		if (gone) accounts[coStoryteller(id)] = gone;
		if (next) accounts[HOST] = next;
		await storage.put(STORAGE_KEY, accounts);
	}
	const others = storytellersOf(after).map((one) => accounts[coStoryteller(one.id)]);
	// Their account may still run it, on another device of theirs.
	if (!gone || accounts[HOST] === gone || others.includes(gone)) return;
	const known = (await storage.get<string[]>(STORYTELLERS_KEY)) ?? [];
	await storage.put(
		STORYTELLERS_KEY,
		known.filter((account) => account !== gone)
	);
}

/**
 * A new game in the room starts its list again from the Storytellers connected now, so a
 * Storyteller who handed the room on never gets the next Storyteller's feedback.
 */
export async function restartStorytellers(ctx: DurableObjectState): Promise<void> {
	const ids = ctx.getWebSockets().flatMap((socket) => {
		const role = (socket.deserializeAttachment() as { role?: string } | null)?.role;
		const accountId = role === 'host' ? socketAccount(ctx, socket) : undefined;
		return accountId ? [accountId] : [];
	});
	await ctx.storage.put(STORYTELLERS_KEY, [...new Set(ids)]);
}

/**
 * Players' feedback on the ended game goes to every Storyteller account in the room, which
 * keeps it with the game for every device signed in to it, and its ratings and accolade counts
 * go to the script's public rating (script-ratings.ts) and the Storyteller's own
 * (storyteller-ratings.ts). Sent again on each feedback message;
 * each keeps only what is new. Who sent anonymous feedback is never in it (`feedbackView`).
 */
export async function keepFeedback(
	ctx: DurableObjectState,
	env: AccountEnv & GameLedgerEnv,
	room: RoomState,
	now: number
): Promise<void> {
	const gameId = room.ended?.gameId;
	if (!gameId || !room.feedback?.length) return;
	const accountIds = (await ctx.storage.get<string[]>(STORYTELLERS_KEY)) ?? [];
	const members = (await ctx.storage.get<Accounts>(STORAGE_KEY)) ?? {};
	const entries = room.feedback.map((f) => feedbackView(room, f));
	await Promise.all([
		...accountIds.map((id) =>
			userStub(env, id)
				.addFeedback(gameId, entries, now)
				.catch(() => {})
		),
		rateScript(ctx.storage, env, room, accountIds, now).catch(() => {}),
		rateStorytellers(env, room, members, accountIds, now).catch(() => {})
	]);
}

/** The signed-in Storyteller and seated players of the room's game, for Recent players (plan F3). */
export async function roomPlayers(ctx: DurableObjectState, room: RoomState): Promise<GamePlayer[]> {
	const accounts = (await ctx.storage.get<Accounts>(STORAGE_KEY)) ?? {};
	return gamePlayers(accounts, room.members, room.public?.storytellerName);
}

/**
 * The accounts in a room, for inviting friends to it (plan F4): only for its Storyteller's
 * own account, or another Storyteller's here now, so no one else can learn who is there.
 */
export async function hostedAccounts(
	ctx: DurableObjectState,
	requester: string
): Promise<string[] | undefined> {
	const accounts = (await ctx.storage.get<Accounts>(STORAGE_KEY)) ?? {};
	const runs = accountSockets(ctx, requester).some(
		(socket) => (socket.deserializeAttachment() as { role?: string } | null)?.role === 'host'
	);
	if (accounts[HOST] !== requester && !runs) return undefined;
	return [...new Set(Object.values(accounts))];
}

/**
 * Every account in a room, now or before, for a question about its game (plan M159), which must
 * never reach them: its players, its Storytellers, and whoever has it open to watch. Only for an
 * account that tells its game, a co-Storyteller's too.
 */
export async function accountsAtTable(
	ctx: DurableObjectState,
	requester: string
): Promise<string[] | undefined> {
	const accounts = (await ctx.storage.get<Accounts>(STORAGE_KEY)) ?? {};
	const storytellers = (await ctx.storage.get<string[]>(STORYTELLERS_KEY)) ?? [];
	if (accounts[HOST] !== requester && !storytellers.includes(requester)) return undefined;
	const open = ctx.getWebSockets().flatMap((socket) => socketAccount(ctx, socket) ?? []);
	return [...new Set([...Object.values(accounts), ...storytellers, ...open])];
}

/**
 * Each speaker's account, by the id they talk and write under in the room's call, for `requester`
 * to block them (friends/room-blocks.ts). Only for an account in the room, and never sent on.
 */
export async function speakerAccounts(
	ctx: DurableObjectState,
	requester: string
): Promise<Accounts | undefined> {
	const accounts = (await ctx.storage.get<Accounts>(STORAGE_KEY)) ?? {};
	const storytellers = (await ctx.storage.get<string[]>(STORYTELLERS_KEY)) ?? [];
	if (!Object.values(accounts).includes(requester) && !storytellers.includes(requester))
		return undefined;
	const { [HOST]: storyteller, ...members } = accounts;
	return storyteller ? { ...members, [STORYTELLER]: storyteller } : members;
}

/** The account of whoever writes as `speaker` in the room's chat, for the server's own checks. */
export async function accountOfSpeaker(
	{ storage }: Pick<DurableObjectState, 'storage'>,
	speaker: string
): Promise<string | undefined> {
	const accounts = (await storage.get<Accounts>(STORAGE_KEY)) ?? {};
	return accounts[keyOf(speaker)];
}

/** The account of the room's Storyteller, if they had one. */
export const hostAccount = ({ storage }: Pick<DurableObjectState, 'storage'>) =>
	accountOfSpeaker({ storage }, STORYTELLER);

/** `accountId` is deleted: the room no longer knows whose devices were its own. */
export async function forgetAccount(
	{ storage }: Pick<DurableObjectState, 'storage'>,
	accountId: string
): Promise<void> {
	const accounts = (await storage.get<Accounts>(STORAGE_KEY)) ?? {};
	const others = Object.entries(accounts).filter(([, id]) => id !== accountId);
	await storage.put(STORAGE_KEY, Object.fromEntries(others));
	const storytellers = (await storage.get<string[]>(STORYTELLERS_KEY)) ?? [];
	await storage.put(
		STORYTELLERS_KEY,
		storytellers.filter((id) => id !== accountId)
	);
}

/** Who in a room is asked: the player in a seat, or the Storyteller. */
export type SeatTarget = { seatId: string } | { storyteller: true };

/**
 * The account of the player in a seat, or of the Storyteller, for `requester` to ask as a
 * friend: only someone whose own account is in this room (the Storyteller or a player) may
 * ask. `self` when it is the requester's own.
 */
export async function seatAccount(
	ctx: DurableObjectState,
	room: RoomState | undefined,
	requester: string,
	target: SeatTarget
): Promise<string | 'self' | undefined> {
	if (!room) return undefined;
	const accounts = (await ctx.storage.get<Accounts>(STORAGE_KEY)) ?? {};
	if (!Object.values(accounts).includes(requester)) return undefined;
	const member =
		'seatId' in target ? room.members.find((m) => m.seatId === target.seatId) : undefined;
	const accountId = 'storyteller' in target ? accounts[HOST] : member && accounts[member.memberId];
	if (!accountId) return undefined;
	return accountId === requester ? 'self' : accountId;
}

/**
 * The account a report about this room is about (report-about.ts): its Storyteller's, or that
 * of `person` in it (a seat or a speaker id), whom only someone in the room may name. With `line`,
 * of who wrote that message, which several Storytellers may have as one.
 */
export async function reportedAccount(
	ctx: DurableObjectState,
	room: RoomState,
	requester: string | undefined,
	person: string | undefined,
	line?: string
): Promise<string | undefined> {
	const accounts = (await ctx.storage.get<Accounts>(STORAGE_KEY)) ?? {};
	if (person === undefined) return accounts[HOST];
	if (!requester || !Object.values(accounts).includes(requester)) return undefined;
	// Whoever is the Storyteller now need not be who wrote it.
	if (person === STORYTELLER && line !== undefined && room.severalRan)
		return writerOf(ctx, room, line);
	if (isStoryteller(person)) return accounts[keyOf(person)];
	const member = room.members.find((m) => m.memberId === person || m.seatId === person);
	return member && accounts[member.memberId];
}

/** Carries the account from the app Worker to the room; never trusted from the browser. */
const ACCOUNT_HEADER = 'X-Grim-Account';

/** The socket request as the room gets it: with the signed-in account, if any. */
export async function withAccount(request: Request, env: AccountEnv): Promise<Request> {
	const headers = new Headers(request.headers);
	headers.delete(ACCOUNT_HEADER);
	// Only sockets need it: a room's preview (a plain GET) doesn't look anyone up.
	const socket = headers.get('Upgrade')?.toLowerCase() === 'websocket';
	const auth = socket && headers.has('Cookie') ? await getUser(request, env) : undefined;
	if (auth) headers.set(ACCOUNT_HEADER, auth.userId);
	return new Request(request, { headers });
}

/** The account `withAccount` put on the request. */
export const requestAccount = (request: Request) =>
	request.headers.get(ACCOUNT_HEADER) ?? undefined;
