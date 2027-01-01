/**
 * Groups (plan F6; Trevor, 2026-10-31): "you can have several groups, there can be a group
 * join code ... I play at a board game cafe ... when starting a game, players just look to
 * that, instead of having to find the associated code", and "not everyone will go every
 * time, so we can't be too spammy". So a group is a name and a join code; a Storyteller
 * chooses, per room, to show their live game in a group, and members see it when they look.
 *
 * Groups apart from friends (plan M119; Trevor, 2026-12-18: "these groups can get approval
 * from individuals who create the group ... people can get notifications about games being
 * hosted, and get access to those games without needing special permissions. different from
 * the friend system"): a code asks to join and the group's owner approves; each member may
 * turn on notifications for a group, off until they do. Codes travel in request bodies, the
 * URL hash and a group page's path, never a query.
 */
import type { JoinRules, JoinRulesText } from '#lib/core/join-rules/join-rules.ts';
import type { HeldLicenses } from '#lib/core/payments/given-plan.ts';
import type { Poll } from '#lib/core/polls/polls.ts';
import type { FriendAccount } from '#lib/core/protocol/friends/friends-protocol.ts';
import { POLL_CHAT } from '#lib/core/protocol/reports/reports-protocol.ts';

/** Groups one account can be in, its own and those it asked to join included. */
export const MAX_GROUPS = 20;
/** Requests to join one group waiting for its owner. */
export const MAX_GROUP_REQUESTS = 100;
/** Members in one group: a cafe's regulars. */
export const MAX_GROUP_MEMBERS = 500;
/** Groups one account can start in a day. */
export const GROUPS_PER_DAY = 5;
export const MAX_GROUP_NAME = 60;
/** How long a room shows in a group without being shown again: one evening's game. */
export const GROUP_GAME_TTL_MS = 12 * 60 * 60 * 1000;

/** Letters and digits that can't be mistaken for each other when read aloud or off a wall. */
export const GROUP_CODE_ALPHABET = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const GROUP_CODE_LENGTH = 8;

/** A typed or scanned code as stored: capitals, no spaces or dashes; undefined if it can't be one. */
export function normaliseGroupCode(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const code = value.toUpperCase().replace(/[\s-]/g, '');
	if (code.length !== GROUP_CODE_LENGTH) return undefined;
	return [...code].every((c) => GROUP_CODE_ALPHABET.includes(c)) ? code : undefined;
}

/** A code shown to people: two halves, easier to read off a poster. */
export function formatGroupCode(code: string): string {
	const half = GROUP_CODE_LENGTH / 2;
	return `${code.slice(0, half)}-${code.slice(half)}`;
}

/** A name as stored: trimmed and cut to length; undefined when empty. */
export function normaliseGroupName(value: unknown): string | undefined {
	if (typeof value !== 'string') return undefined;
	const name = value.trim().replace(/\s+/g, ' ').slice(0, MAX_GROUP_NAME);
	return name || undefined;
}

/** Groups, in the menu under Social (plan M119). */
export const GROUPS_PATH = '/groups';

/** A link that opens Join a group with the code filled in, for a group's QR code. */
export function groupLink(origin: string, code: string): string {
	return `${origin}${GROUPS_PATH}#group=${code}`;
}

/** The code in a group link or its hash (`#group=…`); undefined for anything else. */
export function readGroupLink(text: string): string | undefined {
	let hash: string;
	try {
		const url = new URL(text.trim());
		if (url.pathname !== GROUPS_PATH) return undefined;
		hash = url.hash;
	} catch {
		hash = text.trim();
	}
	const match = /^#group=([^&]+)$/.exec(hash);
	return match ? normaliseGroupCode(match[1]) : undefined;
}

/** A live game shown in a group. */
export interface GroupGame {
	/** The room's code, for Join game. */
	room: string;
	title: string;
	storyteller: FriendAccount;
	at: number;
	/** Its Storyteller asked for more players a few minutes ago (plan M242). */
	needsPlayers?: true;
}

/** One group on the Groups page. */
export interface GroupSummary {
	code: string;
	name: string;
	/** Whether this account owns it, and so may approve, remove members or delete it. */
	owner: boolean;
	members: number;
	games: GroupGame[];
	/** Asked to join, and its owner hasn't answered: no games, members or code shown yet. */
	pending?: true;
	/** Requests to join waiting, for its owner. */
	requests?: number;
	/** Whether this account is notified when a game starts in it (off until turned on). */
	notify?: true;
	/** The rules its members accepted to join (core/join-rules), for its members; none if unset. */
	rules?: JoinRules;
	/** This account holds one of the group's Pro licenses, which last this long (null for good). */
	pro?: Pick<HeldLicenses, 'until'>;
	/** Where its games are posted on Discord; null for nowhere, missing where there is no bot. */
	discord?: GroupDiscord | null;
}

/** A group's Discord channel (plan M179), as its members see it. */
export interface GroupDiscord {
	server: string;
	/** None until the owner chooses one; nothing is posted before. */
	channel: string | null;
	/** Whether open games, and scheduled ones, are posted. */
	open: boolean;
	scheduled: boolean;
	/** Whether scheduled ones are also in the server's Events. */
	events: boolean;
	/** For the owner, who changes it. */
	settings?: {
		channelId: string | null;
		/** Discord refused the last post. */
		problem?: true;
		/** Discord said the bot may not add events. */
		eventsRefused?: true;
		/** This owner added the bot, so may choose among the server's channels; another adds it again. */
		mayChoose: boolean;
	};
}

/** `POST /api/friends/groups/discord/connect`: Discord's page, where the bot is added. */
export interface GroupDiscordPage {
	url: string;
}

/** `POST /api/friends/groups/discord/channels`: those the bot can post in. */
export interface GroupDiscordChannels {
	channels: { id: string; name: string }[];
}

/** `POST /api/friends/groups/set-rules`: the owner's rules, or `null` for none. */
export interface GroupSetRulesRequest {
	code: string;
	rules: JoinRulesText | null;
}

/** What anyone holding a group's code sees before asking to join it. */
export interface GroupPreview {
	name: string;
	/** The owner's username; left out when they have none. */
	owner?: string;
	members: number;
	/** The rules to accept to join; none if unset. */
	rules?: JoinRules;
}

/** `POST /api/friends/groups/preview`. */
export type GroupPreviewResponse =
	{ ok: true; group: GroupPreview } | { ok: false; reason: 'not-found' };

/** `GET /api/friends/groups`. */
export interface GroupsResponse {
	groups: GroupSummary[];
}

/** `GET /api/friends/groups` with an API key: what a script needs to schedule games in them. */
export type KeyedGroup = Pick<GroupSummary, 'code' | 'name' | 'owner' | 'members'>;
export interface KeyedGroups {
	groups: KeyedGroup[];
}

/**
 * Why asking to join or starting a group didn't happen. `rules`: the group's rules aren't the
 * ones the asker accepted (they changed, or weren't read), so they are shown again.
 */
export type GroupRefusal = 'not-found' | 'full' | 'limit' | 'unavailable' | 'rules';

/**
 * `POST /api/friends/groups/join` and `/create`: the account's groups after the change. Turned
 * away for `rules`, the answer holds the group's name and its rules, to read and accept.
 */
export type GroupChangeResponse =
	| ({ ok: true; code: string } & GroupsResponse)
	| { ok: false; reason: GroupRefusal; group?: { name: string; rules: JoinRules } };

/**
 * `POST /api/friends/groups/members`, `/remove`, `/approve`, `/decline` and `/license`: the
 * group's members and the requests to join it, oldest first, for its owner.
 */
export interface GroupMembersResponse {
	members: FriendAccount[];
	requests: FriendAccount[];
	/** The free Pro licenses an admin gave the group; absent with none. */
	licenses?: HeldLicenses;
}

/** `POST /api/friends/groups/room`: which of the Storyteller's groups show this room. */
export interface GroupRoomRequest {
	room: string;
	/** The group to change, and whether the room shows in it; leave out to only ask. */
	group?: string;
	show?: boolean;
	title?: string;
}

export interface GroupRoomResponse {
	shown: string[];
}

/** A group's poll, with who posted it. */
export interface GroupPoll extends Poll {
	by?: FriendAccount;
	/** This account may end it and delete it: it posted it, or owns the group. */
	mayEnd?: true;
}

/** Every polls path answers with the group's polls as they are now, open ones first. */
export interface GroupPollsResponse {
	polls: GroupPoll[];
}

export const GROUPS_API = '/api/friends/groups';
export const GROUP_CREATE_API = `${GROUPS_API}/create`;
export const GROUP_JOIN_API = `${GROUPS_API}/join`;
/** `{ code }`: who is behind a code, shown before asking to join. */
export const GROUP_PREVIEW_API = `${GROUPS_API}/preview`;
/** `{ code, name }`: its owner gives it another name. */
export const GROUP_RENAME_API = `${GROUPS_API}/rename`;
/** `{ code }`: leaves it; an owner's group goes to the member in it longest. */
export const GROUP_LEAVE_API = `${GROUPS_API}/leave`;
/** `{ code }`: its owner deletes it for everyone. */
export const GROUP_DELETE_API = `${GROUPS_API}/delete`;
/** `{ code, id }`: its owner makes that member the owner, and stays in it. */
export const GROUP_OWNER_API = `${GROUPS_API}/owner`;
export const GROUP_MEMBERS_API = `${GROUPS_API}/members`;
export const GROUP_REMOVE_API = `${GROUPS_API}/remove`;
export const GROUP_ROOM_API = `${GROUPS_API}/room`;
export const GROUP_APPROVE_API = `${GROUPS_API}/approve`;
export const GROUP_DECLINE_API = `${GROUPS_API}/decline`;
/** `{ code, id, on }`: its owner gives a member one of its Pro licenses, or takes it back. */
export const GROUP_LICENSE_API = `${GROUPS_API}/license`;
/** `{ code }`: a member hands back the Pro license they hold, answered with their groups. */
export const GROUP_HAND_BACK_API = `${GROUPS_API}/hand-back`;
export const GROUP_SET_RULES_API = `${GROUPS_API}/set-rules`;
/** `{ code, notify }`: this account's notifications for one group, answered with its groups. */
export const GROUP_NOTIFY_API = `${GROUPS_API}/notify`;
/** `{ code }`: its owner goes to Discord to add the bot to a server (plan M179). */
export const GROUP_DISCORD_CONNECT_API = `${GROUPS_API}/discord/connect`;
/**
 * Where Discord sends them back to. `DISCORD_BACK` is the hash that then opens the group's page at
 * its Discord settings, and `DISCORD_FAILED` that of a try that failed.
 */
export const DISCORD_RETURN_PATH = '/api/discord/added';
export const DISCORD_BACK = '#discord';
export const DISCORD_FAILED = '#discord-failed';
/** Where Discord sends the bot's commands, signed (worker/discord/commands.ts). */
export const DISCORD_COMMANDS_PATH = '/api/discord/commands';
/** `{ code }`: the channels its owner may choose. */
export const GROUP_DISCORD_CHANNELS_API = `${GROUPS_API}/discord/channels`;
/** `{ code, channel?, open?, scheduled? }`: the owner's choices, answered with their groups. */
export const GROUP_DISCORD_SET_API = `${GROUPS_API}/discord/set`;
/** `{ code }`: stops posting, and deletes the posts of games still on. */
export const GROUP_DISCORD_DISCONNECT_API = `${GROUPS_API}/discord/disconnect`;
/** `{ code }`: a group's polls (core/polls), for its members. */
export const GROUP_POLLS_API = `${GROUPS_API}/polls`;
/** `{ code, draft }`: posts one (`PollDraft`). */
export const GROUP_POLL_POST_API = `${GROUP_POLLS_API}/post`;
/** `{ code, poll, answer, on }`: picks an answer by its place, or takes the pick back. */
export const GROUP_POLL_PICK_API = `${GROUP_POLLS_API}/pick`;
/** `{ code, poll }`: ends one. */
export const GROUP_POLL_END_API = `${GROUP_POLLS_API}/end`;
/** `{ code, poll }`: deletes one, with everyone's picks. */
export const GROUP_POLL_DELETE_API = `${GROUP_POLLS_API}/delete`;

/** A poll as a report names it (`MessageRef.chat`), its number in place of the line. */
export const pollChat = (code: string): string => `${POLL_CHAT}${code}`;
/** The group and poll a report is about; undefined when it is about a message. */
export function reportedPoll(
	chat: string,
	line: string
): { code: string; poll: number } | undefined {
	if (!chat.startsWith(POLL_CHAT) || !/^\d{1,15}$/.test(line)) return undefined;
	const code = normaliseGroupCode(chat.slice(POLL_CHAT.length));
	return code ? { code, poll: Number(line) } : undefined;
}
