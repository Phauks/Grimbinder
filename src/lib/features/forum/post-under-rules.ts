import type { ForumPostRequest } from '#lib/core/forum/forum.ts';
import { AccountApiError } from '#lib/features/account/account-api.ts';
import { startPost } from './forum-api.ts';
import { forumRules } from './forum-rules.svelte.ts';

/**
 * Starts a post from outside the forum, where nothing said yet whether its writer accepted the
 * rules: its number, or undefined when they turned the rules down.
 */
export async function postUnderRules(
	post: ForumPostRequest & { sent?: object }
): Promise<number | undefined> {
	try {
		return (await startPost(post)).post.n;
	} catch (e) {
		// The rules aren't accepted yet, or changed: asked now, over the form.
		if (!(e instanceof AccountApiError && e.status === 409)) throw e;
		forumRules.accepted = false;
		return (await forumRules.ready()) ? (await startPost(post)).post.n : undefined;
	}
}
