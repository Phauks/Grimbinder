/**
 * Friends (plan F1): what the app and the Worker (`worker/friends/`) send each other.
 *
 * A friendship is mutual: one account asks by the other's exact username, and the other
 * accepts. Each account's own `FriendBook` object keeps its side of every link, so nothing
 * about an account is listed anywhere it can be browsed. Design:
 * https://claude.ai/artifact/8ahBpAozQZ3UUpxVQ5QVoT (Trevor approved it 2026-10-29).
 */

import type { ProfileLook } from '#lib/core/profile/look.ts';

/** At most this many friends per account. */
export const MAX_FRIENDS = 200;
/** Requests waiting for an answer, either way. Older ones are dropped. */
export const MAX_PENDING = 100;
/** Requests one account may send in a day (Trevor approved the plan's limit, 2026-10-29). */
export const REQUESTS_PER_DAY = 20;
/** A request nobody answered is gone after this long. */
export const REQUEST_TTL_MS = 30 * 24 * 60 * 60 * 1000;
export const DAY_MS = 24 * 60 * 60 * 1000;
/** Invites one account may send in a day (the plan's limit, approved 2026-10-29). */
export const INVITES_PER_DAY = 50;
/** An invite is gone after this long, or once its room has closed. */
export const INVITE_TTL_MS = 12 * 60 * 60 * 1000;
/** Invites kept waiting per account, newest first. */
export const MAX_INVITES = 50;
/** The longest game title an invite carries. */
export const MAX_INVITE_TITLE = 100;

/** Recent players kept per account, newest game first (plan F3). */
export const MAX_RECENT = 50;

/** Another account as the app shows it: never its email. */
export interface FriendAccount {
	id: string;
	/** Null when the account has no username. */
	username: string | null;
	/** Its profile icon (an official character's id), or null for the default. */
	icon: string | null;
	/** When the friendship, request or block began. */
	at: number;
}

/** Who a row's avatar is of; a list that knows no id shows no friend's own picture. */
export type RowPerson = Pick<FriendAccount, 'username' | 'icon'> & { id?: string };

/** `GET /api/friends`: everything on the signed-in account's Friends page. */
export interface FriendsResponse {
	friends: FriendAccount[];
	/** Requests to this account, newest first. */
	incoming: FriendAccount[];
	/** Requests from this account, newest first. */
	outgoing: FriendAccount[];
	blocked: FriendAccount[];
	/** Whether others can find this account by its username. */
	findable: boolean;
	/** Signed-in people this account played a game with (plan F3); missing from older Workers. */
	recent?: RecentPlayer[];
	/** Friends' invites to their live games (plan F4), newest first; missing from older Workers. */
	invites?: FriendInvite[];
	/** What each friend lets friends see (plan F5), by account id; missing from older Workers. */
	presence?: Record<string, FriendPresence>;
	/** Each friend's picture, laurel and words, by account id; missing from older Workers. */
	looks?: Record<string, ProfileLook>;
	/** Whether this account shows friends its own presence (on unless turned off). */
	showPresence?: boolean;
	/** What waits on lists that load with their own pages; missing from older Workers. */
	counts?: WaitingCounts;
}

/** How much waits for this account beside its requests and invites, for the menu's counts. */
export interface WaitingCounts {
	/** Scripts friends sent, not yet dismissed (plan F9). */
	scripts: number;
	/** Requests to join the groups it owns (plan M119). */
	groupRequests: number;
}

/**
 * A friend's presence (plan F5): when they were last on, to the hour, whether they're in a
 * live game, and that room's code when its Storyteller lets friends join without an invite.
 * Empty when they turned presence off.
 */
export interface FriendPresence {
	lastSeen?: number;
	inGame?: boolean;
	join?: string;
}

/** A friend's invite to the live room they run (plan F4). */
export interface FriendInvite {
	id: number;
	from: FriendAccount;
	/** The room's six-digit code, which Join opens. */
	code: string;
	/** The game's script name, as the Storyteller's Share showed it. */
	title: string;
	at: number;
}

/**
 * Someone this account played a finished game with (plan F3): both were signed in, in that
 * room. `at` is when their last game together ended; `name` is what they were called in it.
 */
export interface RecentPlayer extends FriendAccount {
	name?: string;
	games: number;
	/** Whether they can be added now: as a seat's Add friend answers. */
	state: SeatFriendState;
}

/**
 * What became of a request sent by username. `sent` also covers someone who blocked the
 * sender, so a block can't be found out by asking.
 */
export type RequestOutcome = 'sent' | 'friends';

/** Why a request by username was refused. */
export type RequestRefusal =
	'not-found' | 'self' | 'already' | 'blocked' | 'no-username' | 'limit' | 'full';

/** `POST /api/friends/requests` answer. */
export type RequestResponse =
	| { ok: true; outcome: RequestOutcome; friends: FriendsResponse }
	| { ok: false; reason: RequestRefusal };

/**
 * The actions on another account already on the Friends page, by its id: `POST {id}`. Block also
 * takes `{username}`, for someone whose profile is open (Trevor, 2026-12-22: "Block anyone you
 * meet").
 */
export const FRIEND_ACTIONS = [
	'accept',
	'decline',
	'cancel',
	'remove',
	'block',
	'unblock'
] as const;
export type FriendAction = (typeof FRIEND_ACTIONS)[number];

export function isFriendAction(value: string): value is FriendAction {
	return (FRIEND_ACTIONS as readonly string[]).includes(value);
}

/** What a key may do with a waiting request. */
export const REQUEST_ANSWERS = ['accept', 'decline', 'cancel'] as const;
export type RequestAnswer = (typeof REQUEST_ANSWERS)[number];
export const isRequestAnswer = (value: unknown): value is RequestAnswer =>
	(REQUEST_ANSWERS as readonly unknown[]).includes(value);

/** What a key reads and sends about friends (worker/friends/keys.ts), all by username. */
export interface KeyedFriends {
	friends: string[];
}
export interface KeyedRequests {
	/** Waiting for this account's answer, newest first. */
	received: string[];
	/** Waiting for theirs. */
	sent: string[];
}
export interface KeyedAsked {
	ok: true;
	outcome: RequestOutcome;
}
export interface KeyedAnswer {
	username: string;
	answer: RequestAnswer;
}

/** The API's paths. */
export const FRIENDS_API = '/api/friends';
export const FRIEND_REQUESTS_API = `${FRIENDS_API}/requests`;
export const FRIEND_SETTINGS_API = `${FRIENDS_API}/settings`;
/** Answering or taking back a request, and ending a friendship, by username: with a key only. */
export const FRIEND_ANSWER_API = `${FRIEND_REQUESTS_API}/answer`;
export const FRIEND_REMOVE_API = `${FRIENDS_API}/remove`;
export const friendActionApi = (action: FriendAction) => `${FRIENDS_API}/${action}`;
/** A player in a live room, by seat (plan F2): `POST` with `SeatFriendRequest`. */
export const FRIEND_SEAT_API = `${FRIENDS_API}/seat`;
/** Who in a live room this account blocks, and blocking one of them: `POST` with `RoomBlocksRequest`. */
export const FRIEND_ROOM_BLOCKS_API = `${FRIENDS_API}/room-blocks`;
/**
 * Inviting friends to the room this account runs (plan F4): `POST` with `InviteRequest`.
 * The room code goes in the body, never the URL.
 */
export const FRIEND_INVITE_API = `${FRIENDS_API}/invite`;
/**
 * Asking for more players for the room this account runs (plan M242): `POST` with `AskRequest`,
 * answered with `AskResponse`. The room code goes in the body, never the URL.
 */
export const FRIEND_ASK_API = `${FRIENDS_API}/ask`;
/** How long a group shows that a game needs players, and how soon a room may ask again. */
export const NEED_PLAYERS_MS = 10 * 60 * 1000;
export interface AskRequest {
	code: string;
	/** The game's name, empty before one is chosen. */
	title: string;
	/** Invite every friend who isn't in the room. */
	friends: boolean;
	/** Codes of the account's groups to show the room in. */
	groups: string[];
}
/** `soon`: the room asked within the last `NEED_PLAYERS_MS`. */
export type AskResponse = { ok: true } | { ok: false; reason: 'unavailable' | 'soon' };
/** Turns presence on or off: `PUT {show}`. */
export const FRIEND_PRESENCE_API = `${FRIENDS_API}/presence`;
/** A friend's picture, `GET`; `rev` changes with the picture. */
export const friendPictureApi = (id: string, rev: number) =>
	`${FRIENDS_API}/picture/${encodeURIComponent(id)}/${rev}`;
export function parseFriendPicturePath(path: string): { id: string; rev: number } | undefined {
	const match = /^\/api\/friends\/picture\/([\w-]{1,100})\/(\d{1,12})$/.exec(path);
	return match ? { id: match[1], rev: Number(match[2]) } : undefined;
}
/**
 * Whether friends of the room's people may join it without an invite (plan F5): `POST
 * {code, open?}` by the room's Storyteller; answers `{open}`.
 */
export const FRIEND_ROOM_API = `${FRIENDS_API}/room`;
/** A room counts as someone's live game for this long after they last connected to it. */
export const PRESENCE_TTL_MS = 12 * 60 * 60 * 1000;

/**
 * Game invite notifications on this device (plan F8): `PUT {on: true, address}` turns them on,
 * `PUT {on: false, endpoint}` off, and `POST {endpoint}` asks whether they are on. Each answers
 * `InvitePushState`. The push address goes in the body, never the URL.
 */
export const FRIEND_PUSH_API = `${FRIENDS_API}/push`;

/**
 * What a device is notified of with the app closed: friends' game invites (plan F8), new games
 * in the account's groups (plan M119), new messages, news of the scheduled games it goes to
 * (plan M171), public games that suit its game alerts (plan M173), or a question about a ruling
 * (plan M159). Each kind keeps its own devices.
 */
export const PUSH_KINDS = [
	'invites',
	'groups',
	'messages',
	'scheduled',
	'alerts',
	'rulings'
] as const;
export type PushKind = (typeof PUSH_KINDS)[number];

/** Whether this device gets invite notifications, and when an invite was last pushed to it. */
export interface InvitePushState {
	on: boolean;
	pushedAt?: number;
}

/** Declines an invite: `POST {id}`. */
export const FRIEND_INVITE_DISMISS_API = `${FRIENDS_API}/invites/dismiss`;

/** Without `id`, asks which friends are already in the room; with it, invites that friend. */
export interface InviteRequest {
	code: string;
	title: string;
	id?: string;
}

/**
 * The answer: `here` lists friends already in the room; `outcome` says what became of one
 * invite. `unavailable` covers a room this account doesn't run and someone no longer a friend.
 */
export interface InviteResponse {
	here: string[];
	/**
	 * Friends with a phone in the room now, when no one is invited (plan F14: Room transfer's
	 * list); missing from older Workers.
	 */
	present?: string[];
	outcome?: 'sent' | 'here' | 'unavailable' | 'limit';
}

/** Someone from Recent players, by id (plan F3): `POST` with `RecentFriendRequest`. */
export const FRIEND_RECENT_API = `${FRIENDS_API}/recent`;

/**
 * `POST /api/friends/seat`: a player by the seat they sit in, or the room's Storyteller
 * (Trevor, 2026-10-30, from Game info); `send` asks them, else only looks.
 */
export type SeatFriendTarget = ({ seatId: string } | { storyteller: true }) & { code: string };
export type SeatFriendRequest = SeatFriendTarget & {
	send?: boolean;
	/** Blocks them instead, when they could be asked (Trevor, 2026-12-22: "Block anyone you meet"). */
	block?: boolean;
};
/** `POST /api/friends/recent`: someone on Recent players, answered as a seat is. */
export type RecentFriendTarget = { recent: string };
export type RecentFriendRequest = RecentFriendTarget & { send?: boolean };
/** Whoever an Add friend button asks: a seat, the Storyteller, or a recent player. */
/** With `speaker` (a speaker id in the room's call), blocks or unblocks them first. */
export interface RoomBlocksRequest {
	code: string;
	speaker?: string;
	block?: boolean;
}

/**
 * The speakers this account blocks. Someone it couldn't block (a guest, or someone who can't be
 * found by username) isn't among them, and nothing says which it was.
 */
export interface RoomBlocksResponse {
	blocked: string[];
}

export type FriendTarget = SeatFriendTarget | RecentFriendTarget;

/**
 * Whether the player in a seat can be added: `unavailable` when they aren't signed in, can't
 * be found, or anything else stops it (never which); `self` for the asker's own seat.
 */
export type SeatFriendState = 'unavailable' | 'self' | 'add' | 'requested' | 'friends';

export interface SeatFriendResponse {
	state: SeatFriendState;
	/** Why a `send` was refused. */
	refused?: RequestRefusal;
}

/**
 * A link that opens Add friend with this username filled in, for a friend QR code (Trevor,
 * 2026-10-29). The name is in the hash, which never reaches the server's logs.
 */
export function friendLink(origin: string, username: string): string {
	return `${origin}/friends#friend=${encodeURIComponent(username)}`;
}

/** The username in a friend link or its hash (`#friend=…`), as typed; undefined for anything else. */
export function readFriendLink(text: string): string | undefined {
	let hash: string;
	try {
		const url = new URL(text.trim());
		if (url.pathname !== '/friends') return undefined;
		hash = url.hash;
	} catch {
		hash = text.trim();
	}
	const match = /^#friend=([^&]+)$/.exec(hash);
	if (!match) return undefined;
	try {
		return decodeURIComponent(match[1]);
	} catch {
		return undefined;
	}
}
