/** The News page's posts: the live ones for everyone, the rest too for an admin. */
import {
	ADMIN_NEWS_API,
	ADMIN_NEWS_REMOVE_API,
	liveNews,
	waitingNews,
	type AdminNewsList,
	type AdminNewsPost,
	type SaveNews
} from '#lib/core/news/news.ts';
import { account } from '#lib/features/account/account.svelte.ts';
import { call } from '#lib/features/account/account-api.ts';
import { fetchNews, newsWaiting } from './waiting.svelte.ts';

class News {
	private list = $state.raw<{ posts: readonly AdminNewsPost[]; now: number }>();
	failed = $state(false);
	private asked = 0;

	readonly loaded = $derived(this.list !== undefined);
	readonly live = $derived(this.list ? liveNews(this.list.posts, this.list.now) : []);
	/** Scheduled posts and drafts; only an admin has any. */
	readonly waiting = $derived(this.list ? waitingNews(this.list.posts, this.list.now) : []);

	async load(): Promise<void> {
		const asked = ++this.asked;
		try {
			const list = account.admin
				? await call<AdminNewsList>(ADMIN_NEWS_API)
				: // All of them are live, whatever this device's clock says.
					{ posts: await fetchNews('no-cache'), now: Infinity };
			if (asked === this.asked) this.show(list);
		} catch {
			if (asked === this.asked) this.failed = !this.list;
		}
	}

	private show(list: { posts: readonly AdminNewsPost[]; now: number }): void {
		this.list = list;
		this.failed = false;
		newsWaiting.saw(this.live);
	}

	/** Saves it, or throws what went wrong. */
	async save(post: SaveNews): Promise<void> {
		this.asked++;
		this.show(await call<AdminNewsList>(ADMIN_NEWS_API, 'POST', post));
	}

	async remove(id: string): Promise<void> {
		this.asked++;
		this.show(await call<AdminNewsList>(ADMIN_NEWS_REMOVE_API, 'POST', { id }));
	}
}

export const news = new News();
