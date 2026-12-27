/**
 * The posts on the News page, all in one object of the BUILD_FILES bucket beside their files
 * (core/news/news.ts). There are few, only admins write them, and R2 answers with what was last
 * written, wherever it is asked (developers.cloudflare.com/r2/reference/consistency/).
 */
import type { AdminNewsPost } from '../../src/lib/core/news/news.ts';

const POSTS_KEY = 'news/posts.json';
/** Admins saving at the same moment take turns, this many tries each. */
const TRIES = 5;

interface Stored {
	posts: AdminNewsPost[];
}

export async function readPosts(bucket: R2Bucket): Promise<AdminNewsPost[]> {
	const object = await bucket.get(POSTS_KEY);
	return object ? (await object.json<Stored>()).posts : [];
}

/**
 * Stores what `change` makes of the posts and answers with it, or undefined, storing nothing,
 * when it makes nothing. `change` runs again on the newer posts when another admin saved first.
 */
export async function changePosts(
	bucket: R2Bucket,
	change: (posts: AdminNewsPost[]) => AdminNewsPost[] | undefined
): Promise<{ before: AdminNewsPost[]; after: AdminNewsPost[] } | undefined> {
	for (let i = 0; i < TRIES; i++) {
		const object = await bucket.get(POSTS_KEY);
		const before = object ? (await object.json<Stored>()).posts : [];
		const after = change(before);
		if (!after) return undefined;
		const done = await bucket.put(POSTS_KEY, JSON.stringify({ posts: after } satisfies Stored), {
			httpMetadata: { contentType: 'application/json' },
			// Only over the posts this was made from, or where there are none yet.
			onlyIf: object ? { etagMatches: object.etag } : { etagDoesNotMatch: '*' }
		});
		if (done) return { before, after };
	}
	throw new Error('News: the posts kept changing');
}
