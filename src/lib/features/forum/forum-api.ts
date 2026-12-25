/** The app's side of the forum's API (core/forum/forum.ts). */
import { AccountApiError, call } from '#lib/features/account/account-api.ts';
import { SLOW_FETCH_TIMEOUT_MS } from '#lib/ui/fetch.ts';
import {
	FORUM_LIST_API,
	FORUM_POSTS_API,
	FORUM_RULES_API,
	FORUM_RULES_AT,
	postPath,
	requestPath,
	type ForumAction,
	type ForumList,
	type ForumListRequest,
	type ForumPostRequest,
	type ForumThread
} from '#lib/core/forum/forum.ts';

const pathOf = (n: number, kept: boolean, action?: ForumAction) =>
	kept ? requestPath(n, action) : postPath(n, action);

export const fetchPosts = (asked: ForumListRequest) =>
	call<ForumList>(FORUM_LIST_API, 'POST', asked);

/** A post, or a request `kept` private, with its replies; undefined when it is gone. */
export async function fetchThread(n: number, kept: boolean): Promise<ForumThread | undefined> {
	try {
		return await call<ForumThread>(pathOf(n, kept));
	} catch (e) {
		if (e instanceof AccountApiError && e.status === 404) return undefined;
		throw e;
	}
}

/** `sent` is what only the admins see of a request, which can hold a script and a game. */
export const startPost = (post: ForumPostRequest & { sent?: object }) =>
	call<ForumThread>(FORUM_POSTS_API, 'POST', post, undefined, post.sent && SLOW_FETCH_TIMEOUT_MS);

/** Does one thing to it; how it is after that, or undefined when there is none to see now. */
export async function changeThread(
	n: number,
	kept: boolean,
	action: ForumAction,
	body: object = {}
): Promise<ForumThread | undefined> {
	return (await call<ForumThread | null>(pathOf(n, kept, action), 'POST', body)) ?? undefined;
}

export const acceptForumRules = () =>
	call<unknown>(FORUM_RULES_API, 'POST', { at: FORUM_RULES_AT });
