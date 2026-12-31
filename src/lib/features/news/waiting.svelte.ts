/**
 * The menu's count of news posted since News was last opened on this device. Asked for once the
 * menu shows and the browser has nothing else to do, and again after an hour.
 */
import { NEWS_API, unseenNews, type NewsList, type NewsPost } from '#lib/core/news/news.ts';
import { inAppFrame } from '#lib/features/room/host-storage.ts';
import { fetchJson } from '#lib/ui/fetch.ts';
import { readParsed, readStored, writeStored } from '#lib/ui/stored.ts';
import { whenIdle } from '#lib/ui/when-idle.ts';

const SEEN_KEY = 'grim-games:news-seen';
const ANY_KEY = 'grim-games:news-any';
const FRESH_MS = 60 * 60 * 1000;

const readSeen = () => readParsed(SEEN_KEY, (raw) => (typeof raw === 'number' ? raw : undefined));

let posts = $state.raw<readonly NewsPost[]>([]);
let seen = $state(readSeen());
/** Whether there was a post when last asked, kept so the menu's row is there from the start. */
let any = $state(readStored(ANY_KEY) === true);
let askedAt = 0;

function show(list: readonly NewsPost[]): void {
	posts = list;
	if (any === list.length > 0) return;
	any = list.length > 0;
	writeStored(ANY_KEY, any || undefined);
}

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
	/** Whether anything has been posted, for the menu's row. */
	get any(): boolean {
		return any;
	},
	/** Asks what there is, when it hasn't lately. */
	check(): void {
		if (inAppFrame() || Date.now() - askedAt < FRESH_MS) return;
		askedAt = Date.now();
		whenIdle(
			() =>
				void fetchNews().then(
					show,
					// Offline, say: the next menu asks again.
					() => (askedAt = 0)
				),
			{ within: 8000, fallback: 4000 }
		);
	},
	/** News was opened, showing these. */
	saw(list: readonly NewsPost[]): void {
		show(list);
		seen = Math.max(seen ?? 0, ...list.map(({ at }) => at));
		writeStored(SEEN_KEY, seen);
	}
};
