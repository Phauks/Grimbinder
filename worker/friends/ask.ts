/**
 * Asking for more players (plan M242): one press by whoever runs a room invites their friends
 * who aren't in it (as Invite does, and out of the same daily count), and shows the room in the
 * groups they pick as needing players, telling members who turned that group's news on, each
 * once, out of the day's notifications to groups. Over that, the room still shows. The room code
 * travels in the request's body only (CLAUDE.md).
 */
import {
	FRIEND_ASK_API,
	MAX_INVITE_TITLE,
	NEED_PLAYERS_MS,
	type AskResponse
} from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import { normaliseGroupCode } from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import { normaliseRoomCode } from '../../src/lib/core/sync/room-code.ts';
import { readBody } from '../account/routes.ts';
import { tellDiscord } from '../discord/group-posts.ts';
import { mayNotifyGroups } from '../schedule-routes.ts';
import { friendGroup } from './groups.ts';
import { pushGroupGame } from './invite-push.ts';
import { sendInvite } from './invites.ts';
import { fail, friendBook, json, type FriendsEnv } from './routes.ts';

async function ask(
	env: FriendsEnv,
	accountId: string,
	body: Record<string, unknown> | undefined
): Promise<AskResponse | undefined> {
	const code = typeof body?.code === 'string' ? normaliseRoomCode(body.code) : undefined;
	const title = typeof body?.title === 'string' ? body.title.trim().slice(0, MAX_INVITE_TITLE) : '';
	const mine = friendBook(env, accountId);
	const asked: unknown[] = Array.isArray(body?.groups) ? body.groups : [];
	const theirs = new Set(await mine.groups());
	// Only their own groups, each once.
	const groups = [...new Set(asked.map(normaliseGroupCode))].filter(
		(group) => group !== undefined && theirs.has(group)
	) as string[];
	if (!code || (body?.friends !== true && !groups.length)) return undefined;
	const now = Date.now();
	const room = env.ROOMS.get(env.ROOMS.idFromName(code));
	const settings = await room.friendsRoom(accountId, { asked: now });
	if (!settings) return { ok: false, reason: 'unavailable' };
	if (settings.soon) return { ok: false, reason: 'soon' };
	const here = new Set(settings.accounts);
	if (body?.friends === true) {
		for (const friend of (await mine.contents(now)).friends) {
			if (here.has(friend.id)) continue;
			if ((await sendInvite(env, accountId, friend.id, code, title)) === 'limit') break;
		}
	}
	const tell: { name: string; members: string[] }[] = [];
	/** Those in the room, and anyone another of the groups already tells. */
	const known = new Set(here);
	for (const group of groups) {
		const target = friendGroup(env, group);
		if (!(await target.showRoom(accountId, code, true, title, now))) continue;
		await room.friendsRoom(accountId, { group, show: true });
		await target.needPlayers(code, now + NEED_PLAYERS_MS);
		const [info, members] = await Promise.all([target.info(), target.notified(accountId)]);
		const away = members.filter((member) => !known.has(member));
		for (const member of away) known.add(member);
		if (info && away.length) tell.push({ name: info.name, members: away });
	}
	// One press counts once, however many groups it reaches.
	if (tell.length && (await mayNotifyGroups(env, accountId))) {
		for (const { name, members } of tell)
			await pushGroupGame(env, members, accountId, name, title, true);
	}
	if (groups.length) await tellDiscord(env, groups);
	return { ok: true };
}

/** Handles `/api/friends/ask` for `accountId`; undefined for any other path. */
export async function handleAsk(
	request: Request,
	env: FriendsEnv,
	path: string,
	accountId: string
): Promise<Response | undefined> {
	if (path !== FRIEND_ASK_API) return undefined;
	if (request.method !== 'POST') return fail(404, 'Not found');
	const answer = await ask(env, accountId, await readBody(request, 4096));
	return answer ? json(answer) : fail(400, 'Bad request.');
}
