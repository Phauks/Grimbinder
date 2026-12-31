/**
 * How many replies each post had when it was last open here, so the list can say how many are new
 * (Trevor picked it, 2026-12-31). Kept on this device alone: what someone reads is not for the
 * server to know.
 */
import type { ForumPost } from '#lib/core/forum/forum.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { readStored, writeStored } from '#lib/ui/stored.ts';

const KEY = 'grim-games:forum-seen';
/** The posts opened longest ago go first. */
const MOST = 300;

type Seen = [post: string, replies: number][];

/** A private request's number is its report's, so it can be a post's too. */
const nameOf = (n: number, kept?: boolean) => (kept ? `request-${n}` : String(n));

/** What the account signed in here has read; another account on the device starts with nothing. */
function read(): Seen {
	const kept = readStored<{ by?: unknown; posts?: unknown }>(KEY);
	return kept && kept.by === account.user?.id && Array.isArray(kept.posts)
		? kept.posts.filter(
				(each): each is Seen[number] =>
					Array.isArray(each) && typeof each[0] === 'string' && typeof each[1] === 'number'
			)
		: [];
}

/** A post was read with so many replies in it; `private` for a request that isn't in the forum. */
export function keepSeen(post: { n: number; replies: number; private?: boolean }): void {
	const name = nameOf(post.n, post.private);
	const others = read().filter(([each]) => each !== name);
	writeStored(KEY, {
		by: account.user?.id,
		posts: [...others, [name, post.replies]].slice(-MOST)
	});
}

/** How many replies came to a post since; 0 for one never opened here. */
export function newReplies(): (post: ForumPost) => number {
	const seen = new Map(read());
	return (post) =>
		Math.max(0, post.replies - (seen.get(nameOf(post.n, post.request?.private)) ?? post.replies));
}
