/** The app's side of the forum's API (core/forum/forum.ts). */
import { AccountApiError, call } from '#lib/features/account/account-api.ts';
import {
	FORUM_LIST_API,
	FORUM_POSTS_API,
	FORUM_RULES_API,
	FORUM_RULES_AT,
	postPath,
	type ForumAction,
	type ForumList,
	type ForumListRequest,
	type ForumPostRequest,
	type ForumThread
} from '#lib/core/forum/forum.ts';

export const fetchPosts = (asked: ForumListRequest) =>
	call<ForumList>(FORUM_LIST_API, 'POST', asked);

/** A post with its replies; undefined when it is gone. */
export async function fetchPost(n: number): Promise<ForumThread | undefined> {
	try {
		return await call<ForumThread>(postPath(n));
	} catch (e) {
		if (e instanceof AccountApiError && e.status === 404) return undefined;
		throw e;
	}
}

export const startPost = (post: ForumPostRequest) =>
	call<ForumThread>(FORUM_POSTS_API, 'POST', post);

/** Does one thing to a post; the post after it, or undefined when there is none to see now. */
export async function changePost(
	n: number,
	action: ForumAction,
	body: object = {}
): Promise<ForumThread | undefined> {
	return (await call<ForumThread | null>(postPath(n, action), 'POST', body)) ?? undefined;
}

export const acceptForumRules = () =>
	call<unknown>(FORUM_RULES_API, 'POST', { at: FORUM_RULES_AT });
