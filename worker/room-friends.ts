/**
 * A live room's friends settings, kept beside the room (worker/room.ts): who is in it for
 * Invite friends (plan F4), whether friends may join without an invite (F5) and the groups
 * it shows in (F6). Only the room's own Storyteller reads or changes them; friends and
 * groups see only `RoomFriendsView`.
 */
import { NEED_PLAYERS_MS } from '../src/lib/core/protocol/friends/friends-protocol.ts';
import { hostedAccounts, presentAccounts } from './room-accounts.ts';

/**
 * One change from the Storyteller: friends joining on or off, one group shown or not, or asking
 * for more players at `asked` (plan M242).
 */
export type RoomFriendsChange =
	{ friendsJoin: boolean } | { group: string; show: boolean } | { asked: number };

export interface RoomFriends {
	/** Every account in the room, the Storyteller's included. */
	accounts: string[];
	/** The accounts with a player's phone in the room now, for Room transfer (plan F14). */
	present: string[];
	friendsJoin: boolean;
	groups: string[];
	/** The room asked for players too recently to ask again. */
	soon?: true;
}

export interface RoomFriendsView {
	friendsJoin: boolean;
	groups: string[];
}

const FRIENDS_JOIN = 'friendsJoin';
const GROUPS = 'groups';
const ASKED = 'asked';

export async function roomFriendsView(ctx: DurableObjectState): Promise<RoomFriendsView> {
	return {
		friendsJoin: (await ctx.storage.get<boolean>(FRIENDS_JOIN)) === true,
		groups: (await ctx.storage.get<string[]>(GROUPS)) ?? []
	};
}

/** The settings, after `change`; undefined unless `requester` is the room's Storyteller. */
export async function roomFriends(
	ctx: DurableObjectState,
	requester: string,
	change?: RoomFriendsChange
): Promise<RoomFriends | undefined> {
	const accounts = await hostedAccounts(ctx, requester);
	if (!accounts) return undefined;
	if (change && 'friendsJoin' in change) await ctx.storage.put(FRIENDS_JOIN, change.friendsJoin);
	if (change && 'group' in change) {
		const shown = new Set((await ctx.storage.get<string[]>(GROUPS)) ?? []);
		if (change.show) shown.add(change.group);
		else shown.delete(change.group);
		await ctx.storage.put(GROUPS, [...shown]);
	}
	let soon = false;
	if (change && 'asked' in change) {
		const before = await ctx.storage.get<number>(ASKED);
		soon = before !== undefined && change.asked - before < NEED_PLAYERS_MS;
		if (!soon) await ctx.storage.put(ASKED, change.asked);
	}
	return {
		accounts,
		present: presentAccounts(ctx),
		...(await roomFriendsView(ctx)),
		...(soon ? { soon: true as const } : {})
	};
}
