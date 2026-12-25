/** The sample account's friends: who they are, and what each tap does to the lists. */
import type { FriendScriptsResponse } from '#lib/core/protocol/friends/friend-scripts-protocol.ts';
import type {
	FriendAccount,
	FriendAction,
	FriendsResponse
} from '#lib/core/protocol/friends/friends-protocol.ts';
import { ago, DAY, friend, HOUR, idOf } from './sample-people.ts';

let data: FriendsResponse = {
	friends: [friend('Ana', 60 * DAY), friend('Ben', 41 * DAY), friend('Cat', 20 * DAY)],
	incoming: [friend('Eve', 3 * HOUR)],
	outgoing: [friend('Gus', DAY)],
	blocked: [],
	findable: true,
	showPresence: true,
	recent: [
		{ ...friend('Dev', DAY), name: 'Dev', games: 3, state: 'add' },
		{ ...friend('Hal', 8 * DAY), name: 'Hal', games: 1, state: 'add' }
	],
	invites: [],
	presence: {
		[idOf('Ana')]: { inGame: true },
		[idOf('Ben')]: { lastSeen: ago(HOUR) },
		[idOf('Cat')]: { lastSeen: ago(2 * DAY) }
	},
	looks: {
		[idOf('Ana')]: { frame: 'vines', tagline: 'Always trust the quiet one.' },
		[idOf('Ben')]: { frame: 'studded', pronouns: 'he/him' },
		[idOf('Cat')]: { frame: 'candle' }
	},
	counts: { scripts: 0, groupRequests: 0 }
};

export const sampleFriends = (): FriendsResponse => data;

export const SAMPLE_SCRIPTS: FriendScriptsResponse = { inbox: [], published: [] };

const LISTS = ['friends', 'incoming', 'outgoing', 'blocked'] as const;
type List = (typeof LISTS)[number];

const GOES_TO: Record<FriendAction, List | undefined> = {
	accept: 'friends',
	decline: undefined,
	cancel: undefined,
	remove: undefined,
	block: 'blocked',
	unblock: undefined
};

/** Takes `one` off every list, and puts them on `list` when there is one. */
function move(one: FriendAccount, list: List | undefined): void {
	const next = { ...data };
	for (const each of LISTS) next[each] = data[each].filter((other) => other.id !== one.id);
	if (list) next[list] = [{ ...one, at: Date.now() }, ...next[list]];
	const state = list === 'outgoing' ? 'requested' : list === 'friends' ? 'friends' : 'add';
	next.recent = data.recent
		?.filter((other) => other.id !== one.id || list !== 'blocked')
		.map((other) => (other.id === one.id ? { ...other, state } : other));
	data = next;
}

const find = (id: string): FriendAccount | undefined =>
	[...LISTS.flatMap((list) => data[list]), ...(data.recent ?? [])].find((other) => other.id === id);

/** What Accept, Decline, Remove, Block and the rest do, by account id. */
export function actOnFriend(action: FriendAction, id: string): FriendsResponse {
	const one = find(id);
	if (one)
		move({ id: one.id, username: one.username, icon: one.icon, at: one.at }, GOES_TO[action]);
	return data;
}

/** Add friend on Recent players: whether they can be asked, or, with `send`, asks them. */
export function askRecent(
	id: string,
	send: boolean
): 'add' | 'requested' | 'friends' | 'unavailable' {
	if (send) {
		const one = find(id);
		if (one) move({ id: one.id, username: one.username, icon: one.icon, at: one.at }, 'outgoing');
	}
	const state = data.recent?.find((other) => other.id === id)?.state;
	return state === 'self' || !state ? 'unavailable' : state;
}

export function setFriendsSetting(
	setting: Partial<Pick<FriendsResponse, 'showPresence' | 'findable'>>
): FriendsResponse {
	data = { ...data, ...setting };
	return data;
}
