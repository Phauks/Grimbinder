/**
 * What the server would answer the sample account of the Features page's frame
 * (`inSampleFrame`). Every call to the signed-in API ends here: the samples answer what they
 * have, the Workshop's own lists are read as they are, and anything else is refused, so nothing
 * tried on the page reaches the server or the account signed in on this device.
 */
import { EVENTS_API } from '#lib/core/events/events.ts';
import { t } from '#lib/i18n/locale.svelte.ts';
import { PROMO_LOOK_API, PROMO_USE_API } from '#lib/core/promo/promo.ts';
import { FORUM_LIST_API, FORUM_POSTS_API, FORUM_RULES_API } from '#lib/core/forum/forum.ts';
import {
	SCHEDULE_API,
	SCHEDULE_GROUP_API,
	SCHEDULE_PUBLIC_API
} from '#lib/core/schedule/schedule.ts';
import type { RatingProgress } from '#lib/core/feedback/storyteller-rating.ts';
import { WORKSHOP_FOLLOWS_API, type FollowedItems } from '#lib/core/workshop/workshop-follows.ts';
import { WORKSHOP_MINE_API, type WorkshopMine } from '#lib/core/workshop/workshop.ts';
import { AccountApiError } from '#lib/features/account/account-api.ts';
import {
	STORYTELLER_RATING_API,
	type SessionInfo
} from '#lib/core/protocol/account/account-protocol.ts';
import {
	FRIEND_SCRIPTS_API,
	PROFILES_API,
	type ProfileResponse
} from '#lib/core/protocol/friends/friend-scripts-protocol.ts';
import {
	FRIEND_PRESENCE_API,
	FRIEND_RECENT_API,
	FRIEND_SETTINGS_API,
	FRIENDS_API,
	isFriendAction,
	type SeatFriendResponse
} from '#lib/core/protocol/friends/friends-protocol.ts';
import {
	GROUP_MEMBERS_API,
	GROUP_NOTIFY_API,
	GROUP_POLL_PICK_API,
	GROUP_POLLS_API,
	GROUPS_API
} from '#lib/core/protocol/groups/groups-protocol.ts';
import {
	isMessageAction,
	MESSAGES_API,
	VOICE_JOIN_API,
	VOICE_NOW_API
} from '#lib/core/protocol/messages/messages-protocol.ts';
import {
	actOnFriend,
	askRecent,
	SAMPLE_SCRIPTS,
	sampleFriends,
	setFriendsSetting
} from './sample-friends.ts';
import { acceptSampleRules, sampleForumList, samplePost, startSamplePost } from './sample-forum.ts';
import {
	notifySampleGroup,
	pickSample,
	SAMPLE_MEMBERS,
	sampleGroups,
	samplePolls
} from './sample-groups.ts';
import { SAMPLE_PROMO, SAMPLE_PROMO_USED } from './sample-codes.ts';
import { actOnMessages, sampleChannels, sampleChats } from './sample-messages.ts';
import { SAMPLE_ACCOUNTS, SAMPLE_USER } from './sample-people.ts';

/** The call goes to the server after all. */
export const PASS = Symbol('pass');

const SESSION: SessionInfo = { user: SAMPLE_USER, delivery: 'unavailable', others: 1 };
const NO_ITEMS: WorkshopMine = {
	published: [],
	shared: [],
	given: [],
	favourites: [],
	teams: [],
	invitations: [],
	betas: {},
	collaborators: {},
	credited: {}
};

type Body = Record<string, unknown>;

/** Every path the samples answer whole, by method and path. */
const ANSWERS: Record<string, (body: Body) => unknown> = {
	'GET /api/auth/session': () => SESSION,
	'GET /api/auth/accounts': () => SAMPLE_ACCOUNTS,
	'GET /api/account/sessions': () => ({ sessions: [] }),
	'GET /api/account/keys': () => ({ keys: [] }),
	[`GET ${STORYTELLER_RATING_API}`]: (): RatingProgress => ({ ratings: 6, players: 4, games: 3 }),
	[`GET ${WORKSHOP_MINE_API}`]: () => NO_ITEMS,
	[`GET ${WORKSHOP_FOLLOWS_API}`]: (): FollowedItems => ({ items: [] }),
	[`GET ${SCHEDULE_API}`]: () => ({ games: [] }),
	[`POST ${SCHEDULE_GROUP_API}`]: () => ({ games: [] }),
	[`GET ${FRIENDS_API}`]: sampleFriends,
	[`GET ${FRIEND_SCRIPTS_API}`]: () => SAMPLE_SCRIPTS,
	[`PUT ${FRIEND_PRESENCE_API}`]: ({ show }) => setFriendsSetting({ showPresence: !!show }),
	[`PUT ${FRIEND_SETTINGS_API}`]: ({ findable }) => setFriendsSetting({ findable: !!findable }),
	[`POST ${FRIEND_RECENT_API}`]: ({ recent, send }): SeatFriendResponse => ({
		state: askRecent(String(recent), !!send)
	}),
	[`GET ${GROUPS_API}`]: sampleGroups,
	[`POST ${GROUP_MEMBERS_API}`]: () => SAMPLE_MEMBERS,
	[`POST ${GROUP_NOTIFY_API}`]: ({ notify }) => notifySampleGroup(!!notify),
	[`POST ${GROUP_POLLS_API}`]: samplePolls,
	[`POST ${GROUP_POLL_PICK_API}`]: ({ answer, on }) => pickSample(Number(answer), !!on),
	[`GET ${MESSAGES_API}`]: sampleChats,
	[`POST ${VOICE_NOW_API}`]: sampleChannels,
	// Not as a 404, which would say that the channel is gone.
	[`POST ${VOICE_JOIN_API}`]: () => {
		throw new AccountApiError(t('showcase.sampleOnly'), 403);
	},
	[`POST ${PROMO_LOOK_API}`]: () => SAMPLE_PROMO,
	[`POST ${PROMO_USE_API}`]: () => SAMPLE_PROMO_USED,
	[`POST ${FORUM_LIST_API}`]: sampleForumList,
	[`POST ${FORUM_RULES_API}`]: acceptSampleRules,
	[`POST ${FORUM_POSTS_API}`]: startSamplePost
};

const lastPart = (path: string, under: string): string | undefined =>
	path.startsWith(`${under}/`) ? path.slice(under.length + 1) : undefined;

/** A path that names an action or a person. */
function byName(path: string, method: string, body: Body): unknown {
	if (lastPart(path, FORUM_POSTS_API)) return samplePost(path, method, body);
	if (method === 'GET') {
		const username = lastPart(path, PROFILES_API);
		return (
			username &&
			({
				username: decodeURIComponent(username),
				icon: null,
				scripts: []
			} satisfies ProfileResponse)
		);
	}
	const friendAction = lastPart(path, FRIENDS_API);
	if (friendAction && isFriendAction(friendAction))
		return typeof body.id === 'string' ? actOnFriend(friendAction, body.id) : undefined;
	const action = lastPart(path, MESSAGES_API);
	return action && isMessageAction(action) ? actOnMessages(action, body) : undefined;
}

/** Lists anyone may read, the same signed out. */
const isPublic = (path: string, method: string): boolean =>
	method === 'GET' &&
	(path.startsWith('/api/workshop') || path === SCHEDULE_PUBLIC_API || path === EVENTS_API);

/** The samples' answer, `PASS` for what the server may answer, or a refusal, thrown. */
export function answerSample(path: string, method = 'GET', body?: unknown): unknown {
	const asked = (body ?? {}) as Body;
	const answer = ANSWERS[`${method} ${path}`]?.(asked) ?? byName(path, method, asked);
	if (answer) return answer;
	if (isPublic(path, method)) return PASS;
	throw new AccountApiError(t('showcase.sampleOnly'), 404);
}
