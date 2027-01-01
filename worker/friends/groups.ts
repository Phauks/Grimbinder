/**
 * Groups (plan F6): start one with a name, ask to join one with its code, and see the live
 * games its members' Storytellers show in it. Its owner approves who joins, and a member who
 * turns on notifications for a group is told of each new game in it (plan M119; Trevor,
 * 2026-12-18); nobody else is sent anything (Trevor, 2026-10-31: "not everyone will go every
 * time, so we can't be too spammy"). Codes travel in request bodies, never a query (CLAUDE.md).
 */
import {
	GROUP_APPROVE_API,
	GROUP_CODE_ALPHABET,
	GROUP_CODE_LENGTH,
	GROUP_CREATE_API,
	GROUP_DECLINE_API,
	GROUP_DELETE_API,
	GROUP_HAND_BACK_API,
	GROUP_NOTIFY_API,
	GROUP_PREVIEW_API,
	GROUP_RENAME_API,
	GROUP_JOIN_API,
	GROUP_LEAVE_API,
	GROUP_LICENSE_API,
	GROUP_MEMBERS_API,
	GROUP_OWNER_API,
	GROUP_REMOVE_API,
	GROUP_ROOM_API,
	GROUP_SET_RULES_API,
	GROUPS_API,
	MAX_GROUPS,
	normaliseGroupCode,
	normaliseGroupName,
	type GroupChangeResponse,
	type GroupGame,
	type GroupMembersResponse,
	type GroupPreviewResponse,
	type GroupRoomResponse,
	type GroupSummary,
	type KeyedGroup,
	type KeyedGroups
} from '../../src/lib/core/protocol/groups/groups-protocol.ts';
import { MAX_INVITE_TITLE } from '../../src/lib/core/protocol/friends/friends-protocol.ts';
import { normaliseRoomCode } from '../../src/lib/core/sync/room-code.ts';
import { parseJoinRulesText, stampJoinRules } from '../../src/lib/core/join-rules/join-rules.ts';
import type { Closing } from '../../src/lib/core/protocol/account/closing.ts';
import { directoryStub, isSuspended } from '../account/objects.ts';
import { getRequester, readBody } from '../account/routes.ts';
import { remote } from '../shared-data.ts';
import type { FriendGroup, GroupInfo } from './group.ts';
import { unlistFromGroup } from '../schedule-routes.ts';
import { dropLicenses, holdLicense } from './licenses.ts';
import { cryptoRandom } from '../random.ts';
import { tellDiscord } from '../discord/group-posts.ts';
import { groupDiscord, handleGroupDiscord, leaveDiscord } from '../discord/routes.ts';
import { handlePolls } from './poll-routes.ts';
import { pushGroupGame } from './invite-push.ts';
import { describe, fail, friendBook, json, type FriendsEnv } from './routes.ts';
import { refuseWords } from '../stopped-words.ts';
import { lookAgainFor } from '../voice-channel/look.ts';

/** A group by its code: the shared data Worker's when bound, else this Worker's own. */
export function friendGroup(
	env: Pick<FriendsEnv, 'FRIEND_GROUPS' | 'DATA'>,
	code: string
): DurableObjectStub<FriendGroup> {
	if (env.DATA) return remote(env.DATA, 'groups', code);
	return env.FRIEND_GROUPS.get(env.FRIEND_GROUPS.idFromName(code));
}

function newCode(): string {
	// Each letter as likely as the next, which a byte's remainder is not.
	const letter = () => GROUP_CODE_ALPHABET[Math.floor(cryptoRandom() * GROUP_CODE_ALPHABET.length)];
	return Array.from({ length: GROUP_CODE_LENGTH }, letter).join('');
}

/** A group's live games: rooms still open that still show in it, their Storytellers named. */
async function groupGames(env: FriendsEnv, code: string, now: number): Promise<GroupGame[]> {
	const group = friendGroup(env, code);
	const rooms = await group.rooms(now);
	const live = (
		await Promise.all(
			rooms.map(async (entry) => {
				const view = await env.ROOMS.get(env.ROOMS.idFromName(entry.room)).friendsView();
				if (view?.groups.includes(code)) return entry;
				await group.showRoom(entry.storyteller, entry.room, false, '', now);
				return undefined;
			})
		)
	).filter((entry) => entry !== undefined);
	const storytellers = new Map(
		(
			await describe(
				env,
				live.map(({ storyteller, at }) => ({ id: storyteller, at }))
			)
		).map((account) => [account.id, account])
	);
	return live.flatMap(({ room, storyteller, title, at, needUntil }) => {
		const account = storytellers.get(storyteller);
		const needs = needUntil > now ? { needsPlayers: true as const } : {};
		return account ? [{ room, title, storyteller: account, at, ...needs }] : [];
	});
}

/** One of the account's groups, as a member of it sees it. */
async function memberView(
	env: FriendsEnv,
	accountId: string,
	code: string,
	info: GroupInfo,
	now: number
): Promise<GroupSummary> {
	const group = friendGroup(env, code);
	const owner = info.owner === accountId;
	const [rules, notifies, licenses, games, discord] = await Promise.all([
		group.rules(),
		group.notifies(accountId),
		group.licenses(now),
		groupGames(env, code, now),
		groupDiscord(env, code, accountId, owner)
	]);
	return {
		code,
		name: info.name,
		owner,
		members: info.members,
		games,
		...(owner && info.requests ? { requests: info.requests } : {}),
		...(notifies ? { notify: true as const } : {}),
		...(rules ? { rules } : {}),
		...(licenses?.holders.includes(accountId) ? { pro: { until: licenses.until } } : {}),
		...(discord === undefined ? {} : { discord })
	};
}

/** Whether an admin has it closed: it leaves everyone's list, and may come back to it. */
const isClosed = async (group: DurableObjectStub<FriendGroup>): Promise<boolean> =>
	(await group.standing())?.closing !== undefined;

/** The account's groups, oldest first, then those it asked to join; one gone is forgotten. */
export async function accountGroups(env: FriendsEnv, accountId: string): Promise<GroupSummary[]> {
	const book = friendBook(env, accountId);
	const now = Date.now();
	const [inGroups, asked] = await Promise.all([book.groups(), book.askedGroups()]);
	const groups = await Promise.all([
		...inGroups.map(async (code): Promise<GroupSummary | undefined> => {
			const group = friendGroup(env, code);
			const info = await group.info();
			if (!info && (await isClosed(group))) return undefined;
			if (!info || !(await group.isMember(accountId))) {
				await book.dropGroup(code);
				return undefined;
			}
			return memberView(env, accountId, code, info, now);
		}),
		// Asked to join (plan M119): approved, it moves to the account's groups; declined, or
		// the group gone, the request is forgotten.
		...asked.map(async (code): Promise<GroupSummary | undefined> => {
			const group = friendGroup(env, code);
			const info = await group.info();
			if (info && (await group.isMember(accountId))) {
				await book.addGroup(code, now);
				return memberView(env, accountId, code, info, now);
			}
			if (!info && (await isClosed(group))) return undefined;
			if (!info || !(await group.hasAsked(accountId))) {
				await book.dropGroup(code);
				return undefined;
			}
			return {
				code,
				name: info.name,
				owner: false,
				members: info.members,
				games: [],
				pending: true
			};
		})
	]);
	return groups.filter((group) => group !== undefined);
}

/**
 * `GET /api/friends/groups` with an API key (keys.ts):
 * the account's groups, which a scheduled game names by code. Nobody in them, and no rooms.
 */
export async function handleKeyGroups(
	request: Request,
	env: FriendsEnv,
	path: string
): Promise<Response> {
	if (path !== GROUPS_API || request.method !== 'GET')
		return fail(403, 'An API key can’t do this.');
	const reader = await getRequester(request, env, 'friends.groups:read');
	if (!reader) return fail(401, 'This key isn’t valid, or can’t read your groups.');
	const codes = await friendBook(env, reader.userId).groups();
	const groups = await Promise.all(
		codes.map(async (code): Promise<KeyedGroup | undefined> => {
			const group = friendGroup(env, code);
			const info = await group.info();
			if (!info || !(await group.isMember(reader.userId))) return undefined;
			return { code, name: info.name, owner: info.owner === reader.userId, members: info.members };
		})
	);
	return json({
		groups: groups.filter((group) => group !== undefined)
	} satisfies KeyedGroups);
}

/** Requests to join waiting in the groups this account owns. */
export async function requestsToAnswer(env: FriendsEnv, accountId: string): Promise<number> {
	const codes = await friendBook(env, accountId).groups();
	const infos = await Promise.all(codes.map((code) => friendGroup(env, code).info()));
	return infos.reduce((n, info) => n + (info?.owner === accountId ? info.requests : 0), 0);
}

async function changed(env: FriendsEnv, accountId: string, code: string) {
	return { ok: true, code, groups: await accountGroups(env, accountId) } as const;
}

async function create(
	env: FriendsEnv,
	accountId: string,
	body: Record<string, unknown> | undefined
): Promise<GroupChangeResponse> {
	const name = normaliseGroupName(body?.name);
	if (!name) return { ok: false, reason: 'unavailable' };
	const book = friendBook(env, accountId);
	if ((await book.groups()).length >= MAX_GROUPS) return { ok: false, reason: 'limit' };
	if (!(await book.spendGroupStart(Date.now()))) return { ok: false, reason: 'limit' };
	for (let tries = 0; tries < 5; tries++) {
		const code = newCode();
		if (await friendGroup(env, code).create(accountId, name, Date.now())) {
			await book.addGroup(code, Date.now());
			return changed(env, accountId, code);
		}
	}
	return { ok: false, reason: 'unavailable' };
}

/** Asks to join a group by its code (plan M119); its owner answers. */
async function join(
	env: FriendsEnv,
	accountId: string,
	body: Record<string, unknown> | undefined
): Promise<GroupChangeResponse> {
	const code = normaliseGroupCode(body?.code);
	if (!code) return { ok: false, reason: 'not-found' };
	const book = friendBook(env, accountId);
	const mine = [...(await book.groups()), ...(await book.askedGroups())];
	if (!mine.includes(code) && mine.length >= MAX_GROUPS) return { ok: false, reason: 'limit' };
	// Asking carries the time of the rules the asker accepted (core/join-rules); without it, or
	// after they changed, the answer holds them to read first.
	const group = friendGroup(env, code);
	const asked = await group.ask(accountId, Date.now(), body?.rules);
	if (asked === 'missing') return { ok: false, reason: 'not-found' };
	if (asked === 'full') return { ok: false, reason: 'full' };
	if (asked === 'rules') {
		const [info, rules] = await Promise.all([group.info(), group.rules()]);
		if (!info || !rules) return { ok: false, reason: 'unavailable' };
		return { ok: false, reason: 'rules', group: { name: info.name, rules } };
	}
	if (asked === 'member') await book.addGroup(code, Date.now());
	else if (!(await book.askGroup(code, Date.now()))) {
		await friendGroup(env, code).answer(accountId, false, Date.now());
		return { ok: false, reason: 'limit' };
	}
	return changed(env, accountId, code);
}

/**
 * The group behind a code, for someone about to ask to join: its owner's username too, so a
 * group named like another one can be told apart (Trevor, 2026-12-24).
 */
async function preview(
	env: FriendsEnv,
	body: Record<string, unknown> | undefined
): Promise<GroupPreviewResponse> {
	const code = normaliseGroupCode(body?.code);
	const group = code ? friendGroup(env, code) : undefined;
	const info = await group?.info();
	if (!group || !info) return { ok: false, reason: 'not-found' };
	const [rules, [owner]] = await Promise.all([
		group.rules(),
		describe(env, [{ id: info.owner, at: 0 }])
	]);
	return {
		ok: true,
		group: {
			name: info.name,
			members: info.members,
			...(owner?.username ? { owner: owner.username } : {}),
			...(rules ? { rules } : {})
		}
	};
}

/** Deletes the group and its chat: every member and asker forgets it. */
export async function eraseGroup(env: FriendsEnv, code: string): Promise<void> {
	await unlistFromGroup(env, code);
	await env.DATA?.endGroupChat(code);
	const group = friendGroup(env, code);
	await dropLicenses(env, code, await group.members());
	const members = await group.erase();
	await leaveDiscord(env, code);
	await Promise.all(members.map((id) => friendBook(env, id).dropGroup(code)));
	await directoryStub(env)?.endClosing('group', code);
	await Promise.all(members.map((id) => lookAgainFor(env, id)));
}

/** An admin closes it: its games leave everyone's lists, and it is erased at `closing.until`. */
export async function closeGroup(env: FriendsEnv, code: string, closing: Closing): Promise<void> {
	const directory = directoryStub(env);
	if (!directory) throw new Error('No list to erase the group from');
	const group = friendGroup(env, code);
	const { until } = await group.close(closing);
	// Whatever breaks off after this, it is erased that night.
	await directory.close('group', code, until);
	await unlistFromGroup(env, code);
	const members = await group.members();
	await Promise.all(members.map((id) => lookAgainFor(env, id)));
	await tellDiscord(env, [code]);
}

export async function reopenGroup(env: FriendsEnv, code: string): Promise<void> {
	await friendGroup(env, code).reopen();
	await directoryStub(env)?.endClosing('group', code);
	await tellDiscord(env, [code]);
}

/** Leaving: an owner's group goes to the member in it longest, or is deleted with nobody left. */
async function leave(env: FriendsEnv, accountId: string, code: string): Promise<void> {
	const group = friendGroup(env, code);
	const held = await group.standing();
	if (held?.info.owner === accountId && !(await group.handOver(accountId)))
		return eraseGroup(env, code);
	// Leaving, or cancelling a request to join.
	await dropLicenses(env, code, [accountId]);
	await group.leave(accountId);
	await env.DATA?.leaveGroupChat(code, accountId);
	await unlistFromGroup(env, code, accountId);
	await leaveDiscord(env, code, accountId);
	await group.answer(accountId, false, Date.now());
	await friendBook(env, accountId).dropGroup(code);
	await lookAgainFor(env, accountId);
}

/** Called when an account is deleted: it leaves every group, and its own go to someone else. */
export async function leaveGroups(env: FriendsEnv, accountId: string): Promise<void> {
	let codes: string[];
	try {
		const book = friendBook(env, accountId);
		codes = [...(await book.groups()), ...(await book.askedGroups())];
	} catch {
		return;
	}
	await Promise.all(codes.map((code) => leave(env, accountId, code).catch(() => {})));
}

/** Shows or hides the Storyteller's live room in one of their groups, or lists where it shows. */
async function room(
	env: FriendsEnv,
	accountId: string,
	body: Record<string, unknown> | undefined
): Promise<GroupRoomResponse | undefined> {
	const code = typeof body?.room === 'string' ? normaliseRoomCode(body.room) : undefined;
	if (!code) return undefined;
	const stub = env.ROOMS.get(env.ROOMS.idFromName(code));
	const group = normaliseGroupCode(body?.group);
	const show = typeof body?.show === 'boolean' ? body.show : undefined;
	if (group && show !== undefined) {
		const title =
			typeof body?.title === 'string' ? body.title.trim().slice(0, MAX_INVITE_TITLE) : '';
		if (!(await stub.friendsRoom(accountId))) return undefined;
		const target = friendGroup(env, group);
		const shown = await target.showRoom(accountId, code, show, title, Date.now());
		if (!shown) return undefined;
		await stub.friendsRoom(accountId, { group, show });
		await tellDiscord(env, [group]);
		// A game new to the group is pushed to the members who turned that on (plan M119).
		if (shown === 'new') {
			const [info, members] = await Promise.all([target.info(), target.notified(accountId)]);
			if (info) await pushGroupGame(env, members, accountId, info.name, title);
		}
	}
	const settings = await stub.friendsRoom(accountId);
	if (!settings) return undefined;
	const mine = new Set(await friendBook(env, accountId).groups());
	return { shown: settings.groups.filter((shown) => mine.has(shown)) };
}

/**
 * The owner's rules: the same words keep their time, so members aren't asked again; new words
 * are what the next asker accepts. False when the account isn't the owner or the rules are wrong.
 */
async function setRules(
	env: FriendsEnv,
	accountId: string,
	body: Record<string, unknown> | undefined
): Promise<boolean> {
	const code = normaliseGroupCode(body?.code);
	if (!code) return false;
	const group = friendGroup(env, code);
	if ((await group.info())?.owner !== accountId) return false;
	const next = body?.rules === null ? undefined : parseJoinRulesText(body?.rules);
	if (body?.rules !== null && !next) return false;
	await group.setRules(stampJoinRules(await group.rules(), next, Date.now()));
	return true;
}

/** A group's members and requests to join, oldest first, for its owner. */
async function membersOf(
	env: FriendsEnv,
	group: DurableObjectStub<FriendGroup>
): Promise<GroupMembersResponse> {
	const [ids, asked, licenses] = await Promise.all([
		group.members(),
		group.requests(),
		group.licenses(Date.now())
	]);
	const [members, requests] = await Promise.all([
		describe(
			env,
			ids.map((id) => ({ id, at: 0 }))
		),
		describe(env, asked)
	]);
	return { members, requests, ...(licenses && { licenses }) };
}

/** Handles the group paths for `accountId`; undefined for any other path. */
export async function handleGroups(
	request: Request,
	env: FriendsEnv,
	path: string,
	accountId: string
): Promise<Response | undefined> {
	if (path !== GROUPS_API && !path.startsWith(`${GROUPS_API}/`)) return undefined;
	if (path === GROUPS_API && request.method === 'GET') {
		return json({ groups: await accountGroups(env, accountId) });
	}
	if (request.method !== 'POST') return fail(404, 'Not found');
	const body = await readBody(request);
	const polls = await handlePolls(env, path, accountId, body);
	if (polls) return polls;
	// A suspended account puts no words in front of other people: no new group, name or rules.
	const writes = [GROUP_CREATE_API, GROUP_RENAME_API, GROUP_SET_RULES_API];
	if (writes.includes(path) && (await isSuspended(env, accountId))) {
		return fail(403, 'Your account is suspended, so you can’t start or change groups.');
	}
	const refused = writes.includes(path) && refuseWords(body?.name, body?.rules);
	if (refused) return refused;
	const discord = await handleGroupDiscord(request, env, path, accountId, body);
	if (discord) return discord;
	switch (path) {
		case GROUP_CREATE_API:
			return json(await create(env, accountId, body));
		case GROUP_PREVIEW_API:
		case GROUP_JOIN_API:
			// Codes can't be tried one after another.
			if (env.FRIEND_LOOKUPS && !(await env.FRIEND_LOOKUPS.limit({ key: accountId })).success) {
				return fail(429, 'Too many attempts. Wait a minute, then try again.');
			}
			return json(
				path === GROUP_PREVIEW_API ? await preview(env, body) : await join(env, accountId, body)
			);
		case GROUP_RENAME_API: {
			const code = normaliseGroupCode(body?.code);
			const name = normaliseGroupName(body?.name);
			const group = code && friendGroup(env, code);
			if (!name || !group || (await group.info())?.owner !== accountId) {
				return fail(404, 'Not found');
			}
			await group.rename(name);
			await tellDiscord(env, [code]);
			return json({ groups: await accountGroups(env, accountId) });
		}
		case GROUP_SET_RULES_API:
			if (!(await setRules(env, accountId, body))) return fail(404, 'Not found');
			return json({ groups: await accountGroups(env, accountId) });
		case GROUP_LEAVE_API: {
			const code = normaliseGroupCode(body?.code);
			if (!code) return fail(404, 'Not found');
			await leave(env, accountId, code);
			return json({ groups: await accountGroups(env, accountId) });
		}
		case GROUP_DELETE_API: {
			const code = normaliseGroupCode(body?.code);
			if (!code || (await friendGroup(env, code).info())?.owner !== accountId) {
				return fail(404, 'Not found');
			}
			await eraseGroup(env, code);
			return json({ groups: await accountGroups(env, accountId) });
		}
		case GROUP_OWNER_API: {
			const code = normaliseGroupCode(body?.code);
			if (!code || typeof body?.id !== 'string') return fail(404, 'Not found');
			if (!(await friendGroup(env, code).handOver(accountId, body.id))) {
				return fail(404, 'Not found');
			}
			// Whoever runs the group's calls changed.
			await Promise.all([accountId, body.id].map((id) => lookAgainFor(env, id)));
			return json({ groups: await accountGroups(env, accountId) });
		}
		case GROUP_MEMBERS_API:
		case GROUP_REMOVE_API:
		case GROUP_LICENSE_API:
		case GROUP_APPROVE_API:
		case GROUP_DECLINE_API: {
			const code = normaliseGroupCode(body?.code);
			const group = code && friendGroup(env, code);
			if (!code || !group || (await group.info())?.owner !== accountId) {
				return fail(404, 'Not found');
			}
			const other = typeof body?.id === 'string' && body.id !== accountId ? body.id : undefined;
			if (path === GROUP_REMOVE_API && other) {
				await dropLicenses(env, code, [other]);
				await group.leave(other);
				await env.DATA?.leaveGroupChat(code, other);
				await unlistFromGroup(env, code, other);
				await leaveDiscord(env, code, other);
				await friendBook(env, other).dropGroup(code);
				await lookAgainFor(env, other);
			}
			// The owner may hold one too.
			if (path === GROUP_LICENSE_API && typeof body?.id === 'string') {
				const on = body.on === true;
				if (on && (await isSuspended(env, accountId))) {
					return fail(403, 'Your account is suspended, so you can’t give out licenses.');
				}
				const held = await holdLicense(env, code, body.id, on);
				if (held === 'full') return fail(409, 'All the licenses are given out.');
				if (!held) return fail(404, 'Not found');
			}
			// The asker's own list moves the group over when it next loads (accountGroups).
			if (path === GROUP_APPROVE_API && other) {
				if ((await group.answer(other, true, Date.now())) === 'full') {
					return fail(409, 'The group is full.');
				}
			}
			if (path === GROUP_DECLINE_API && other) await group.answer(other, false, Date.now());
			return json(await membersOf(env, group));
		}
		case GROUP_HAND_BACK_API: {
			const code = normaliseGroupCode(body?.code);
			if (!code || !(await holdLicense(env, code, accountId, false, 'holder'))) {
				return fail(404, 'Not found');
			}
			return json({ groups: await accountGroups(env, accountId) });
		}
		case GROUP_NOTIFY_API: {
			const code = normaliseGroupCode(body?.code);
			if (!code || typeof body?.notify !== 'boolean') return fail(404, 'Not found');
			if (!(await friendGroup(env, code).setNotify(accountId, body.notify))) {
				return fail(404, 'Not found');
			}
			return json({ groups: await accountGroups(env, accountId) });
		}
		case GROUP_ROOM_API: {
			const answer = await room(env, accountId, body);
			return answer ? json(answer) : fail(404, 'Not found');
		}
	}
	return fail(404, 'Not found');
}
