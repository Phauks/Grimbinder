import { AGES } from '#lib/core/ages.ts';
import { FORUM_OPEN } from '#lib/core/forum/forum.ts';
import { account } from '#lib/features/account/account.svelte.ts';

/**
 * What keeps someone from reading the forum, in the order to say it: it isn't open to them yet,
 * they are signed out, or never said they are 18 or over; undefined when nothing does. The
 * server checks the same (worker/forum/routes.ts).
 */
export type ForumBar = 'closed' | 'signed-out' | 'age';

export const forumAge = AGES.forum;

export const forumAccess = {
	get bar(): ForumBar | undefined {
		if (!FORUM_OPEN && !account.admin) return 'closed';
		if (account.status !== 'signed-in') return 'signed-out';
		return account.user?.adult ? undefined : 'age';
	},
	get mayRead(): boolean {
		return this.bar === undefined;
	}
};
