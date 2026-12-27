/**
 * The menu's count of news posted since News was last opened on this device. Asked for once the
 * menu shows and the browser has nothing else to do, and again after an hour.
 */
import { NEWS_API, unseenNews, type NewsList, type NewsPost } from '#lib/core/news/news.ts';
import { inAppFrame } from '#lib/features/room/host-storage.ts';
import { fetchJson } from '#lib/ui/fetch.ts';
import { readParsed, writeStored } from '#lib/ui/stored.ts';
import { whenIdle } from '#lib/ui/when-idle.ts';

const SEEN_KEY = 'grim-games:news-seen';
const FRESH_MS = 60 * 60 * 1000;

const readSeen = () => readParsed(SEEN_KEY, (raw) => (typeof raw === 'number' ? raw : undefined));

let posts = $state.raw<readonly NewsPost[]>([]);
let seen = $state(readSeen());
let askedAt = 0;

/**
 * The posts anyone may read; throws when they can't be had. News itself asks past the browser's
 * copy, which may be a minute old, so a reload shows a post that just went live.
 */
export async function fetchNews(cache: RequestCache = 'default'): Promise<NewsPost[]> {
	const { response, body } = await fetchJson(NEWS_API, { cache });
	if (!response.ok) throw new Error(`HTTP ${response.status}`);
	return (body as NewsList).posts;
}

export const newsWaiting = {
	get count(): number {
		return unseenNews(posts, seen);
	},
	/** Asks what there is, when it hasn't lately. */
	check(): void {
		if (inAppFrame() || Date.now() - askedAt < FRESH_MS) return;
		askedAt = Date.now();
		whenIdle(
			() =>
				void fetchNews().then(
					(list) => (posts = list),
					// Offline, say: the next menu asks again.
					() => (askedAt = 0)
				),
			{ within: 8000, fallback: 4000 }
		);
	},
	/** News was opened, showing these. */
	saw(list: readonly NewsPost[]): void {
		posts = list;
		seen = Math.max(seen ?? 0, ...list.map(({ at }) => at));
		writeStored(SEEN_KEY, seen);
	}
};
