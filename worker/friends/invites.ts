/**
 * Game invites (plan F4): the Storyteller of a live room invites friends to it, and each
 * invite waits on the friend's Friends page until they join, decline, or it expires, and is
 * pushed to their phones when they turned that on (plan F8, invite-push.ts). The room code
 * travels in request bodies only, never a URL (CLAUDE.md).
 */
import {
	FRIEND_INVITE_API,
	FRIEND_INVITE_DISMISS_API,
	MAX_INVITE_TITLE,
	type FriendInvite,
	type InviteResponse
} from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import { normaliseRoomCode } from '../../src/lib/core/sync/room-code.ts';
import { readBody } from '../account/routes.ts';
import { invitePushTargets, pushInvite } from './invite-push.ts';
import { describe, fail, friendBook, json, type FriendsEnv } from './routes.ts';

/** The account's open invites from current friends; empty while the data Worker is older. */
export async function friendInvites(env: FriendsEnv, accountId: string): Promise<FriendInvite[]> {
	let entries;
	try {
		entries = await friendBook(env, accountId).invites(Date.now());
	} catch {
		return [];
	}
	const book = friendBook(env, accountId);
	// Closed since, its invite goes: there is nothing left to join.
	const codes = [...new Set(entries.map((entry) => entry.code))];
	const open = await Promise.all(
		codes.map((code) => env.ROOMS.get(env.ROOMS.idFromName(code)).friendsView())
	);
	const closed = entries.filter((entry) => !open[codes.indexOf(entry.code)]);
	await Promise.all(closed.map((entry) => book.dismissInvite(entry.id)));
	entries = entries.filter((entry) => !closed.includes(entry));
	const senders = [...new Set(entries.map((entry) => entry.sender))];
	const friends = (
		await Promise.all(
			senders.map(async (id) => ((await book.relationTo(id)).friend ? id : undefined))
		)
	).filter((id) => id !== undefined);
	const described = await describe(
		env,
		friends.map((id) => ({ id, at: 0 }))
	);
	const byId = new Map(described.map((sender) => [sender.id, sender]));
	return entries.flatMap(({ id, sender, code, title, at }) => {
		const from = byId.get(sender);
		return from ? [{ id, from, code, title, at }] : [];
	});
}

/**
 * Which friends are in the room (and which have a phone there now, for Room transfer, plan
 * F14), or invites one: only from the room's own Storyteller.
 */
async function invite(
	env: FriendsEnv,
	accountId: string,
	body: Record<string, unknown> | undefined
): Promise<InviteResponse> {
	const code = typeof body?.code === 'string' ? normaliseRoomCode(body.code) : undefined;
	if (!code) return { here: [], outcome: 'unavailable' };
	const room = await env.ROOMS.get(env.ROOMS.idFromName(code)).friendsRoom(accountId);
	if (!room) return { here: [], outcome: 'unavailable' };
	const mine = friendBook(env, accountId);
	const { friends } = await mine.contents(Date.now());
	const friendIds = new Set(friends.map((friend) => friend.id));
	const here = room.accounts.filter((id) => id !== accountId && friendIds.has(id));
	const other = body?.id;
	if (typeof other !== 'string') {
		const present = room.present.filter((id) => id !== accountId && friendIds.has(id));
		return { here, present };
	}
	if (!friendIds.has(other)) return { here, outcome: 'unavailable' };
	if (here.includes(other)) return { here, outcome: 'here' };
	const title = typeof body?.title === 'string' ? body.title.trim().slice(0, MAX_INVITE_TITLE) : '';
	return { here, outcome: await sendInvite(env, accountId, other, code, title) };
}

/** Sends the friend `other` an invite to room `code`, counted against the day's invites. */
export async function sendInvite(
	env: FriendsEnv,
	accountId: string,
	other: string,
	code: string,
	title: string
): Promise<'sent' | 'limit' | 'unavailable'> {
	if (!(await friendBook(env, accountId).spendInvite(Date.now()))) return 'limit';
	// Read before the invite is kept, so one sent again renews it without notifying twice (F8).
	const push = await invitePushTargets(env, other, accountId, code);
	const sent = await friendBook(env, other).receiveInvite(accountId, { code, title }, Date.now());
	if (sent) await pushInvite(env, other, accountId, title, push);
	return sent ? 'sent' : 'unavailable';
}

/** Handles the invite paths for `accountId`; undefined for any other path. */
export async function handleInvites(
	request: Request,
	env: FriendsEnv,
	path: string,
	accountId: string
): Promise<Response | undefined> {
	if (path !== FRIEND_INVITE_API && path !== FRIEND_INVITE_DISMISS_API) return undefined;
	if (request.method !== 'POST') return fail(404, 'Not found');
	const body = await readBody(request);
	if (path === FRIEND_INVITE_API) return json(await invite(env, accountId, body));
	const id = body?.id;
	if (typeof id !== 'number' || !Number.isInteger(id)) return fail(400, 'Bad invite.');
	await friendBook(env, accountId).dismissInvite(id);
	return json({ ok: true });
}
