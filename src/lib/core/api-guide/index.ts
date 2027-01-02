/**
 * The API other people's apps, scripts and sites may use, call by call (plan M208), for the API
 * page and its download, and what `/api/v1/` serves (worker/api-version.ts). A new call for other
 * people's scripts gets an entry here; `api-guide.test.ts` fails for a permission no call uses.
 */
import { ADMIN_CALLS } from './admin.ts';
import { EVENT_PICTURE_CALL, EVENTS_CALL, SUGGEST_CALL, TAKE_BACK_CALL } from './events.ts';
import type { ApiCall, ApiCallGroup } from './guide.ts';
import {
	ANSWER_CALL,
	ASK_CALL,
	FRIENDS_CALL,
	PROFILE_CALL,
	REMOVE_CALL,
	REQUESTS_CALL
} from './friends.ts';
import { FEEDBACK_CALL, HISTORY_CALL } from './history.ts';
import { ISSUE_CALL, ISSUE_STATE_CALL, OPEN_ISSUE_CALL, REPLY_CALL } from './issues.ts';
import {
	FILE_READ_CALL,
	FILE_WRITE_CALL,
	LIBRARY_READ_CALL,
	LIBRARY_WRITE_CALL
} from './library.ts';
import { KEY_CALL, NEWS_CALL, NEWS_FILE_CALL, OPEN_GAMES_CALL } from './open.ts';
import {
	PROFILE_READ_CALL,
	PROFILE_WRITE_CALL,
	SETTINGS_READ_CALL,
	SETTINGS_WRITE_CALL
} from './profile.ts';
import {
	ANSWER_GAME_CALL,
	CANCEL_GAME_CALL,
	CHANGE_GAME_CALL,
	GOING_CALL,
	GROUP_SCHEDULE_CALL,
	GROUPS_CALL,
	PUBLIC_SCHEDULE_CALL,
	SCHEDULE_CALL,
	SCHEDULED_CALL,
	YOUR_GAMES_CALL
} from './scheduled.ts';
import {
	AI_CALL,
	FAVOURITE_CALL,
	FILE_CALL,
	ITEM_CALL,
	LIST_CALL,
	MINE_CALL,
	NUMBERS_CALL,
	PICTURE_CALL,
	PUBLISH_CALL,
	RELEASE_CALL,
	SHARE_CALL,
	VERSION_CALL
} from './workshop.ts';

/** What everyone sees. */
export const API_CALLS: readonly ApiCallGroup[] = [
	{
		id: 'open',
		calls: [
			OPEN_GAMES_CALL,
			PUBLIC_SCHEDULE_CALL,
			EVENTS_CALL,
			EVENT_PICTURE_CALL,
			LIST_CALL,
			ITEM_CALL,
			FILE_CALL,
			PICTURE_CALL,
			ISSUE_CALL,
			NEWS_CALL,
			NEWS_FILE_CALL
		]
	},
	{ id: 'key', calls: [KEY_CALL] },
	{
		id: 'scheduled',
		calls: [
			YOUR_GAMES_CALL,
			GROUP_SCHEDULE_CALL,
			SCHEDULED_CALL,
			SCHEDULE_CALL,
			CHANGE_GAME_CALL,
			CANCEL_GAME_CALL,
			GOING_CALL,
			ANSWER_GAME_CALL
		]
	},
	{ id: 'events', calls: [SUGGEST_CALL, TAKE_BACK_CALL] },
	{
		id: 'friends',
		calls: [
			GROUPS_CALL,
			FRIENDS_CALL,
			REMOVE_CALL,
			REQUESTS_CALL,
			ASK_CALL,
			ANSWER_CALL,
			PROFILE_CALL
		]
	},
	{ id: 'history', calls: [HISTORY_CALL, FEEDBACK_CALL] },
	{
		id: 'profile',
		calls: [PROFILE_READ_CALL, PROFILE_WRITE_CALL, SETTINGS_READ_CALL, SETTINGS_WRITE_CALL]
	},
	{
		id: 'library',
		calls: [LIBRARY_READ_CALL, LIBRARY_WRITE_CALL, FILE_READ_CALL, FILE_WRITE_CALL]
	},
	{
		id: 'workshop',
		calls: [
			MINE_CALL,
			NUMBERS_CALL,
			PUBLISH_CALL,
			VERSION_CALL,
			RELEASE_CALL,
			SHARE_CALL,
			AI_CALL,
			FAVOURITE_CALL
		]
	},
	{ id: 'issues', calls: [OPEN_ISSUE_CALL, REPLY_CALL, ISSUE_STATE_CALL] }
];

/** What an admin sees: the calls of an admin key too, last. */
export const ALL_API_CALLS: readonly ApiCallGroup[] = [...API_CALLS, ADMIN_CALLS];

/** The groups this person sees. */
export const apiCallsFor = (admin: boolean) => (admin ? ALL_API_CALLS : API_CALLS);

export const apiCall = (id: string, admin = false): ApiCall | undefined =>
	apiCallsFor(admin)
		.flatMap(({ calls }) => calls)
		.find((call) => call.id === id);

/** What a key is sent in. */
export const KEY_HEADER = 'Authorization: Bearer key.<account id>.<key id>.<secret>';

/** What each status of a refused call means; `error` in its answer says more. */
export const API_STATUSES: readonly (readonly [status: number, means: string])[] = [
	[400, 'Something in the call is wrong.'],
	[401, 'The key doesn’t work, or isn’t allowed to do this.'],
	[403, 'The key, or its account, isn’t allowed to do this.'],
	[404, 'It isn’t there, or it isn’t yours.'],
	[405, 'That address doesn’t take this method.'],
	[409, 'It can’t be done as things are now: it changed, or it’s full.'],
	[413, 'It’s too large, or there’s no room left for it.'],
	[422, 'It has words that aren’t allowed in public.'],
	[429, 'More than 60 calls in a minute from one address, or 10 publishes.'],
	[507, 'The account is full.']
];

export { API_VERSION } from './version.ts';
export type { ApiCall, ApiCallGroup, CallFields, CallNeed } from './guide.ts';
