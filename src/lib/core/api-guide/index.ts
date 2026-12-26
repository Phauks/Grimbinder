/**
 * The API other people's apps, scripts and sites may use, call by call (plan M208), for the API
 * page and its download, and what `/api/v1/` serves (worker/api-version.ts). A new call for other
 * people's scripts gets an entry here; `api-guide.test.ts` fails for a permission no call uses. The calls of an admin key are in docs/api-keys.md alone.
 */
import type { ApiCall, ApiCallGroup } from './guide.ts';
import {
	FILE_READ_CALL,
	FILE_WRITE_CALL,
	LIBRARY_READ_CALL,
	LIBRARY_WRITE_CALL
} from './library.ts';
import { KEY_CALL, OPEN_GAMES_CALL } from './open.ts';
import {
	AI_CALL,
	FILE_CALL,
	ITEM_CALL,
	LIST_CALL,
	MINE_CALL,
	PICTURE_CALL,
	PUBLISH_CALL,
	RELEASE_CALL,
	SHARE_CALL,
	VERSION_CALL
} from './workshop.ts';

export const API_CALLS: readonly ApiCallGroup[] = [
	{ id: 'open', calls: [OPEN_GAMES_CALL, LIST_CALL, ITEM_CALL, FILE_CALL, PICTURE_CALL] },
	{ id: 'key', calls: [KEY_CALL] },
	{
		id: 'library',
		calls: [LIBRARY_READ_CALL, LIBRARY_WRITE_CALL, FILE_READ_CALL, FILE_WRITE_CALL]
	},
	{
		id: 'workshop',
		calls: [MINE_CALL, PUBLISH_CALL, VERSION_CALL, RELEASE_CALL, SHARE_CALL, AI_CALL]
	}
];

export const apiCall = (id: string): ApiCall | undefined =>
	API_CALLS.flatMap(({ calls }) => calls).find((call) => call.id === id);

/** What a key is sent in. */
export const KEY_HEADER = 'Authorization: Bearer key.<account id>.<key id>.<secret>';

/** What each status of a refused call means; `error` in its answer says more. */
export const API_STATUSES: readonly (readonly [status: number, means: string])[] = [
	[400, 'Something in the call is wrong.'],
	[401, 'The key doesn’t work, or isn’t allowed to do this.'],
	[403, 'The key isn’t allowed to do this, or the account is suspended.'],
	[404, 'It isn’t there, or it isn’t yours.'],
	[409, 'It changed since you read it, or the account has no username yet.'],
	[413, 'It’s too large, or there’s no room left for it.'],
	[422, 'It has words that aren’t allowed in public.'],
	[429, 'Too many calls: more than 60 in a minute from one address, or 10 publishes.'],
	[507, 'The account is full.']
];

export { API_VERSION } from './version.ts';
export type { ApiCall, ApiCallGroup, CallFields, CallNeed } from './guide.ts';
